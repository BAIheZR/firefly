// Java 运行环境：检测 / 手动指定 / 自动下载（模型检测 ModelAdvisor 与图片识别 ImageScanner 共用）
// 只负责「找到一个能用的 java 可执行文件」；调用方拿到路径后自行 spawn。
// 判定标准：能跑 `java -version`（退出码 0）且主版本 >= 17（ModelAdvisor / ImageScanner 用到 17 语法）。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn, execFile } from 'node:child_process'
import { app, dialog } from 'electron'

export const MIN_JAVA_MAJOR = 17
const JAVA_EXE = process.platform === 'win32' ? 'java.exe' : 'java'

// 下载源：Adoptium Temurin 17 JRE（仅运行库，不含编译器）
const ADOPTIUM_API =
  'https://api.adoptium.net/v3/assets/latest/17/hotspot?architecture=x64&image_type=jre&os=windows&vendor=eclipse'
const TUNA_DIR = 'https://mirrors.tuna.tsinghua.edu.cn/Adoptium/17/jre/x64/windows/'
const OFFICIAL_PAGE = 'https://adoptium.net/temurin/releases/?version=17&os=windows&arch=x64&package_type=jre'
const DL_UA = 'FireflyCareDiary/1.5 (+jre-setup)'

function userJavaRoot() {
  return path.join(app.getPath('userData'), 'java')
}
function bundledJreDir() {
  return path.join(userJavaRoot(), 'jre-17')
}
function configFile() {
  return path.join(app.getPath('userData'), 'java-config.json')
}
function isFile(p) {
  try { return !!p && fs.statSync(p).isFile() } catch { return false }
}

// 从 `java -version` 输出里解析版本：支持 "17.0.13" / "1.8.0_392" / "22.0.1"
export function parseJavaVersion(text) {
  const s = String(text || '')
  const m = /version\s+"([^"]+)"/i.exec(s) || /openjdk\s+"?([0-9][^"\s]*)/i.exec(s)
  const raw = m ? m[1] : ''
  if (!raw) return { version: '', major: 0 }
  const parts = raw.split(/[._-]/)
  const major = parts[0] === '1' ? parseInt(parts[1], 10) || 0 : parseInt(parts[0], 10) || 0
  return { version: raw, major }
}

// 执行 `java -version` 验证一个候选可执行文件（输出主要在 stderr，两路都收）
export function probeJava(exePath, timeoutMs = 6000) {
  return new Promise((resolve) => {
    if (!isFile(exePath)) {
      resolve({ ok: false, path: exePath || '', version: '', major: 0, error: '文件不存在' })
      return
    }
    let settled = false
    let timer = null
    const finish = (r) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve({ ok: false, path: exePath, version: '', major: 0, ...r })
    }
    let out = ''
    let p
    try {
      p = spawn(exePath, ['-version'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      finish({ error: e?.message || String(e) })
      return
    }
    timer = setTimeout(() => {
      try { p.kill() } catch {}
      finish({ error: '执行超时' })
    }, timeoutMs)
    const onData = (d) => { out += d.toString('utf8') }
    p.stdout?.on('data', onData)
    p.stderr?.on('data', onData)
    p.on('error', (e) => finish({ error: e?.message || String(e) }))
    p.on('close', (code) => {
      const { version, major } = parseJavaVersion(out)
      finish({
        ok: code === 0 && major > 0,
        version,
        major,
        raw: out.trim().slice(0, 300),
        error: code === 0 ? '' : `退出码 ${code}`,
      })
    })
  })
}

// 传入的可能是 java.exe 本体、bin 目录、或 JAVA_HOME 根目录
function exeFromInput(input) {
  const raw = String(input || '').trim().replace(/^"+|"+$/g, '')
  if (!raw) return ''
  if (path.basename(raw).toLowerCase() === JAVA_EXE.toLowerCase()) return raw
  return path.join(raw, 'bin', JAVA_EXE)
}

// 某个安装根目录（如 C:\Program Files\Java）下所有一级子目录里的 bin/java
function scanInstallRoot(root) {
  const out = []
  const direct = path.join(root, 'bin', JAVA_EXE)
  if (isFile(direct)) out.push(direct)
  try {
    for (const name of fs.readdirSync(root)) {
      const p = path.join(root, name, 'bin', JAVA_EXE)
      if (isFile(p)) out.push(p)
    }
  } catch (_) { /* 目录不存在则跳过 */ }
  return out
}

function commonInstallRoots() {
  if (process.platform !== 'win32') return []
  const bases = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.ProgramW6432,
    'C:\\Program Files',
    'C:\\Program Files (x86)',
  ].filter(Boolean)
  const subs = [
    'Java', 'Eclipse Adoptium', 'Eclipse Foundation', 'Microsoft',
    'Zulu', 'BellSoft', 'Amazon Corretto', 'Semeru', 'AdoptOpenJDK',
  ]
  const roots = []
  for (const base of new Set(bases)) {
    for (const sub of subs) roots.push(path.join(base, sub))
  }
  roots.push(path.join(os.homedir(), '.jdks'))
  return roots
}

// 兜底：JavaSoft 注册表里的 JavaHome
function queryRegistryJavaHomes() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') { resolve([]); return }
    const keys = ['HKLM\\SOFTWARE\\JavaSoft', 'HKLM\\SOFTWARE\\WOW6432Node\\JavaSoft']
    const hits = []
    let pending = keys.length
    const done = () => {
      if (--pending === 0) resolve([...new Set(hits)])
    }
    for (const key of keys) {
      try {
        execFile('reg.exe', ['query', key, '/s', '/v', 'JavaHome'], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
          if (!err && stdout) {
            for (const line of String(stdout).split(/\r?\n/)) {
              const m = /JavaHome\s+REG_SZ\s+(\S.*)$/.exec(line)
              if (m) hits.push(m[1].trim())
            }
          }
          done()
        })
      } catch (_) {
        // 被安全软件/组策略拦下时 spawn 会同步抛错，跳过该键即可，不影响其它检测途径
        done()
      }
    }
  })
}

export function readJavaConfig() {
  try {
    const d = JSON.parse(fs.readFileSync(configFile(), 'utf8'))
    return d && typeof d === 'object' ? d : null
  } catch (_) { return null }
}

function writeJavaConfig(data) {
  try {
    fs.mkdirSync(path.dirname(configFile()), { recursive: true })
    fs.writeFileSync(configFile(), JSON.stringify(data, null, 2), 'utf8')
  } catch (_) { /* 配置写失败不影响本次使用 */ }
}

// 内存缓存：只缓存「找到了」的结果；没找到不缓存，方便用户装完 Java 后直接重试
let cached = null

// 检测本机 Java。返回 { ok, found, path, version, major, source, reason, tooOld }
// order: saved(上次记录) → bundled(软件下载的) → JAVA_HOME → PATH → 常见安装目录 → 注册表
export async function detectJava({ force = false, includeRegistry = true } = {}) {
  if (cached && cached.found && !force) return cached

  const seen = new Set()
  const candidates = []
  const push = (p, source) => {
    if (!p) return
    const norm = path.normalize(p)
    const key = norm.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    candidates.push({ path: norm, source })
  }

  const cfg = readJavaConfig()
  if (cfg?.javaPath) push(cfg.javaPath, 'saved')
  push(path.join(bundledJreDir(), 'bin', JAVA_EXE), 'bundled')

  const javaHomeExe = exeFromInput(process.env.JAVA_HOME)
  if (javaHomeExe && isFile(javaHomeExe)) push(javaHomeExe, 'JAVA_HOME')

  for (const seg of String(process.env.PATH || process.env.Path || '').split(path.delimiter)) {
    const s = seg.trim().replace(/^"+|"+$/g, '')
    if (!s) continue
    for (const p of [path.join(s, JAVA_EXE), path.join(s, 'bin', JAVA_EXE)]) {
      if (isFile(p)) push(p, 'PATH')
    }
  }

  for (const root of commonInstallRoots()) {
    for (const p of scanInstallRoot(root)) push(p, 'common')
  }

  if (includeRegistry) {
    for (const home of await queryRegistryJavaHomes()) {
      const p = exeFromInput(home)
      if (isFile(p)) push(p, 'registry')
    }
  }

  const tooOld = []
  for (const c of candidates) {
    const r = await probeJava(c.path)
    if (r.ok && r.major >= MIN_JAVA_MAJOR) {
      const result = {
        ok: true, found: true, path: r.path, version: r.version, major: r.major,
        source: c.source, minMajor: MIN_JAVA_MAJOR, tooOld,
      }
      cached = result
      // 记住这次选中的路径；下次直接试它，省掉全盘找一遍
      if (cfg?.javaPath !== r.path) {
        writeJavaConfig({
          javaPath: r.path, source: c.source, version: r.version, major: r.major,
          updatedAt: new Date().toISOString(),
        })
      }
      return result
    }
    if (r.version) tooOld.push({ path: r.path, version: r.version, major: r.major })
  }

  return {
    ok: true, found: false, path: '', version: '', major: 0, source: '',
    minMajor: MIN_JAVA_MAJOR,
    reason: tooOld.length ? 'too_old' : 'not_found',
    tooOld,
  }
}

// 调用方（ModelAdvisor / ImageScanner）用：拿不到可用 Java 时返回 needJava 结构
export async function resolveJava() {
  const r = await detectJava()
  if (r.found) {
    return { ok: true, path: r.path, version: r.version, major: r.major, source: r.source }
  }
  const low = Array.isArray(r.tooOld) && r.tooOld.length ? r.tooOld[0] : null
  return {
    ok: false,
    needJava: true,
    reason: r.reason,
    tooOld: r.tooOld || [],
    error: low
      ? `检测到的 Java 版本过低（${low.version}），需要 Java ${MIN_JAVA_MAJOR} 或更高版本`
      : `未检测到 Java ${MIN_JAVA_MAJOR}+ 运行环境`,
  }
}

// 手动指定 java 可执行文件
export async function setJavaPath(inputPath) {
  const exe = exeFromInput(inputPath)
  if (!exe) return { ok: false, error: '路径为空' }
  if (!isFile(exe)) return { ok: false, error: '找不到该 Java 可执行文件' }
  const r = await probeJava(exe)
  if (!r.ok) return { ok: false, error: '无法运行该 Java：' + (r.error || '执行失败') }
  if (r.major < MIN_JAVA_MAJOR) {
    return { ok: false, error: `该 Java 版本过低（${r.version}），需要 Java ${MIN_JAVA_MAJOR} 或更高版本` }
  }
  writeJavaConfig({
    javaPath: r.path, source: 'manual', version: r.version, major: r.major,
    updatedAt: new Date().toISOString(),
  })
  cached = {
    ok: true, found: true, path: r.path, version: r.version, major: r.major,
    source: 'manual', minMajor: MIN_JAVA_MAJOR, tooOld: [],
  }
  return { ok: true, found: true, path: r.path, version: r.version, major: r.major, source: 'manual' }
}

export async function chooseJavaPath() {
  const res = await dialog.showOpenDialog({
    title: '选择 java.exe（Java 17 或更高版本）',
    properties: ['openFile'],
    filters: process.platform === 'win32'
      ? [{ name: 'Java 可执行文件', extensions: ['exe'] }, { name: '所有文件', extensions: ['*'] }]
      : [],
  })
  if (res.canceled || !res.filePaths?.length) return { ok: false, canceled: true }
  return setJavaPath(res.filePaths[0])
}

// 忘掉保存的选择，重新自动检测
export async function resetJavaConfig() {
  try { fs.rmSync(configFile(), { force: true }) } catch (_) {}
  cached = null
  return detectJava({ force: true })
}

// ===== 下载并安装 JRE 到 userData/java/jre-17 =====

let dl = null // 当前/最近一次下载任务状态

function publicDl() {
  if (!dl) return null
  return {
    status: dl.status, stage: dl.stage, percent: dl.percent,
    doneBytes: dl.doneBytes, totalBytes: dl.totalBytes,
    message: dl.message, label: dl.label, error: dl.error || '',
    startedAt: dl.startedAt, finishedAt: dl.finishedAt || 0,
  }
}
function pushDl() {
  const sender = dl?.sender
  try {
    if (sender && (!sender.isDestroyed || !sender.isDestroyed())) {
      sender.send('java:download-progress', publicDl())
    }
  } catch (_) {}
}
function updateDl(patch) {
  if (!dl) return
  Object.assign(dl, patch)
  pushDl()
}
function cancelledError() {
  return Object.assign(new Error('已取消'), { cancelled: true })
}

function fetchJson(url, timeoutMs = 12000) {
  return fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': DL_UA } }).then((r) => {
    if (!r.ok) throw new Error('HTTP ' + r.status)
    return r.json()
  })
}

// 清华镜像目录里最新的 Temurin 17 JRE Windows x64 zip（官方接口不可用时的兜底）
async function tunaLatestZip() {
  const r = await fetch(TUNA_DIR, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': DL_UA } })
  if (!r.ok) throw new Error('镜像目录 HTTP ' + r.status)
  const html = await r.text()
  const names = []
  const re = /href="(OpenJDK17U-jre_x64_windows_hotspot_[^"\/]+\.zip)"/g
  let m
  while ((m = re.exec(html))) names.push(m[1])
  if (!names.length) throw new Error('镜像目录里未找到 JRE 压缩包')
  names.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  return names[names.length - 1]
}

// 取下载包信息。下载源顺序：官方 Adoptium（GitHub 跳转）→ 清华镜像；要换优先级改下面 urls.push 顺序即可
async function resolveJrePackage() {
  let name = ''
  let official = ''
  let sha256 = ''
  const errs = []
  try {
    const data = await fetchJson(ADOPTIUM_API)
    const pkg = (Array.isArray(data) ? data[0] : null)?.binary?.package
    if (pkg?.link && pkg?.name) {
      name = String(pkg.name)
      official = String(pkg.link)
      sha256 = String(pkg.checksum || '')
    } else {
      errs.push('官方接口未返回下载信息')
    }
  } catch (e) {
    errs.push('官方接口不可用：' + (e?.message || e))
  }
  let mirror = ''
  if (name) {
    mirror = TUNA_DIR + name
  } else {
    try {
      name = await tunaLatestZip()
      mirror = TUNA_DIR + name
    } catch (e) {
      errs.push('镜像目录不可用：' + (e?.message || e))
    }
  }
  const urls = []
  if (official) urls.push({ label: '官方下载', url: official })
  if (mirror) urls.push({ label: '国内镜像', url: mirror })
  if (!urls.length) throw new Error('无法获取 Java 运行环境下载地址：' + errs.join('；'))
  return { name, sha256, urls }
}

async function downloadToFile(url, dest) {
  const ac = new AbortController()
  dl.abortCtrl = ac
  // 30 秒收不到任何数据就判当前源不可用（连接卡死时不会永远停在进度条）
  let idleTimer = null
  let timedOut = false
  const armIdle = () => {
    if (idleTimer) clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      timedOut = true
      try { ac.abort() } catch (_) {}
    }, 30000)
  }
  let file = null
  let reader = null
  try {
    armIdle()
    const resp = await fetch(url, {
      redirect: 'follow',
      signal: ac.signal,
      headers: { 'User-Agent': DL_UA },
    })
    if (!resp.ok) throw new Error('HTTP ' + resp.status)
    if (!resp.body) throw new Error('下载失败（响应无内容）')
    armIdle()
    const total = Number(resp.headers.get('content-length')) || 0
    file = fs.createWriteStream(dest)
    reader = resp.body.getReader()
    let done = 0
    let lastEmit = 0
    while (true) {
      if (dl.cancelRequested) throw cancelledError()
      const { done: fin, value } = await reader.read()
      armIdle()
      if (fin) break
      if (!value) continue
      const buf = Buffer.from(value)
      done += buf.length
      if (!file.write(buf)) await new Promise((res) => file.once('drain', res))
      const now = Date.now()
      if (now - lastEmit > 200) {
        lastEmit = now
        // 下载占 0~88%，校验/解压/安装占剩余部分
        const percent = total ? Math.min(88, Math.round((done / total) * 88)) : 0
        updateDl({
          stage: 'download', doneBytes: done, totalBytes: total, percent,
          message: `正在下载 Java 运行环境（${dl.label}）…`,
        })
      }
    }
    await new Promise((res, rej) => file.end((err) => (err ? rej(err) : res())))
    return { bytes: done, total }
  } catch (e) {
    try { file?.destroy() } catch (_) {}
    try { await reader?.cancel() } catch (_) {}
    if (timedOut && !dl.cancelRequested) throw new Error('下载超时（30 秒无数据）')
    throw e
  } finally {
    if (idleTimer) clearTimeout(idleTimer)
  }
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256')
    const s = fs.createReadStream(file)
    s.on('data', (d) => h.update(d))
    s.on('error', reject)
    s.on('end', () => resolve(h.digest('hex')))
  })
}

function runCmd(exe, args) {
  return new Promise((resolve, reject) => {
    let p
    try {
      p = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    } catch (e) {
      reject(e)
      return
    }
    if (dl) dl.proc = p
    let err = ''
    p.stderr?.on('data', (d) => {
      err += d.toString('utf8')
      if (err.length > 4000) err = err.slice(-2000)
    })
    p.on('error', reject)
    p.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(err.trim().slice(0, 300) || `退出码 ${code}`))
    })
  })
}

async function extractZip(zipPath, destDir) {
  if (process.platform === 'win32') {
    // Windows 10/11 自带 bsdtar 可直接解压 zip
    try {
      await runCmd('tar.exe', ['-xf', zipPath, '-C', destDir])
      return
    } catch (e) {
      if (dl?.cancelRequested) throw cancelledError()
    }
    const q = (s) => `'${String(s).replace(/'/g, "''")}'`
    await runCmd('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      `Expand-Archive -LiteralPath ${q(zipPath)} -DestinationPath ${q(destDir)} -Force`,
    ])
    return
  }
  await runCmd('unzip', ['-o', zipPath, '-d', destDir])
}

function findJreRoot(dir) {
  if (isFile(path.join(dir, 'bin', JAVA_EXE))) return dir
  let entries = []
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch (_) { return '' }
  for (const e of entries) {
    if (!e.isDirectory()) continue
    const sub = path.join(dir, e.name)
    if (isFile(path.join(sub, 'bin', JAVA_EXE))) return sub
  }
  return ''
}

export async function downloadJre(sender) {
  if (dl && dl.status === 'running') return { ok: false, error: 'Java 运行环境正在下载中' }
  const tmpRoot = path.join(userJavaRoot(), '.tmp-jre')
  dl = {
    status: 'running', stage: 'prepare', percent: 0, doneBytes: 0, totalBytes: 0,
    message: '正在获取下载地址…', label: '', error: '',
    startedAt: Date.now(), finishedAt: 0,
    sender, cancelRequested: false, abortCtrl: null, proc: null,
  }
  pushDl()

  let zipPath = ''
  try {
    const pkg = await resolveJrePackage()
    if (dl.cancelRequested) throw cancelledError()

    try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch (_) {}
    fs.mkdirSync(tmpRoot, { recursive: true })
    zipPath = path.join(tmpRoot, pkg.name || 'jre17.zip')

    let lastErr = null
    let downloaded = false
    for (const src of pkg.urls) {
      if (dl.cancelRequested) throw cancelledError()
      dl.label = `${src.label}`
      updateDl({ stage: 'download', totalBytes: 0, doneBytes: 0, percent: 0, message: `正在连接${src.label}…` })
      try {
        await downloadToFile(src.url, zipPath)
        downloaded = true
        break
      } catch (e) {
        if (e?.cancelled || dl.cancelRequested) throw cancelledError()
        lastErr = e
        try { fs.rmSync(zipPath, { force: true }) } catch (_) {}
      }
    }
    if (!downloaded) throw new Error('下载失败：' + (lastErr?.message || '所有下载源均不可用'))

    if (pkg.sha256) {
      updateDl({ stage: 'verify', percent: 89, message: '正在校验安装包…' })
      const hash = await sha256File(zipPath)
      if (hash.toLowerCase() !== pkg.sha256.toLowerCase()) {
        throw new Error('安装包校验失败（文件可能损坏，请重试）')
      }
    }
    if (dl.cancelRequested) throw cancelledError()

    updateDl({ stage: 'extract', percent: 90, message: '正在解压 Java 运行环境…' })
    const extractDir = path.join(tmpRoot, 'extract')
    fs.mkdirSync(extractDir, { recursive: true })
    await extractZip(zipPath, extractDir)
    if (dl.cancelRequested) throw cancelledError()

    const foundDir = findJreRoot(extractDir)
    if (!foundDir) throw new Error('解压后未找到 java 可执行文件')

    updateDl({ stage: 'install', percent: 96, message: '正在安装 Java 运行环境…' })
    const destDir = bundledJreDir()
    try { fs.rmSync(destDir, { recursive: true, force: true }) } catch (_) {}
    fs.mkdirSync(path.dirname(destDir), { recursive: true })
    fs.renameSync(foundDir, destDir)
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch (_) {}

    updateDl({ stage: 'verify', percent: 98, message: '正在验证 Java 运行环境…' })
    const exe = path.join(destDir, 'bin', JAVA_EXE)
    const probe = await probeJava(exe)
    if (!probe.ok || probe.major < MIN_JAVA_MAJOR) {
      throw new Error('下载的 Java 无法正常运行：' + (probe.error || probe.version || '未知原因'))
    }
    writeJavaConfig({
      javaPath: exe, source: 'bundled', version: probe.version, major: probe.major,
      updatedAt: new Date().toISOString(),
    })
    cached = {
      ok: true, found: true, path: exe, version: probe.version, major: probe.major,
      source: 'bundled', minMajor: MIN_JAVA_MAJOR, tooOld: [],
    }
    updateDl({
      status: 'done', stage: 'done', percent: 100,
      message: `已安装 Java ${probe.version}`, finishedAt: Date.now(),
    })
    return { ok: true, path: exe, version: probe.version, major: probe.major }
  } catch (e) {
    try { if (zipPath) fs.rmSync(zipPath, { force: true }) } catch (_) {}
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch (_) {}
    if (e?.cancelled || dl.cancelRequested) {
      updateDl({ status: 'cancelled', percent: 0, message: '已取消下载', finishedAt: Date.now() })
      return { ok: false, cancelled: true, error: '已取消' }
    }
    const msg = e?.message || String(e)
    updateDl({ status: 'error', stage: 'error', message: msg, error: msg, finishedAt: Date.now() })
    return { ok: false, error: msg }
  }
}

export function cancelJavaDownload() {
  if (!dl || dl.status !== 'running') return { ok: false, error: '当前没有进行中的下载' }
  dl.cancelRequested = true
  try { dl.abortCtrl?.abort() } catch (_) {}
  try { dl.proc?.kill() } catch (_) {}
  updateDl({ stage: 'cancelling', message: '正在取消…' })
  return { ok: true }
}

export function registerJavaIpc(ipcMain) {
  ipcMain.handle('java:detect', async (_e, opts) => detectJava({ force: !!opts?.force }))
  ipcMain.handle('java:choose-path', async () => chooseJavaPath())
  ipcMain.handle('java:set-path', async (_e, p) => setJavaPath(p))
  ipcMain.handle('java:reset', async () => resetJavaConfig())
  ipcMain.handle('java:download', async (e) => downloadJre(e.sender))
  ipcMain.handle('java:download-status', async () => ({ ok: true, job: publicDl() }))
  ipcMain.handle('java:cancel-download', async () => cancelJavaDownload())
  ipcMain.handle('java:info', async () => ({ ok: true, officialPage: OFFICIAL_PAGE, minMajor: MIN_JAVA_MAJOR }))
}
