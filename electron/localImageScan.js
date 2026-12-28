// 本机「查找相关萤宝图片 + 人工确认」流程（复用 JavaModels 测试台 server.mjs 的识别逻辑；组件放 resources/java-runtime）
// 只复用推理必需逻辑：遍历目录 -> 关键词 / CLIP 参考向量 / WD14 标签档案三级判定 ->
// 缩略图展示 -> 玩家确认/标错 -> 确认路径写入纯路径文件 + 参考样本反馈。
// 不复制 test-ui 的界面、主题颜色、server 与 data。
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { app, dialog } from 'electron'
import { resolveJava } from './javaRuntime.js'
import {
  getRecognizedPathsFile,
  readRecognizedPaths,
  addRecognizedPath,
  removeRecognizedPath,
  pickStoryImageForDate,
} from './recognizedPaths.js'
import {
  STRICT_CLIP_THRESHOLD,
  STRICT_CLIP_MARGIN,
  STRICT_WD14_PERCENT,
} from './recognitionConfig.js'

// 图片识别推理组件根目录：打包后随 extraResources 放在 resources/java-runtime，
// 开发态放在项目 resources/java-runtime（组件含 lib、scanner、node_modules）
const RUNTIME_ROOT = app.isPackaged
  ? path.join(process.resourcesPath, 'java-runtime')
  : path.join(app.getAppPath(), 'resources', 'java-runtime')
const TEST_UI_DIR = RUNTIME_ROOT
const LIB_DIR = path.join(TEST_UI_DIR, 'lib')
const SCANNER_JAVA = path.join(TEST_UI_DIR, 'scanner', 'ImageScanner.java')
// 若 scanner 目录已预编译出 ImageScanner.jar，则用 jar 模式（只需 JRE 即可运行）
const SCANNER_JAR = path.join(TEST_UI_DIR, 'scanner', 'ImageScanner.jar')
const SHARP_ENTRY = path.join(TEST_UI_DIR, 'node_modules', 'sharp', 'dist', 'index.mjs')
// 组件缺失时给玩家看的提示（不暴露内部路径）
const MISSING_COMPONENT_MSG = '当前版本未包含「图片识别」推理组件，暂时无法查找图片；请更新或重新安装完整版本'
const MIN_WORKERS = 1
const MAX_WORKERS = 32
const getSettingsFile = () => path.join(app.getPath('userData'), 'firefly_scan_settings.json')

// 按本机 CPU / 内存自动推荐并行识别数：识别是 CPU + 内存密集（每个 worker 约 400~600MB），
// 取「核数的一半」与「可用内存可承受数」的较小值，限制在 1~32。
function hardwareSuggestion() {
  const cores = os.cpus()?.length || 2
  const totalMb = Math.round(os.totalmem() / 1024 / 1024)
  const freeMb = Math.round(os.freemem() / 1024 / 1024)
  const byCpu = Math.max(1, Math.round(cores / 2))
  const byMem = Math.max(1, Math.floor(freeMb / 600))
  const recommended = Math.max(MIN_WORKERS, Math.min(MAX_WORKERS, byCpu, byMem))
  return { cores, totalMb, freeMb, recommended }
}
function loadWorkers() {
  const suggested = hardwareSuggestion().recommended
  try {
    const f = getSettingsFile()
    if (fs.existsSync(f)) {
      const d = JSON.parse(fs.readFileSync(f, 'utf8'))
      const v = Number(d.workers)
      if (Number.isFinite(v) && v >= MIN_WORKERS && v <= MAX_WORKERS) return Math.round(v)
    }
  } catch (_) {}
  return suggested
}
function saveWorkers(n) {
  try {
    fs.writeFileSync(getSettingsFile(), JSON.stringify({ workers: n }, null, 2), 'utf8')
    return true
  } catch (_) { return false }
}
let scanWorkers = loadWorkers()
// 与 test-ui/recognizer.mjs 一致的默认正样本，首次扫描（无反馈记录）时作为 CLIP 参考图
// 跟着推理组件目录走（resources/java-runtime/images），缺失时 getReference 会自动跳过
const DEFAULT_POSITIVES = [
  'firefly_one.png',
  'firefly_spring.png',
  'firefly_war.png',
  'firefly_zx.png',
  'small_loli.png',
].map((n) => path.join(RUNTIME_ROOT, 'images', n))

// 反馈样本文件（userData）：纯路径清单已移到 recognizedPaths.js（优先安装目录）
const getFeedbackFile = () => path.join(app.getPath('userData'), 'firefly_image_feedback.json')

function loadFeedback() {
  try {
    const f = getFeedbackFile()
    if (fs.existsSync(f)) {
      const d = JSON.parse(fs.readFileSync(f, 'utf8'))
      return { positives: Array.isArray(d.positives) ? d.positives : [], negatives: Array.isArray(d.negatives) ? d.negatives : [] }
    }
  } catch (e) {}
  return { positives: [], negatives: [] }
}
function saveFeedback(d) {
  try {
    fs.writeFileSync(getFeedbackFile(), JSON.stringify(d, null, 2), 'utf8')
    return true
  } catch (e) { return false }
}

const modCache = {}
async function loadLib(name) {
  if (modCache[name]) return modCache[name]
  const file = path.join(LIB_DIR, name)
  if (!fs.existsSync(file)) throw new Error(MISSING_COMPONENT_MSG)
  try {
    modCache[name] = await import(pathToFileURL(file).href)
  } catch (e) {
    // 底层报错带绝对路径/模块名，只写日志，不展示给玩家
    console.warn('[image-scan] 推理组件加载失败：' + name, e?.message || e)
    throw new Error('「图片识别」推理组件加载失败，请更新或重新安装完整版本')
  }
  return modCache[name]
}

// 扫描前确认推理组件齐全（lib 脚本 + sharp + 扫描器），缺了直接给可读提示
function scanComponentReady() {
  try {
    for (const n of ['recognizer.mjs', 'clip.mjs', 'wd14.mjs']) {
      if (!fs.existsSync(path.join(LIB_DIR, n))) return false
    }
    if (!fs.existsSync(SHARP_ENTRY)) return false
    if (!fs.existsSync(SCANNER_JAR) && !fs.existsSync(SCANNER_JAVA)) return false
    return true
  } catch (_) {
    return false
  }
}

// 底层模块缺失/加载报错常带绝对路径，换成面向玩家的提示
function friendlyScanError(err) {
  const raw = String((err && err.message) || err || '')
  if (/Cannot find module|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|Cannot find package|Failed to load|ERR_DLOPEN_FAILED/i.test(raw)) {
    return '「图片识别」组件运行异常，请更新或重新安装完整版本'
  }
  return raw || '未知错误'
}

// 参考样本向量缓存：确认/标错后失效重建
let refCache = null
async function getReference(rec) {
  const cfg = loadFeedback()
  const posSource = cfg.positives && cfg.positives.length ? cfg.positives : DEFAULT_POSITIVES
  const pos = posSource.filter((p) => fs.existsSync(p))
  const neg = (cfg.negatives || []).filter((p) => fs.existsSync(p))
  const key = [...pos, '|', ...neg].join('||')
  if (refCache && refCache.key === key) return refCache
  const c = await loadLib('clip.mjs')
  const positives = []
  for (const p of pos) {
    try { positives.push({ path: p, vec: await c.embedImageVector(p) }) } catch (_) {}
  }
  const negatives = []
  for (const p of neg) {
    try { negatives.push({ path: p, vec: await c.embedImageVector(p) }) } catch (_) {}
  }
  refCache = { key, positives, negatives }
  return refCache
}

// 扫描状态（单任务）
const scan = {
  running: false, stopped: false, phase: 'idle', message: '',
  listed: 0, processed: 0, found: [], roots: [], deduped: 0,
}
function publicScan() {
  return {
    running: scan.running, phase: scan.phase, message: scan.message,
    listed: scan.listed, processed: scan.processed, deduped: scan.deduped,
    found: scan.found, roots: scan.roots, workers: scanWorkers,
    confirmedCount: readRecognizedPaths().length,
  }
}

let sharpPromise = null
async function getSharp() {
  if (!sharpPromise) {
    if (!fs.existsSync(SHARP_ENTRY)) throw new Error(MISSING_COMPONENT_MSG)
    sharpPromise = import(pathToFileURL(SHARP_ENTRY).href).then((m) => m.default).catch((e) => {
      sharpPromise = null
      console.warn('[image-scan] sharp 加载失败：', e?.message || e)
      throw new Error('「图片识别」推理组件加载失败，请更新或重新安装完整版本')
    })
  }
  return sharpPromise
}

// dHash 指纹（与 test-ui/server.mjs 一致）：识别重复图，比较清晰度（像素数优先，其次文件大小）
const DEDUP_MAX_DISTANCE = 4
async function imageFingerprint(filePath) {
  try {
    const sharp = await getSharp()
    const meta = await sharp(filePath).metadata()
    const buf = await sharp(filePath)
      .flatten({ background: '#ffffff' })
      .resize(9, 8, { fit: 'fill' })
      .grayscale().raw().toBuffer()
    if (buf.length < 72) return null
    let bits = 0n
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        bits = (bits << 1n) | (buf[y * 9 + x] > buf[y * 9 + x + 1] ? 1n : 0n)
      }
    }
    return { hash: bits, pixels: (meta.width || 0) * (meta.height || 0), width: meta.width || 0, height: meta.height || 0 }
  } catch (_) {
    return null
  }
}
function hamming64(a, b) {
  let x = a ^ b
  let n = 0
  while (x) { x &= x - 1n; n++ }
  return n
}

let activeJava = null

// 与 test-ui 一致：关键词命中 / CLIP 参考图高度相似 / WD14 标签档案达标
async function judgeImage(it, rec, ref) {
  const p = it.path
  const kw = rec.matchKeyword(p)
  if (kw.length) {
    return { path: p, name: it.name || path.basename(p), size: it.size || 0, reason: `文件名/目录含关键词（${kw.join('、')}）`, verdict: null, by: 'keyword' }
  }
  let accepted = null
  try {
    const c = await loadLib('clip.mjs')
    const vec = await c.embedImageVector(p)
    const sc = rec.scoreVector(vec, ref)
    if (sc.refSim >= STRICT_CLIP_THRESHOLD && sc.refSim - sc.negSim >= STRICT_CLIP_MARGIN) {
      accepted = {
        path: p, name: it.name || path.basename(p), size: it.size || 0,
        percent: Math.round(sc.refSim * 100), reason: '参考图高度相似', verdict: null, by: 'clip',
      }
    }
  } catch (_) {}
  if (accepted) return accepted
  try {
    const wd = await loadLib('wd14.mjs')
    let tagged = await wd.tagImageFull(p)
    let profile = rec.scoreTagProfile(tagged.scores)
    if (rec.shouldRetryWhiteBalance(profile)) {
      const wb = await wd.tagImageFull(p, 0.35, 20, { whiteBalance: true })
      const p2 = rec.scoreTagProfile(wb.scores)
      profile = rec.mergeProfiles(profile, p2)
      if (p2.percent >= profile.percent) tagged = wb
    }
    if (profile.match && profile.percent >= STRICT_WD14_PERCENT) {
      return {
        path: p, name: it.name || path.basename(p), size: it.size || 0,
        percent: profile.percent, hits: profile.hits,
        reason: `标签对应 ${profile.percent}%${profile.hits.length ? '（' + profile.hits.join('、') + '）' : ''}`,
        verdict: null, by: 'wd14',
      }
    }
  } catch (_) {}
  return null
}

// Java 全盘/多目录枚举 + Node 并行三级判定（复用 test-ui/scanner/ImageScanner.java）
async function runScan(sender, roots, fullDisk, numWorkers, javaExe) {
  let java = null
  activeJava = null
  try {
    const rec = await loadLib('recognizer.mjs')
    const ref = await getReference(rec)
    const args = fs.existsSync(SCANNER_JAR)
      ? ['-Dfile.encoding=UTF-8', '-jar', SCANNER_JAR, ...roots]
      : ['-Dfile.encoding=UTF-8', SCANNER_JAVA, ...roots]
    scan.message = fullDisk ? 'Java 正在全盘扫描图片…' : `Java 正在扫描 ${roots.length} 个目录…`
    try { sender.send('local:scan-progress', publicScan()) } catch (_) {}
    java = spawn(javaExe || 'java', args, { cwd: TEST_UI_DIR, windowsHide: true })
    activeJava = java

    const pending = []
    const seen = new Set()
    const entries = [] // { item, hash, pixels } —— 指纹去重后只保留更清晰的一张
    scan.deduped = 0
    let producerDone = false
    let lastPush = 0
    const pushState = (force) => {
      const now = Date.now()
      if (!force && now - lastPush < 350) return
      lastPush = now
      scan.found = entries.map((e) => e.item)
      try { sender.send('local:scan-progress', publicScan()) } catch (_) {}
    }
    // 收录命中项：dHash 相似的重复图只保留更清晰的一张（像素数优先，其次文件大小）
    const pushFound = async (it) => {
      const fp = await imageFingerprint(it.path)
      if (fp) {
        const dup = entries.find((e) => e.hash != null && hamming64(e.hash, fp.hash) <= DEDUP_MAX_DISTANCE)
        if (dup) {
          const old = dup.item
          const better = fp.pixels > dup.pixels || (fp.pixels === dup.pixels && (it.size || 0) > (old.size || 0))
          scan.deduped++
          if (better) {
            dup.item = it
            dup.hash = fp.hash
            dup.pixels = fp.pixels
          }
          return
        }
        entries.push({ item: it, hash: fp.hash, pixels: fp.pixels })
      } else {
        entries.push({ item: it, hash: null, pixels: 0 })
      }
      scan.found = entries.map((e) => e.item)
    }
    const enqueue = (it) => {
      if (scan.stopped || !it || !it.path) return
      const norm = path.normalize(it.path).toLowerCase()
      if (seen.has(norm)) return
      seen.add(norm)
      scan.listed++
      if (pending.length > 1200 && java && java.stdout.isPaused()) java.stdout.resume()
      pending.push(it)
    }
    const worker = async () => {
      while (true) {
        if (scan.stopped) break
        const it = pending.shift()
        if (!it) {
          if (producerDone) break
          await new Promise((r) => setTimeout(r, 25))
          continue
        }
        if (pending.length < 150 && java && java.stdout.isPaused()) java.stdout.resume()
        scan.processed++
        const hit = await judgeImage(it, rec, ref)
        if (hit) {
          await pushFound(hit)
          pushState(true)
        } else {
          pushState(false)
        }
      }
    }

    let outBuf = ''
    java.stdout.on('data', (d) => {
      outBuf += d.toString('utf8')
      let idx
      while ((idx = outBuf.indexOf('\n')) >= 0) {
        const line = outBuf.slice(0, idx).trim()
        outBuf = outBuf.slice(idx + 1)
        if (!line) continue
        try { enqueue(JSON.parse(line)) } catch (_) {}
      }
      if (pending.length > 2000 && !java.stdout.isPaused()) java.stdout.pause()
    })
    java.stderr.on('data', (d) => {
      const txt = d.toString('utf8')
      const m = /PROGRESS dirs=(\d+) images=(\d+)/.exec(txt)
      if (m) {
        scan.message = `${fullDisk ? 'Java 全盘扫描' : 'Java 扫描目录'}：已扫到 ${m[2]} 张图片 · 已识别 ${scan.processed} 张 · 找到 ${entries.length} 张相关 · 去重 ${scan.deduped} 张`
        pushState(false)
      }
    })
    java.on('error', (e) => {
      scan.error = '启动 Java 失败：' + (e?.message || String(e))
      producerDone = true
    })
    java.on('close', (code) => {
      if (activeJava === java) activeJava = null
      if (code !== 0 && !scan.error && !scan.stopped) scan.error = `Java 扫描异常结束（退出码 ${code}）`
      producerDone = true
    })

    const workers = []
    for (let i = 0; i < numWorkers; i++) workers.push(worker())
    await Promise.all(workers)

    scan.found = entries.map((e) => e.item)
    scan.phase = 'done'
    scan.running = false
    scan.message = scan.stopped
      ? `已停止：识别 ${scan.processed} 张，找到 ${scan.found.length} 张相关图片（去重 ${scan.deduped} 张）`
      : `完成：Java 扫到 ${scan.listed} 张，识别 ${scan.processed} 张，找到 ${scan.found.length} 张相关图片（去重 ${scan.deduped} 张，只留更清晰的那张）${scan.error ? '（' + scan.error + '）' : ''}`
  } catch (e) {
    scan.phase = 'error'
    scan.running = false
    scan.message = '扫描失败：' + friendlyScanError(e)
  } finally {
    if (activeJava === java) activeJava = null
    try { sender.send('local:scan-progress', publicScan()) } catch (_) {}
  }
}

export function registerLocalImageScanIpc(ipcMain) {
  // 文件夹选择（多选，供玩家指向自己电脑上的图片目录）
  ipcMain.handle('local:choose-folders', async () => {
    try {
      const res = await dialog.showOpenDialog({
        title: '选择要查找萤宝图片的文件夹（可多选）',
        properties: ['openDirectory', 'multiSelections'],
      })
      return { success: true, canceled: !!res.canceled, paths: res.filePaths || [] }
    } catch (e) {
      return { success: false, error: e?.message || String(e) }
    }
  })

  ipcMain.handle('local:scan-status', async () => ({ success: true, ...publicScan() }))

  // 并行识别配置：按 CPU/内存自动推荐 + 玩家手动调整（扫描中修改下次生效）
  ipcMain.handle('local:scan-settings', async () => ({
    success: true,
    ...hardwareSuggestion(),
    workers: scanWorkers,
    min: MIN_WORKERS,
    max: MAX_WORKERS,
  }))
  ipcMain.handle('local:scan-set-workers', async (_event, { workers } = {}) => {
    const v = Number(workers)
    if (!Number.isFinite(v) || v < MIN_WORKERS || v > MAX_WORKERS) {
      return { success: false, error: `并行数量需在 ${MIN_WORKERS}~${MAX_WORKERS} 之间` }
    }
    const next = Math.round(v)
    scanWorkers = next
    saveWorkers(next)
    return { success: true, workers: next, ...hardwareSuggestion() }
  })

  // roots 为空 = Java 全电脑扫描；有 roots = Java 只扫这些目录
  ipcMain.handle('local:scan-start', async (event, { roots } = {}) => {
    if (scan.running) return { success: false, error: '已有查找任务正在运行' }
    // 推理组件没随版本带上时直接给可读提示，不去触发 Java 安装弹窗
    if (!scanComponentReady()) return { success: false, error: MISSING_COMPONENT_MSG }
    const list = (Array.isArray(roots) ? roots : []).map((r) => String(r || '').trim()).filter(Boolean)
    const fullDisk = list.length === 0
    // 扫描由 Java 执行：先确认有可用的 Java 17+，没有则让前端弹「安装/选择 Java」窗口
    const jr = await resolveJava()
    if (!jr.ok) {
      return {
        success: false,
        needJava: true,
        error: jr.error || '未检测到 Java 17+ 运行环境',
        java: { reason: jr.reason || 'not_found', tooOld: jr.tooOld || [] },
      }
    }
    if (scan.running) return { success: false, error: '已有查找任务正在运行' }
    scan.running = true
    scan.stopped = false
    scan.error = null
    scan.phase = 'scanning'
    scan.listed = 0
    scan.processed = 0
    scan.found = []
    scan.roots = list
    scan.message = fullDisk ? 'Java 正在全盘扫描图片…' : '正在准备查找…'
    runScan(event.sender, list, fullDisk, scanWorkers, jr.path)
    return { success: true, ...publicScan(), workers: scanWorkers }
  })

  ipcMain.handle('local:scan-stop', async () => {
    if (!scan.running) return { success: true }
    scan.stopped = true
    scan.message = '正在停止…'
    try { activeJava?.kill() } catch (_) {}
    return { success: true }
  })

  // 生成缩略图（供候选列表展示）
  ipcMain.handle('local:image-thumb', async (_event, { imagePath } = {}) => {
    const p = String(imagePath || '').trim()
    if (!p || !fs.existsSync(p)) return { success: false, error: '图片不存在' }
    try {
      const sharp = await getSharp()
      const buf = await sharp(p).flatten({ background: '#ffffff' }).resize(320, 320, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer()
      return { success: true, data: 'data:image/jpeg;base64,' + buf.toString('base64') }
    } catch (e) {
      return { success: false, error: e?.message || String(e) }
    }
  })

  // 玩家逐张确认 / 标错：确认写路径，标错移除路径并记为负样本
  ipcMain.handle('local:confirm-image', async (_event, { imagePath, positive } = {}) => {
    const p = String(imagePath || '').trim()
    if (!p || !fs.existsSync(p)) return { success: false, error: '图片不存在' }
    const yes = !!positive
    const fb = loadFeedback()
    const norm = path.normalize(p)
    const same = (a, b) => path.normalize(a).toLowerCase() === path.normalize(b).toLowerCase()
    fb.positives = fb.positives.filter((x) => !same(x, norm))
    fb.negatives = fb.negatives.filter((x) => !same(x, norm))
    ;(yes ? fb.positives : fb.negatives).push(norm)
    saveFeedback(fb)
    refCache = null
    if (yes) addRecognizedPath(p)
    else removeRecognizedPath(p)
    const item = scan.found.find((x) => same(x.path, p))
    if (item) item.verdict = yes ? 'yes' : 'no'
    return { success: true, confirmedCount: readRecognizedPaths().length, positive: yes }
  })

  // 一键保存：把本次找到、未标错的路径批量写入纯路径文件
  ipcMain.handle('local:confirm-all', async () => {
    const fb = loadFeedback()
    const neg = new Set((fb.negatives || []).map((x) => path.normalize(x).toLowerCase()))
    let added = 0
    for (const it of scan.found || []) {
      const p = String(it.path || '')
      if (!p || !fs.existsSync(p)) continue
      const norm = path.normalize(p).toLowerCase()
      if (it.verdict === 'no' || neg.has(norm)) continue
      if (addRecognizedPath(p)) added++
    }
    return { success: true, added, confirmedCount: readRecognizedPaths().length }
  })

  // 已确认的纯路径清单
  ipcMain.handle('local:recognized-paths', async () => ({
    success: true,
    file: getRecognizedPathsFile(),
    paths: readRecognizedPaths(),
    feedback: loadFeedback(),
  }))

  // 日历每日故事：按日期从已确认路径中稳定挑一张未用过的图（同一天重复点击不换图）
  // usedPaths：其它日期已占用的来源路径；若没有剩余可用图片，返回 { success:true, empty:true }
  ipcMain.handle('local:pick-story-image', async (_event, { dateKey, usedPaths } = {}) =>
    pickStoryImageForDate(dateKey, usedPaths)
  )
}
