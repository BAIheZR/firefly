// 模型下载 · 电脑配置检测（Java ModelAdvisor 接口）
// 命令契约与模型测试台 scanner/ModelAdvisor.java 保持一致：
//   java -Dfile.encoding=UTF-8 -jar ModelAdvisor.jar advise   <catalog.json> <baseDir>
//   java -Dfile.encoding=UTF-8 -jar ModelAdvisor.jar download <catalog.json> <baseDir> <modelId> <cancelFlagPath>
//   java -Dfile.encoding=UTF-8 -jar ModelAdvisor.jar clean    <catalog.json> <baseDir>
// 优先用同目录预编译好的 ModelAdvisor.jar（只需 JRE 即可运行）；jar 不存在时回退源码模式（需 JDK 17+）。
// Java 可执行文件由 javaRuntime.js 检测（系统 Java / 软件下载的 JRE / 手动指定），缺失时返回 { ok:false, needJava:true }。
// 文件缺失时接口统一返回 { ok:false, notReady:true }，界面按“接口预留”态展示。
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { app, shell } from 'electron'
import { resolveJava } from './javaRuntime.js'

function resourceDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'model-advisor')
    : path.join(app.getAppPath(), 'resources', 'model-advisor')
}

// 目录可写探测：能建目录并写入一个探针文件才算可写
function canWriteDir(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true })
    const probe = path.join(dir, '.write-test-' + process.pid)
    fs.writeFileSync(probe, 'ok')
    fs.rmSync(probe, { force: true })
    return true
  } catch (_) {
    return false
  }
}

// 模型根目录信息：优先放软件安装目录下的 ai-models（与软件同目录，方便其它程序直接读取/备份）；
// 打包态 = exe 所在目录（如 D:\4\yingguangjiyou\ai-models），开发态 = 项目根目录。
// 若安装目录不可写（典型：装进 C:\Program Files），自动回退到用户数据目录，避免下载直接失败；
// fallback=true 时界面要提示实际模型目录已换到用户数据目录（往软件目录放模型不会被检测到）。
// 本地离线推理（localInference.js）也读这里，保证模型下载与加载用同一个目录。
export function resolveModelsRootInfo() {
  const installDir = app.isPackaged ? path.dirname(app.getPath('exe')) : app.getAppPath()
  const installModels = path.join(installDir, 'ai-models')
  if (canWriteDir(installModels)) return { root: installModels, fallback: false, installModels }
  return { root: path.join(app.getPath('userData'), 'ai-models'), fallback: true, installModels }
}
export function resolveModelsRoot() {
  return resolveModelsRootInfo().root
}

// 扫描 ai-models 里不在 catalog 清单中的模型目录（玩家自备模型）：仅列出，不参与评分 / 下载 / 推理
function scanUnknownModels(root, catalogFile) {
  let cat
  try { cat = JSON.parse(fs.readFileSync(catalogFile, 'utf8')) } catch (_) { return [] }
  const known = new Set()
  for (const m of cat.models || []) {
    if (!m || typeof m !== 'object') continue
    if (m.localDir) known.add(String(m.localDir).toLowerCase())
    if (m.dest) known.add(String(m.dest).toLowerCase())
  }
  const out = []
  const addDirs = (dir, type) => {
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch (_) { return }
    for (const e of entries) {
      if (!e.isDirectory()) continue
      const lower = e.name.toLowerCase()
      // models/ 是下载布局的父目录，downloads/ 是取消标记目录，都不是模型
      if (lower === 'models' || lower === 'downloads') continue
      if (known.has(lower)) continue
      out.push({ name: e.name, path: path.join(dir, e.name), type })
    }
  }
  addDirs(root, 'root')
  addDirs(path.join(root, 'models'), 'models')
  return out.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : (a.type === 'root' ? -1 : 1)))
}

export function registerModelAdvisorIpc(ipcMain) {
  const dir = resourceDir()
  const javaFile = path.join(dir, 'ModelAdvisor.java')
  const jarFile = path.join(dir, 'ModelAdvisor.jar')
  const catalogFile = path.join(dir, 'model-catalog.json')
  // 模型根目录：手动放入的模型在根目录下（<localDir>），下载的模型放根目录的 models/ 子目录
  const rootInfo = resolveModelsRootInfo()
  const modelsRoot = rootInfo.root
  const ctrlDir = path.join(modelsRoot, 'downloads')

  let dlJob = null

  const ready = () => fs.existsSync(catalogFile) && (fs.existsSync(jarFile) || fs.existsSync(javaFile))
  const notReady = () => ({
    ok: false,
    notReady: true,
    error: 'Java 模型检测接口尚未接入（缺少 resources/model-advisor/ModelAdvisor.jar 或 .java）',
  })
  const needJava = (jr) => ({
    ok: false,
    needJava: true,
    error: jr?.error || '未检测到 Java 17+ 运行环境',
    java: { reason: jr?.reason || 'not_found', tooOld: jr?.tooOld || [] },
  })
  // 有 jar 用 jar（JRE 即可）；没有则回退源码模式（需要 JDK 17+）
  const javaArgs = (args) => (fs.existsSync(jarFile)
    ? ['-Dfile.encoding=UTF-8', '-jar', jarFile, ...args]
    : ['-Dfile.encoding=UTF-8', javaFile, ...args])

  function runAdvisor(jr, args, timeoutMs = 40000) {
    return new Promise((resolve, reject) => {
      const p = spawn(jr.path, javaArgs(args), { cwd: dir, windowsHide: true })
      let out = ''
      let err = ''
      p.stdout.setEncoding('utf8')
      p.stderr.setEncoding('utf8')
      p.stdout.on('data', (d) => { out += d })
      p.stderr.on('data', (d) => { err += d })
      const timer = setTimeout(() => {
        try { p.kill() } catch {}
        reject(new Error('Java 执行超时'))
      }, timeoutMs)
      p.on('error', (e) => { clearTimeout(timer); reject(new Error('无法启动 Java：' + e.message)) })
      p.on('close', (code) => {
        clearTimeout(timer)
        if (code !== 0) reject(new Error((err || out || ('Java 退出码 ' + code)).trim().slice(0, 400)))
        else resolve(out)
      })
    })
  }

  function publicJob() {
    if (!dlJob) return null
    const j = dlJob
    return {
      modelId: j.modelId, status: j.status, percent: j.percent,
      doneBytes: j.doneBytes, totalBytes: j.totalBytes, file: j.file,
      message: j.message, startedAt: j.startedAt, finishedAt: j.finishedAt,
    }
  }

  function handleDlLine(line) {
    if (!dlJob) return
    let msg
    try { msg = JSON.parse(line) } catch { return }
    if (msg.type === 'progress') {
      dlJob.doneBytes = Number(msg.doneBytes) || 0
      dlJob.totalBytes = Number(msg.totalBytes) || dlJob.totalBytes || 0
      dlJob.file = msg.file || ''
      dlJob.percent = dlJob.totalBytes > 0
        ? Math.min(100, Math.round((dlJob.doneBytes * 100) / dlJob.totalBytes)) : 0
      if (dlJob.status === 'running') dlJob.message = '下载中'
    } else if (msg.type === 'result') {
      if (msg.status === 'cancelled') {
        dlJob.status = 'cancelled'
        dlJob.percent = 0
        dlJob.message = msg.message || '已取消，残留已清理'
      } else if (msg.status === 'done' || msg.status === 'already') {
        dlJob.status = 'done'
        dlJob.percent = 100
        dlJob.message = msg.message || '下载完成'
      } else {
        dlJob.status = 'error'
        dlJob.message = msg.message || msg.error || '下载失败'
      }
      dlJob.finishedAt = Date.now()
    } else if (msg.type === 'error') {
      dlJob.status = 'error'
      dlJob.message = msg.error || '下载失败'
      dlJob.finishedAt = Date.now()
    }
  }

  ipcMain.handle('model-advisor:advise', async () => {
    if (!ready()) return notReady()
    const jr = await resolveJava()
    if (!jr.ok) return needJava(jr)
    try {
      // 模型根目录首次使用时还不存在，必须先建目录；否则 Java 读到磁盘剩余 0，所有模型都会被判「不可用」
      fs.mkdirSync(modelsRoot, { recursive: true })
      const out = await runAdvisor(jr, ['advise', catalogFile, modelsRoot], 40000)
      const data = JSON.parse(out.trim())
      // 把实际模型目录 / 是否回退到用户目录 / 未知模型目录带给界面，供“手动放入模型”提示使用
      return {
        ok: true,
        ...data,
        modelsRoot,
        rootFallback: rootInfo.fallback,
        installModelsPath: rootInfo.installModels,
        unknownModels: scanUnknownModels(modelsRoot, catalogFile),
      }
    } catch (e) {
      return { ok: false, error: e.message || String(e) }
    }
  })

  // 打开模型目录（玩家手动拖入模型用）；不存在时先建好目录
  ipcMain.handle('model-advisor:open-dir', async () => {
    try {
      fs.mkdirSync(modelsRoot, { recursive: true })
      const err = await shell.openPath(modelsRoot)
      return err ? { ok: false, error: err } : { ok: true, path: modelsRoot }
    } catch (e) {
      return { ok: false, error: e?.message || String(e) }
    }
  })

  ipcMain.handle('model-advisor:status', () => ({ ok: true, job: publicJob() }))

  ipcMain.handle('model-advisor:download', async (_event, payload) => {
    if (!ready()) return notReady()
    if (dlJob && (dlJob.status === 'running' || dlJob.status === 'cancelling')) {
      return { ok: false, error: '已有模型正在下载，请等它结束或先取消' }
    }
    const modelId = String(payload?.modelId || '').trim()
    if (!/^[a-zA-Z0-9._-]+$/.test(modelId)) return { ok: false, error: '模型 ID 不合法' }
    let catalog
    try { catalog = JSON.parse(fs.readFileSync(catalogFile, 'utf8')) } catch {
      return { ok: false, error: '模型清单读取失败' }
    }
    if (!Array.isArray(catalog.models) || !catalog.models.some((m) => m.id === modelId)) {
      return { ok: false, error: '模型不存在' }
    }
    const jr = await resolveJava()
    if (!jr.ok) return needJava(jr)
    fs.mkdirSync(ctrlDir, { recursive: true })
    const flag = path.join(ctrlDir, modelId + '.cancel')
    try { fs.rmSync(flag, { force: true }) } catch {}
    const proc = spawn(jr.path, javaArgs(['download', catalogFile, modelsRoot, modelId, flag]), { cwd: dir, windowsHide: true })
    const job = {
      modelId, status: 'running', percent: 0, doneBytes: 0, totalBytes: 0, file: '',
      message: '准备下载…', startedAt: Date.now(), finishedAt: null, flag, proc,
    }
    dlJob = job
    let buf = ''
    proc.stdout.setEncoding('utf8')
    proc.stderr.setEncoding('utf8')
    proc.stdout.on('data', (d) => {
      buf += d
      let idx
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim()
        buf = buf.slice(idx + 1)
        if (line) handleDlLine(line)
      }
    })
    proc.stderr.on('data', () => {})
    proc.on('close', () => {
      if (dlJob === job && (job.status === 'running' || job.status === 'cancelling')) {
        if (job.status === 'cancelling') { job.status = 'cancelled'; job.message = '已取消' }
        else { job.status = 'error'; job.message = '下载进程异常退出' }
        job.finishedAt = Date.now()
      }
    })
    return { ok: true, job: publicJob() }
  })

  ipcMain.handle('model-advisor:cancel', () => {
    if (!dlJob || dlJob.status !== 'running') {
      return { ok: false, error: '当前没有进行中的下载' }
    }
    dlJob.status = 'cancelling'
    dlJob.message = '正在取消并清理残留…'
    try { fs.writeFileSync(dlJob.flag, 'cancel') } catch {}
    return { ok: true, job: publicJob() }
  })

  ipcMain.handle('model-advisor:clean', async () => {
    if (!ready()) return notReady()
    if (dlJob && (dlJob.status === 'running' || dlJob.status === 'cancelling')) {
      return { ok: false, error: '正在下载中，先取消或等下载结束再清理' }
    }
    const jr = await resolveJava()
    if (!jr.ok) return needJava(jr)
    try {
      const out = await runAdvisor(jr, ['clean', catalogFile, modelsRoot], 30000)
      const parsed = JSON.parse(out.trim() || '{}')
      return { ok: true, removed: Array.isArray(parsed.removed) ? parsed.removed : [] }
    } catch (e) {
      return { ok: false, error: e.message || String(e) }
    }
  })
}
