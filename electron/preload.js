import { contextBridge, ipcRenderer } from 'electron'

// 安全暴露 IPC API 给渲染进程
const electronAPI = {
  // 对话框
  showOpenDialog: (options) => ipcRenderer.invoke('dialog:show-open', options),
  showSaveDialog: (options) => ipcRenderer.invoke('dialog:show-save', options),

  // 用系统浏览器打开外链（Windows 优先 Edge）
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),

  // 图片存储
  saveImage: (id, data, ext) => ipcRenderer.invoke('storage:save-image', { id, data, ext }),
  deleteImage: (id, ext) => ipcRenderer.invoke('storage:delete-image', { id, ext }),
  getImage: (id, ext) => ipcRenderer.invoke('storage:get-image', { id, ext }),
  listImages: () => ipcRenderer.invoke('storage:list-images'),
  // 清空全部落盘数据（存档槽文件 + 图片目录）
  clearAllData: () => ipcRenderer.invoke('storage:clear-all'),

  // 文件操作
  writeFile: (path, content) => ipcRenderer.invoke('fs:write-file', { path, content }),
  readFile: (path) => ipcRenderer.invoke('fs:read-file', { path }),

  // 存档槽
  saveSaveSlot: (slotId, payload) => ipcRenderer.invoke('game:save-slot', { slotId, payload }),
  loadSaveSlot: (slotId) => ipcRenderer.invoke('game:load-slot', slotId),
  deleteSaveSlot: (slotId) => ipcRenderer.invoke('game:delete-slot', slotId),

  // 自动保存（写入 <userData>/data，不覆盖旧文件）
  autoSave: (slotId, payload) => ipcRenderer.invoke('game:auto-save', { slotId, payload }),
  getAutoSaveDir: () => ipcRenderer.invoke('game:auto-save-dir'),

  // 退出前保存握手：主进程会在关闭窗口前发这个事件，渲染进程写完再回调
  onPrepareExitSave: (cb) => {
    const listener = () => { try { cb() } catch (_) { /* 忽略 */ } }
    ipcRenderer.on('app:prepare-exit-save', listener)
    return () => ipcRenderer.removeListener('app:prepare-exit-save', listener)
  },
  notifyExitSaveFinished: () => ipcRenderer.send('app:exit-save-finished'),

  // 音乐
  musicPickFolder: () => ipcRenderer.invoke('music:pick-folder'),
  musicScanFolder: (folderPath) => ipcRenderer.invoke('music:scan-folder', { folderPath }),
  musicReadFile: (filePath) => ipcRenderer.invoke('music:read-file', { filePath }),

  // 游戏启动相关
  launchGame: (path) => ipcRenderer.invoke('launch-game', path),
  selectGamePath: () => ipcRenderer.invoke('select-game-path'),

  // AI 对话
  aiChat: (config, messages) => ipcRenderer.invoke('ai:chat', { config, messages }),
  // 本地离线推理（关闭「使用 API Key」后对话 + 每日图片小故事）
  localChat: (messages) => ipcRenderer.invoke('local:chat', { messages }),
  localStatus: () => ipcRenderer.invoke('local:status'),
  recognizedPaths: () => ipcRenderer.invoke('local:recognized-paths'),
  // 本机查找相关萤宝图片 + 人工确认
  chooseFolders: () => ipcRenderer.invoke('local:choose-folders'),
  scanStart: (roots) => ipcRenderer.invoke('local:scan-start', { roots }),
  scanStop: () => ipcRenderer.invoke('local:scan-stop'),
  scanStatus: () => ipcRenderer.invoke('local:scan-status'),
  scanSettings: () => ipcRenderer.invoke('local:scan-settings'),
  scanSetWorkers: (workers) => ipcRenderer.invoke('local:scan-set-workers', { workers }),
  imageThumb: (imagePath) => ipcRenderer.invoke('local:image-thumb', { imagePath }),
  confirmImage: (imagePath, positive) => ipcRenderer.invoke('local:confirm-image', { imagePath, positive }),
  confirmAll: () => ipcRenderer.invoke('local:confirm-all'),
  onScanProgress: (cb) => {
    const listener = (_event, state) => { try { cb(state) } catch (_) {} }
    ipcRenderer.on('local:scan-progress', listener)
    return () => ipcRenderer.removeListener('local:scan-progress', listener)
  },
  pickDailyStoryImage: (dateKey, usedPaths = []) => ipcRenderer.invoke('local:pick-story-image', { dateKey, usedPaths }),
  dailyStory: (imagePath) => ipcRenderer.invoke('local:daily-story', { imagePath }),
  onDailyStoryProgress: (cb) => {
    const listener = (_event, text) => { try { cb(text) } catch (_) {} }
    ipcRenderer.on('local:story-progress', listener)
    return () => ipcRenderer.removeListener('local:story-progress', listener)
  },

  // Java 运行环境（检测 / 手动指定 / 自动下载）
  javaDetect: (opts) => ipcRenderer.invoke('java:detect', opts),
  javaChoosePath: () => ipcRenderer.invoke('java:choose-path'),
  javaSetPath: (javaPath) => ipcRenderer.invoke('java:set-path', javaPath),
  javaReset: () => ipcRenderer.invoke('java:reset'),
  javaDownload: () => ipcRenderer.invoke('java:download'),
  javaDownloadStatus: () => ipcRenderer.invoke('java:download-status'),
  javaCancelDownload: () => ipcRenderer.invoke('java:cancel-download'),
  javaInfo: () => ipcRenderer.invoke('java:info'),
  onJavaDownloadProgress: (cb) => {
    const listener = (_event, state) => { try { cb(state) } catch (_) {} }
    ipcRenderer.on('java:download-progress', listener)
    return () => ipcRenderer.removeListener('java:download-progress', listener)
  },

  // 模型下载 · 电脑配置检测（Java ModelAdvisor 预留接口）
  modelAdvisorAdvise: () => ipcRenderer.invoke('model-advisor:advise'),
  modelAdvisorDownload: (modelId) => ipcRenderer.invoke('model-advisor:download', { modelId }),
  modelAdvisorStatus: () => ipcRenderer.invoke('model-advisor:status'),
  modelAdvisorCancel: () => ipcRenderer.invoke('model-advisor:cancel'),
  modelAdvisorClean: () => ipcRenderer.invoke('model-advisor:clean'),
  modelAdvisorOpenDir: () => ipcRenderer.invoke('model-advisor:open-dir'),

  // 多人联机（房主模式）
  mpCreateRoom: (capacity, password) => ipcRenderer.invoke('mp:create-room', { capacity, password }),
  mpCloseRoom: (roomCode) => ipcRenderer.invoke('mp:close-room', { roomCode }),
  // 连接 wss:// 隧道前登记主机，放行其自签名证书（仅限本次要连的隧道，不全局降级）
  mpTrustWsHost: (host) => ipcRenderer.invoke('mp:trust-ws-host', host),
  // 本机可用于对外联机的 IPv4 列表（含虚拟局域网卡），供房主挑选对外地址
  mpListIps: () => ipcRenderer.invoke('mp:list-ips'),
  // 探测穿透地址可用哪种协议（TLS / 明文），返回 scheme: 'wss' | 'ws'
  mpProbeTunnel: (addr) => ipcRenderer.invoke('mp:probe-tunnel', addr),

  // 错误上报（PCL 风格报错系统）
  reportError: (level, source, message, detail) => ipcRenderer.send('error-report:log', { level, source, message, detail }),
  reportAlive: () => ipcRenderer.send('error-report:alive'),

  // 退出应用（用于撤销条款同意等需强制退出的场景）
  quitApp: () => ipcRenderer.invoke('app:quit'),

  // 检测是否在 Electron 环境
  isElectron: true,
}

contextBridge.exposeInMainWorld('electronAPI', electronAPI)