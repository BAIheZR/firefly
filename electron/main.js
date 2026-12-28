import { app, BrowserWindow, ipcMain, dialog, shell, Menu, session, nativeImage } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import net from 'node:net'
import tls from 'node:tls'
import { fileURLToPath } from 'url'
import { dirname, join, extname, basename } from 'path'
import { exec } from 'node:child_process'
import { initErrorReporter, log as reportLog, watchMainWindow, flushPendingCritical } from './errorReporter.js'
import { createRoom, closeRoom, stopServer } from './multiplayer/wsServer.js'
import { registerJavaIpc } from './javaRuntime.js'
import { registerModelAdvisorIpc } from './modelAdvisor.js'
import { registerLocalInferenceIpc } from './localInference.js'
import { registerLocalImageScanIpc } from './localImageScan.js'
// 地址解析与渲染进程共用同一份纯函数（src/utils/netAddr.js），避免两套实现漂移
import { parseHostPort } from '../src/utils/netAddr.js'

// 主窗口引用（模块级，供单实例 second-instance 回调聚焦使用）
let mainWindow = null

// ===== 用户数据目录（必须在单实例锁之前确定）=====
// 目录名就是「数据身份」：localStorage（等级/好感/物品/AI 记忆）和 save_slot_*.cns 全在里面，
// 换目录必须配套迁移，否则等于给所有老玩家开一套空号。
// 选英文目录名：中文路径在个别压缩/备份/杀软工具里容易出问题。
const preferredUserData = join(app.getPath('appData'), 'firefly-care-diary')

// 目录里是否真的存有游戏数据（Electron 自动建的壳目录、只有 Logs 的空目录不算）
function dirHasGameData(dir) {
  try {
    if (!fs.existsSync(dir)) return false
    const names = fs.readdirSync(dir)
    if (names.some((n) => /^save_slot_\d+\.cns$/.test(n))) return true
    if (names.includes('Local Storage')) return true // localStorage 主库
    if (names.includes('Preferences')) return true
    return false
  } catch (_) {
    return false
  }
}

// 迁移时只搬「游戏数据」，不搬 Chromium 缓存。
// 实测旧目录 281MB，其中 Cache / Code Cache / GPUCache 占 275MB 且可再生成；
// 真实数据（localStorage + 槽位 + 图片 + 备份）不到 1MB。整包拷贝会让首次启动卡很久。
const MIGRATE_ENTRIES = [
  'Local Storage',   // 等级 / 好感 / 物品 / AI 记忆等全部游戏进度
  'Session Storage',
  'Network',         // 联机相关 cookie（很小）
  'Preferences',
  'images',          // 头像 / 自定义背景
  'data',            // 自动保存快照
  'Logs',            // 错误日志（售后排查用）
]

// 白名单迁移：目录条目 + 根目录下的 save_slot_*.cns
function migrateGameData(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true })
  for (const name of MIGRATE_ENTRIES) {
    const src = join(srcDir, name)
    if (!fs.existsSync(src)) continue
    const dest = join(destDir, name)
    if (fs.statSync(src).isDirectory()) copyDirMerge(src, dest)
    else fs.copyFileSync(src, dest)
  }
  for (const name of fs.readdirSync(srcDir)) {
    if (/^save_slot_\d+\.cns$/.test(name)) {
      fs.copyFileSync(join(srcDir, name), join(destDir, name))
    }
  }
}

try {
  if (path.resolve(app.getPath('userData')) !== path.resolve(preferredUserData)) {
    if (!dirHasGameData(preferredUserData)) {
      fs.mkdirSync(preferredUserData, { recursive: true })
      // 迁移优先级：上一版目录 → 更早的两个旧目录。
      // 只搬第一个「确实有数据」的，源目录原样保留作备份（不删除、不改名）。
      const legacyDirs = [
        join(app.getPath('appData'), 'yingguangjiyou'),
        join(app.getPath('appData'), '萤光纪游'),
        join(app.getPath('appData'), 'cas_nodeItem'),
      ]
      for (const legacyDir of legacyDirs) {
        if (!dirHasGameData(legacyDir)) continue
        // 先复制到临时目录，成功后再整体替换目标：
        // 万一迁移途中进程被杀，不会留下「有 Local Storage 但内容是半套」的假完整目录
        // （那种目录会让下次启动误判为"已有数据"而跳过迁移，等于丢档）。
        const tmpDir = preferredUserData + '.migrating'
        try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch (_) { /* 忽略 */ }
        fs.mkdirSync(tmpDir, { recursive: true })
        migrateGameData(legacyDir, tmpDir)
        try { fs.rmSync(preferredUserData, { recursive: true, force: true }) } catch (_) { /* 忽略 */ }
        fs.renameSync(tmpDir, preferredUserData)
        break
      }
    }
    app.setPath('userData', preferredUserData)
  }
} catch (_) { /* 迁移失败不阻塞启动，原目录仍然可用 */ }

// 单实例锁：防止玩家多开游戏导致存档互相覆盖。
// GPU 崩溃降级后的恢复实例由旧实例 relaunch 唤起，无需再抢锁，否则会被静默退出
const isGpuRecovery = app.commandLine.hasSwitch('disable-gpu') || process.argv.includes('--disable-gpu')
const gotTheLock = isGpuRecovery ? true : app.requestSingleInstanceLock()
if (!gotTheLock) {
  // 已有实例在运行：不再静默退出，留痕便于排查闪白屏
  try {
    const logsDir = path.join(app.getPath('userData'), 'Logs')
    fs.mkdirSync(logsDir, { recursive: true })
    fs.appendFileSync(path.join(logsDir, '单实例锁.log'), `[${new Date().toISOString()}] 已有实例占用单实例锁，本实例退出\n`, 'utf8')
  } catch (_) { /* 诊断日志写入失败不影响退出 */ }
  console.warn('[main] 已有实例在运行，本实例退出（单实例锁被占用）')
  app.quit()
} else {
  // 第二个实例被启动时，聚焦到已打开的主窗口
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL

// 是否为开发模式：只有「连着 Vite dev server 跑」才算开发。
// 打包后的客户端、或直接 electron 跑已构建的 dist，都视为生产 → 屏蔽开发者工具。
const IS_DEV = !!VITE_DEV_SERVER_URL
// 兜底开关：排查线上问题时可用 YG_ALLOW_DEVTOOLS=1 临时放行开发者工具
const ALLOW_DEVTOOLS = IS_DEV || process.env.YG_ALLOW_DEVTOOLS === '1'

// 会触发开发者工具 / 查看源码的快捷键（key 统一小写比较）
function isDevToolsShortcut(input) {
  const key = String(input.key || '').toLowerCase()
  const ctrlOrCmd = input.control || input.meta
  return (
    key === 'f12' ||
    // Ctrl/Cmd + Shift + I / J / C：开发者工具、控制台、元素选择器
    !!(ctrlOrCmd && input.shift && (key === 'i' || key === 'j' || key === 'c')) ||
    // Ctrl/Cmd + U：查看网页源码
    !!(ctrlOrCmd && key === 'u')
  )
}

// 用户数据目录（preferredUserData）与老目录迁移已提前到「单实例锁」之前定义，
// 这样单实例锁和 Chromium 的 localStorage 都用同一个目录，避免新旧进程各锁各的。

// 递归合并复制目录（目标已存在的文件会被覆盖）
function copyDirMerge(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true })
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = join(srcDir, entry.name)
    const dest = join(destDir, entry.name)
    if (entry.isDirectory()) copyDirMerge(src, dest)
    else fs.copyFileSync(src, dest)
  }
}

// 初始化 PCL 风格错误报告系统（必须在 app ready 前）
initErrorReporter()

const AUDIO_EXTS = ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.opus', '.wma']
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp']

// 应用数据目录
const userDataPath = app.getPath('userData')
const imagesPath = join(userDataPath, 'images')

// 确保图片存储目录存在
if (!fs.existsSync(imagesPath)) {
  fs.mkdirSync(imagesPath, { recursive: true })
}

function createWindow() {
  // 图标定位：开发根目录、dist 内 public 拷贝、打包后 asar 外部的 extraFiles 三层覆盖
  const rootIcon = join(__dirname, '..', 'favicon.ico')
  const distIcon = join(__dirname, '..', 'dist', 'favicon.ico')
  const asarExternalIcon = join(process.resourcesPath, '..', 'favicon.ico')
  let iconPath
  if (fs.existsSync(rootIcon)) iconPath = rootIcon
  else if (fs.existsSync(distIcon)) iconPath = distIcon
  else if (fs.existsSync(asarExternalIcon)) iconPath = asarExternalIcon

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: '萤养日记',
    icon: iconPath,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // 允许加载本地文件资源
      webSecurity: false,
      // 客户端（打包 / 已构建）彻底关闭开发者工具，玩家打不开控制台。
      // 这是最硬的一层：devTools=false 时连 openDevTools() 都无效。
      devTools: ALLOW_DEVTOOLS,
    },
  })
  // Windows 任务栏图标：在窗口 ready-to-show 后设置，避免被 electron.exe 默认图标覆盖
  mainWindow.once('ready-to-show', () => {
    try {
      if (process.platform === 'win32' && iconPath && fs.existsSync(iconPath)) {
        const appIcon = nativeImage.createFromPath(iconPath)
        if (!appIcon.isEmpty()) {
          mainWindow.setAppDetails({ appIcon })
          mainWindow.setIcon(appIcon)
        }
      }
    } catch (_) { /* ignore older Electron APIs */ }
  })

  // 开发者工具快捷键：生产一律吞掉（F12 / Ctrl+Shift+I/J/C / Ctrl+U 无反应），开发保留 F12 与 Ctrl+Shift+I
  mainWindow.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return
    if (!isDevToolsShortcut(input)) return

    if (!ALLOW_DEVTOOLS) {
      e.preventDefault()
      return
    }
    const key = String(input.key || '').toLowerCase()
    if (key === 'f12' || ((input.control || input.meta) && input.shift && key === 'i')) {
      if (mainWindow.webContents.isDevToolsOpened()) mainWindow.webContents.closeDevTools()
      else mainWindow.webContents.openDevTools({ mode: 'detach' })
    }
  })

  // 第三道保险：万一有人绕过快捷键把开发者工具打开（例如调试协议），立刻关掉
  if (!ALLOW_DEVTOOLS) {
    mainWindow.webContents.on('devtools-opened', () => {
      try { mainWindow.webContents.closeDevTools() } catch (_) { /* ignore */ }
    })
  }

  mainWindow.on('closed', () => {
    try { mainWindow.webContents.closeDevTools() } catch (_) { /* ignore */ }
  })

  // 退出前保存：先把关闭拦下来，通知渲染进程写一份「退出快照」，
  // 写完（或 2.5s 超时兜底）再真正关闭 —— 否则进程先退，文件还没落盘，等于没存。
  let allowClose = false
  mainWindow.on('close', (e) => {
    if (allowClose) return
    const win = mainWindow
    if (!win || win.webContents.isDestroyed()) return
    e.preventDefault()
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      allowClose = true
      try { win.close() } catch (_) { /* 已销毁则忽略 */ }
    }
    ipcMain.once('app:exit-save-finished', finish)
    setTimeout(finish, 1500) // 兜底：渲染进程卡死/未注册时不能把窗口永远卡住
    try {
      win.webContents.send('app:prepare-exit-save')
    } catch (_) {
      finish()
    }
  })

  if (VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // 生产 asar 环境：dist 与 dist-electron 都在 app.asar 内部，优先用相对路径
    const indexInAsar = join(__dirname, '..', 'dist', 'index.html')
    const indexExternal = join(process.resourcesPath, 'app', 'dist', 'index.html')
    const target = fs.existsSync(indexInAsar) ? indexInAsar : indexExternal
    mainWindow.loadFile(target)
  }

  // 接入错误报告系统：白屏看门狗 + 渲染进程崩溃/加载失败/预加载错误监听
  watchMainWindow(mainWindow)
}

// 联机隧道：自签名证书放行
const trustedWsHosts = new Set()

ipcMain.handle('mp:trust-ws-host', (_event, host) => {
  const h = String(host || '').trim().toLowerCase()
  if (h) {
    trustedWsHosts.add(h)
  }
  return true
})

app.on('certificate-error', (event, _webContents, url, error, _certificate, callback) => {
  let host = ''
  try {
    host = new URL(url).host.toLowerCase()
  } catch (_) { /* 无法解析则按默认行为拒绝 */ }
  if (host && trustedWsHosts.has(host)) {
    event.preventDefault()
    console.warn(`[mp] 已放行联机隧道主机的证书校验：${host}（${error}）`)
    callback(true)
    return
  }
  // 未登记的站点一律拒绝，但把拒绝原因打进日志：AI 接口等出问题时便于定位
  console.warn(`[mp] 证书校验未通过且未登记放行：${host || url}（${error}）`)
  callback(false)
})

// 第二道保险。certificate-error 是「校验已经失败之后」才触发的事件，对 WebSocket 握手
function installCertificateVerifyProc() {
  const ses = session.defaultSession
  if (!ses || typeof ses.setCertificateVerifyProc !== 'function') return
  ses.setCertificateVerifyProc((request, callback) => {
    const host = String(request.hostname || '').toLowerCase()
    const port = Number(request.port) || 0
    const withPort = port && port !== 443 ? `${host}:${port}` : host
    if (host && (trustedWsHosts.has(host) || trustedWsHosts.has(withPort))) {
      console.warn(`[mp] 证书校验放行（verify proc）：${withPort}`)
      callback(0)
      return
    }
    // -3 = 采用 Chromium 的默认校验结果（即维持严格校验）
    callback(-3)
  })
}

app.whenReady().then(() => {
  // 固定 AppUserModelId：与 electron-builder.yml 的 appId 一致，
  app.setAppUserModelId('com.cas.nodeitem')
  Menu.setApplicationMenu(null)
  // 注册联机隧道的证书放行回调（必须在 session 可用之后）
  installCertificateVerifyProc()
  // Java 运行环境：检测 / 手动指定 / 自动下载（供模型检测、图片识别共用）
  registerJavaIpc(ipcMain)
  // 模型下载 · 电脑配置检测（Java ModelAdvisor 接口，缺文件时返回 notReady）
  registerModelAdvisorIpc(ipcMain)
  // 本地离线推理：无 API Key 对话 + 每日图片小故事（复用本地模型目录）
  registerLocalInferenceIpc(ipcMain)
  // 本机查找相关萤宝图片 + 人工确认（参考 test-ui）
  registerLocalImageScanIpc(ipcMain)
  flushPendingCritical()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
  createWindow()
})

app.on('window-all-closed', () => {
  stopServer()
  if (process.platform !== 'darwin') {
    // ★ 别立刻 quit：stopServer() 刚向每个房间广播了「房间已关闭」，而 socket 发送是异步的，
    //   进程马上退出会把还没 flush 出去的帧一起带走，在场的人就收不到通知、卡在游戏页里
    //   （2026-10-05 修）。200ms 足够把这几十字节发完。
    setTimeout(() => app.quit(), 200)
  }
})

// IPC: 文件对话框
ipcMain.handle('dialog:show-open', async (_event, options) => {
  const result = await dialog.showOpenDialog(options)
  return result
})

ipcMain.handle('dialog:show-save', async (_event, options) => {
  const result = await dialog.showSaveDialog(options)
  return result
})

// IPC: 强制退出应用（撤销条款同意等场景）
ipcMain.handle('app:quit', async () => {
  app.quit()
  return { success: true }
})

// IPC: 用系统浏览器打开外链（Windows 优先 Edge）
ipcMain.handle('shell:open-external', async (_event, url) => {
  if (!url) return { success: false, error: 'URL 为空' }
  try {
    if (process.platform === 'win32') {
      // 优先尝试用 Edge 打开
      await new Promise((resolve, reject) => {
        exec(`start msedge "${url}"`, (err) => {
          if (err) reject(err)
          else resolve()
        })
      })
      return { success: true }
    }
    // 非 Windows 用系统默认浏览器
    await shell.openExternal(url)
    return { success: true }
  } catch (e) {
    // Edge 打开失败，回退到系统默认浏览器
    try {
      await shell.openExternal(url)
      return { success: true }
    } catch (e2) {
      return { success: false, error: e2.message }
    }
  }
})

// IPC: 图片存储
ipcMain.handle('storage:save-image', async (_event, { id, data, ext }) => {
  try {
    const fileName = `${id}.${ext}`
    const filePath = join(imagesPath, fileName)
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'))
    return { success: true, path: filePath }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('storage:delete-image', async (_event, { id, ext }) => {
  try {
    const fileName = `${id}.${ext}`
    const filePath = join(imagesPath, fileName)
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('storage:list-images', async () => {
  try {
    if (!fs.existsSync(imagesPath)) {
      return []
    }
    return fs.readdirSync(imagesPath)
  } catch (err) {
    return []
  }
})

ipcMain.handle('storage:get-image', async (_event, { id, ext }) => {
  try {
    const fileName = `${id}.${ext}`
    const filePath = join(imagesPath, fileName)
    if (!fs.existsSync(filePath)) {
      return { success: false, error: '文件不存在' }
    }
    const data = fs.readFileSync(filePath, { encoding: 'base64' })
    return { success: true, data }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

// IPC: 文件操作 
ipcMain.handle('fs:write-file', async (_event, { path: targetPath, content }) => {
  try {
    fs.writeFileSync(targetPath, content, 'utf-8')
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('fs:read-file', async (_event, { path: targetPath }) => {
  try {
    const content = fs.readFileSync(targetPath, 'utf-8')
    return { success: true, content }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

// IPC: 清空全部本地数据（存档槽文件 + 图片目录）
ipcMain.handle('storage:clear-all', async () => {
  const result = { removedSlots: 0, removedImages: 0, errors: [] }
  // 1) 删除全部存档槽文件 save_slot_<n>.cns（含槽位数上限之外的残留文件）
  try {
    if (fs.existsSync(userDataPath)) {
      for (const name of fs.readdirSync(userDataPath)) {
        if (!/^save_slot_\d+\.cns$/.test(name)) continue
        try {
          fs.unlinkSync(join(userDataPath, name))
          result.removedSlots++
        } catch (e) {
          result.errors.push(`${name}: ${e.message}`)
        }
      }
    }
    // 2) 清空图片目录（头像、壁纸等落盘图片）
    if (fs.existsSync(imagesPath)) {
      for (const name of fs.readdirSync(imagesPath)) {
        const target = join(imagesPath, name)
        try {
          if (fs.statSync(target).isDirectory()) continue
          fs.unlinkSync(target)
          result.removedImages++
        } catch (e) {
          result.errors.push(`${name}: ${e.message}`)
        }
      }
    }
    return { success: true, ...result }
  } catch (err) {
    return { success: false, error: err.message, ...result }
  }
})

// IPC: 存档槽（每个槽位独立文件，支持大小号）
const getSaveSlotPath = (slotId) => join(userDataPath, `save_slot_${slotId}.cns`)

ipcMain.handle('game:save-slot', async (_event, { slotId, payload }) => {
  try {
    const filePath = getSaveSlotPath(slotId)
    fs.writeFileSync(filePath, JSON.stringify(payload), 'utf-8')
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle('game:load-slot', async (_event, slotId) => {
  try {
    const filePath = getSaveSlotPath(slotId)
    if (!fs.existsSync(filePath)) return { success: true, payload: null }
    const raw = fs.readFileSync(filePath, 'utf-8')
    return { success: true, payload: JSON.parse(raw) }
  } catch (err) {
    // 存档损坏：把坏档备份到 Logs/corrupted 后按空档处理，避免玩家卡死
    try {
      const backupDir = join(userDataPath, 'Logs', 'corrupted')
      fs.mkdirSync(backupDir, { recursive: true })
      const sourcePath = getSaveSlotPath(slotId)
      if (fs.existsSync(sourcePath)) {
        fs.copyFileSync(sourcePath, join(backupDir, `save_slot_${slotId}_${Date.now()}.cns.bak`))
      }
    } catch (_) { /* 备份失败不阻塞读取 */ }
    reportLog('ERROR', '存档', `存档槽 ${slotId} 读取失败，坏档已自动备份（原文件保留）`, err?.stack || err?.message)
    return { success: false, error: err.message, payload: null }
  }
})

ipcMain.handle('game:delete-slot', async (_event, slotId) => {
  try {
    const filePath = getSaveSlotPath(slotId)
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

// ===== 自动保存 =====
// 落盘目录：<userData>/data（不存在则自动创建）。
// 每次生成一份独立文件，文件名带时间戳；同一秒重复触发时追加序号，**绝不覆盖已有文件**。
const getAutoSaveDir = () => {
  const dir = join(userDataPath, 'data')
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  return dir
}

const pad2 = (n) => String(n).padStart(2, '0')
const autoSaveStamp = (d = new Date()) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_` +
  `${pad2(d.getHours())}-${pad2(d.getMinutes())}-${pad2(d.getSeconds())}`

// 仅返回目录路径（设置页用来展示「保存到哪」）
ipcMain.handle('game:auto-save-dir', async () => {
  try {
    return { success: true, dir: getAutoSaveDir() }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

// 统一写入一份自动保存快照（时间戳命名，绝不覆盖已有文件）
function writeAutoSave(slotId, payload) {
  if (!slotId) throw new Error('没有激活的存档槽')
  const dir = getAutoSaveDir()
  const base = `autosave_slot${slotId}_${autoSaveStamp()}`
  let filePath = join(dir, `${base}.json`)
  let n = 2
  while (fs.existsSync(filePath)) {
    filePath = join(dir, `${base}-${n}.json`)
    n += 1
  }
  const body = {
    ...(payload || {}),
    // __ 前缀：保证「导入存档」按白名单读 key 时会自动忽略这些元信息
    __autoSave: { slotId, savedAt: Date.now(), appVersion: app.getVersion() },
  }
  fs.writeFileSync(filePath, JSON.stringify(body), 'utf-8')
  return { success: true, filePath, fileName: basename(filePath) }
}

ipcMain.handle('game:auto-save', async (_event, { slotId, payload } = {}) => {
  try {
    return writeAutoSave(slotId, payload)
  } catch (err) {
    reportLog('ERROR', '自动保存', '自动保存写入失败', err?.stack || err?.message)
    return { success: false, error: err.message }
  }
})


// IPC: 音乐功能
ipcMain.handle('music:pick-folder', async () => {
  try {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true }
    }
    const folderPath = result.filePaths[0]
    const list = scanMusicFolder(folderPath)
    return { success: true, folderPath, tracks: list }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

// 扫描指定文件夹中的音乐文件
ipcMain.handle('music:scan-folder', async (_event, { folderPath }) => {
  try {
    if (!folderPath || !fs.existsSync(folderPath)) {
      return { success: false, error: '文件夹不存在' }
    }
    const list = scanMusicFolder(folderPath)
    return { success: true, folderPath, tracks: list }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

// 读取本地文件为 base64 dataURL（供 audio 元素播放）
ipcMain.handle('music:read-file', async (_event, { filePath }) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) {
      return { success: false, error: '文件不存在' }
    }
    const ext = extname(filePath).toLowerCase().replace('.', '')
    const mimeMap = {
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      ogg: 'audio/ogg',
      flac: 'audio/flac',
      m4a: 'audio/mp4',
      aac: 'audio/aac',
      opus: 'audio/opus',
      wma: 'audio/x-ms-wma',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      gif: 'image/gif',
      bmp: 'image/bmp',
      webp: 'image/webp'
    }
    const mime = mimeMap[ext] || 'application/octet-stream'
    const data = fs.readFileSync(filePath, { encoding: 'base64' })
    const dataURL = `data:${mime};base64,${data}`
    return { success: true, dataURL }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

// 扫描音乐文件夹：音频文件 + 封面图匹配
function scanMusicFolder(folderPath) {
  const entries = fs.readdirSync(folderPath, { withFileTypes: true })
  const audioFiles = []
  const imageFiles = []

  for (const entry of entries) {
    if (!entry.isFile()) continue
    const name = entry.name
    const ext = extname(name).toLowerCase()
    if (AUDIO_EXTS.includes(ext)) {
      audioFiles.push(name)
    } else if (IMAGE_EXTS.includes(ext)) {
      imageFiles.push(name)
    }
  }

  const tracks = audioFiles.map((audioName) => {
    const audioPath = join(folderPath, audioName)
    const baseName = basename(audioName, extname(audioName))
    // 优先匹配同名图片，否则匹配 cover/front/folder 等通用封面名，否则取第一张图
    let coverName = imageFiles.find((img) => basename(img, extname(img)).toLowerCase() === baseName.toLowerCase())
    if (!coverName) {
      coverName = imageFiles.find((img) => /^(cover|folder|front|album|thumb|封面)$/i.test(basename(img, extname(img))))
    }
    if (!coverName && imageFiles.length > 0) {
      coverName = imageFiles[0]
    }
    return {
      title: baseName,
      fileName: audioName,
      filePath: audioPath,
      coverPath: coverName ? join(folderPath, coverName) : null
    }
  })
  return tracks
}

// IPC: 官方游戏启动 
const SR_DOWNLOAD_URL = 'https://sr.mihoyo.com/'

// 校验路径是否为可执行文件（不再限制文件名，任何 .exe 都允许）
const isValidLauncher = (p) => {
  if (!p) return false
  return extname(p).toLowerCase() === '.exe'
}

// 1. 选择游戏路径：弹出系统文件选择器，允许选择任意 .exe
ipcMain.handle('select-game-path', async () => {
  try {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      title: '请选择游戏可执行文件',
      defaultPath: 'C:\\Program Files\\',
      filters: [{ name: '可执行文件', extensions: ['exe'] }]
    })
    if (result.canceled || !result.filePaths.length) {
      return { path: '', error: '' }
    }
    const selected = result.filePaths[0]
    if (!isValidLauncher(selected)) {
      return {
        path: '',
        error: '文件格式不正确，请选择 .exe 文件'
      }
    }
    return { path: selected, error: '' }
  } catch (err) {
    console.error('选择游戏路径失败:', err)
    return { path: '', error: err.message }
  }
})

// 2. 启动游戏：路径为 .exe 且文件存在则启动，否则跳转官网下载
ipcMain.handle('launch-game', async (_event, gamePath) => {
  // 路径为可执行文件且文件确实存在 → 直接启动
  if (isValidLauncher(gamePath) && fs.existsSync(gamePath)) {
    try {
      const errMsg = await shell.openPath(gamePath)
      if (!errMsg) {
        return { success: true, msg: '正在启动官方游戏...' }
      }
      // openPath 返回非空字符串表示错误信息
      return { success: false, msg: `启动失败：${errMsg}` }
    } catch (e) {
      return { success: false, msg: '启动失败，请检查路径权限。' }
    }
  }

  // 路径未配置 / 不是 .exe / 文件不存在 → 跳转官网下载
  if (process.platform === 'win32') {
    exec(`start msedge "${SR_DOWNLOAD_URL}"`, (error) => {
      if (error) {
        // 没装 Edge，回退到系统默认浏览器
        shell.openExternal(SR_DOWNLOAD_URL)
      }
    })
  } else {
    // macOS / Linux：直接用系统默认浏览器
    shell.openExternal(SR_DOWNLOAD_URL)
  }
  return { success: false, msg: '未检测到游戏，正在跳转官网下载...' }
})

//  IPC: AI 对话（通用 OpenAI 兼容接口） 
ipcMain.handle('ai:chat', async (_event, { config, messages }) => {
  try {
    const { baseUrl, apiKey, model } = config || {}
    if (!baseUrl || !apiKey || !model) {
      return { success: false, error: 'AI 配置不完整，请先在设置中填写' }
    }
    const url = baseUrl.replace(/\/+$/, '') + '/chat/completions'
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, messages, temperature: 0.8 }),
      signal: AbortSignal.timeout(60000),
    })
    if (!resp.ok) {
      const errText = await resp.text()
      return { success: false, error: `请求失败(${resp.status})：${errText}` }
    }
    // 兼容：个别错误地址会返回 HTML 页面而非 JSON，避免暴露 "Unexpected token <" 这种技术报错
    const contentType = resp.headers.get('content-type') || ''
    let data
    try {
      data = await resp.json()
    } catch (e) {
      const hint = /text\/html/i.test(contentType)
        ? '（接口返回的是网页而不是 JSON，多半是 baseUrl 地址填错了，请检查设置里的接口地址）'
        : ''
      return { success: false, error: `返回内容解析失败${hint}` }
    }
    const content = data?.choices?.[0]?.message?.content
    if (!content) {
      return { success: false, error: 'AI 未返回有效内容', data }
    }
    return { success: true, content }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

// IPC: 多人联机（房主模式）
function listLocalIps() {
  const out = []
  const ifaces = os.networkInterfaces()
  for (const [name, addrs] of Object.entries(ifaces)) {
    for (const a of addrs || []) {
      // Node 18 起 family 是数字 4，更早的版本是字符串 'IPv4'，两种都要兼容
      const isV4 = a.family === 'IPv4' || a.family === 4
      if (!isV4 || a.internal) continue
      out.push({ name, address: a.address, virtual: isVirtualAdapter(name) })
    }
  }
  // 排序只决定下拉框的默认选中项：虚拟组网网卡优先（异地联机是主线场景），其次常见局域网段
  out.sort((x, y) => ipRank(x) - ipRank(y))
  return out
}

// 虚拟组网工具的网卡名特征；让「异地联机」这一主场景默认选中正确的地址
function isVirtualAdapter(name) {
  return /zerotier|tailscale|easytier|wireguard|openvpn|tap|tun|蒲公英|星空/i.test(name || '')
}

function ipRank(ip) {
  if (ip.virtual) return 0
  if (ip.address.startsWith('192.168.')) return 1
  if (ip.address.startsWith('172.')) return 2
  if (ip.address.startsWith('10.')) return 3
  return 4
}

ipcMain.handle('mp:list-ips', async () => ({ success: true, lanIps: listLocalIps() }))

// 联机：探测穿透地址可用哪种协议  
// 地址解析用 src/utils/netAddr.js 的共享实现（默认端口由环境变量决定）
const PROBE_DEFAULT_PORT = Number(process.env.MP_PORT) || 8765

// 只测 TCP 能否连上（用来区分「端口不通」与「端口通但协议不对」）
function probeTcp(host, port, timeout = 4000) {
  return new Promise((resolve) => {
    const sock = net.connect({ host, port })
    let settled = false
    const done = (ok, err) => {
      if (settled) return
      settled = true
      try { sock.destroy() } catch (_) { /* ignore */ }
      resolve({ ok, error: err || '' })
    }
    sock.setTimeout(timeout)
    sock.once('connect', () => done(true))
    sock.once('timeout', () => done(false, `TCP 连接超时（${timeout}ms）`))
    sock.once('error', (e) => done(false, `TCP 连接失败：${e.code || e.message}`))
  })
}

// 试 TLS 握手。rejectUnauthorized:false 是刻意的：穿透工具下发的就是自签名证书，
// 这里只关心「端口是否讲 TLS」；证书可不可信由客户端侧的放行逻辑决定。
function probeTls(host, port, timeout = 6000) {
  return new Promise((resolve) => {
    let sock
    try {
      sock = tls.connect({ host, port, servername: host, rejectUnauthorized: false })
    } catch (e) {
      return resolve({ ok: false, error: e.message })
    }
    let settled = false
    const done = (r) => {
      if (settled) return
      settled = true
      try { sock.destroy() } catch (_) { /* ignore */ }
      resolve(r)
    }
    sock.setTimeout(timeout)
    sock.once('secureConnect', () => {
      const cert = sock.getPeerCertificate() || {}
      const fmt = (o) => (o && typeof o === 'object' ? Object.entries(o).map(([k, v]) => `${k}=${v}`).join(', ') : '')
      const subject = fmt(cert.subject)
      const issuer = fmt(cert.issuer)
      done({ ok: true, subject, issuer, selfSigned: !!subject && subject === issuer })
    })
    sock.once('timeout', () => done({ ok: false, error: 'TLS 握手超时' }))
    sock.once('error', (e) => done({ ok: false, error: `TLS 握手失败：${e.code || e.message}` }))
  })
}

// 试明文 HTTP：穿透节点拦明文时这里会看到 501 + SakuraFrp 标记，
// 而项目自己的 ws 服务对普通 GET 回的是 426 Upgrade Required —— 两者可区分。
function probePlainHttp(host, port, timeout = 5000) {
  return new Promise((resolve) => {
    const sock = net.connect({ host, port })
    let raw = ''
    let settled = false
    const parse = () => {
      const head = raw.slice(0, 2048)
      const statusLine = (head.split('\r\n')[0] || '').trim()
      const blocked = /(?:\b501\b|SakuraFrp|natfrp|Not Implemented)/i.test(head)
      return { blocked, statusLine, head }
    }
    const done = (r) => {
      if (settled) return
      settled = true
      try { sock.destroy() } catch (_) { /* ignore */ }
      resolve(r)
    }
    sock.setTimeout(timeout)
    sock.once('connect', () => {
      sock.write(`GET / HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`)
    })
    sock.on('data', (chunk) => {
      raw += chunk.toString('latin1')
      if (raw.length >= 2048 || /\r\n\r\n/.test(raw)) done(parse())
    })
    sock.once('timeout', () => done(raw ? parse() : { blocked: false, statusLine: '', head: '', error: '明文探测无响应' }))
    sock.once('error', (e) => done({ blocked: false, statusLine: '', head: '', error: `明文探测失败：${e.code || e.message}` }))
  })
}

ipcMain.handle('mp:probe-tunnel', async (_event, addr) => {
  const target = parseHostPort(addr, PROBE_DEFAULT_PORT)
  if (!target) return { success: false, error: '地址无法解析，请按「域名:端口」填写（如 frp-bus.com:37515）' }
  const { host, port, explicitPort } = target
  // 穿透隧道的远程端口是随机分配的，漏写时默认 8765 必然连不上 —— 直接说清楚，别报含糊的失败
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')
  if (!explicitPort && !isIp) {
    return {
      success: false,
      error: '缺少远程端口：穿透面板里的访问地址形如「域名:端口」（如 frp-bus.com:37515），请把端口一起填上',
    }
  }

  const tcp = await probeTcp(host, port)
  if (!tcp.ok) {
    console.warn(`[mp] 探测 ${host}:${port} 失败：${tcp.error}`)
    return { success: true, host, port, reachable: false, scheme: 'wss', error: tcp.error }
  }

  const t = await probeTls(host, port)
  if (t.ok) {
    return {
      success: true, host, port, reachable: true, scheme: 'wss',
      tls: true, selfSigned: !!t.selfSigned, issuer: t.issuer || '', subject: t.subject || '',
      error: '',
    }
  }

  const plain = await probePlainHttp(host, port)
  if (plain.blocked) {
    console.warn(`[mp] 探测 ${host}:${port}：明文 HTTP 被穿透节点拦下（${plain.statusLine}），需改用 wss://`)
    return {
      success: true, host, port, reachable: true, scheme: 'ws',
      tls: false, blocked: true, statusLine: plain.statusLine || '',
      error: '端口不通 TLS，且明文 HTTP 被穿透节点拦下（返回 501）——请到穿透面板为这条隧道开启「自动 HTTPS」，再按 wss:// 使用',
    }
  }
  return {
    success: true, host, port, reachable: true, scheme: 'ws',
    tls: false, blocked: false, statusLine: plain.statusLine || '',
    error: plain.error || '',
  }
})

ipcMain.handle('mp:create-room', async (_event, { capacity, password }) => {
  try {
    // capacity 传 0（或不传）= 房间无上限。房间只聚人，
    // 「一局游戏几个座位」由前端的「桌」管，见 src/config/multiplayer.js。
    const result = await createRoom({ capacity: Number(capacity) || 0, password })
    const lanIps = listLocalIps()
    // lanIp 保留为「最佳猜测」，供旧逻辑兜底；界面主要用 lanIps 让用户挑选
    return { success: true, ...result, lanIps, lanIp: lanIps[0]?.address || '' }
  } catch (err) {
    return { success: false, error: err.message || '联机服务启动失败' }
  }
})

ipcMain.handle('mp:close-room', async (_event, { roomCode }) => {
  try {
    closeRoom(roomCode)
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})