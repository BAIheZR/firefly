// 本地离线推理（任务 1「无小钱钱也能对话」+ 任务 2「每日图片小故事」）
// 推理组件（lib 脚本 + node_modules 原生依赖）随 extraResources 放在 resources/java-runtime；
// 模型放在 AI 模型根目录（与「模型下载」同一个 ai-models 目录），支持
// 内置目录（<root>/<localDir>）与下载目录（<root>/models/<dest>）两种布局。
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { app } from 'electron'
import { addRecognizedPath } from './recognizedPaths.js'
import { STRICT_WD14_PERCENT } from './recognitionConfig.js'
import { resolveModelsRoot } from './modelAdvisor.js'

// 推理组件根目录：打包后 process.resourcesPath/java-runtime，开发态 项目 resources/java-runtime
const RUNTIME_ROOT = app.isPackaged
  ? path.join(process.resourcesPath, 'java-runtime')
  : path.join(app.getAppPath(), 'resources', 'java-runtime')
const TEST_UI_DIR = RUNTIME_ROOT
const LIB_DIR = path.join(TEST_UI_DIR, 'lib')
const NLC_ENTRY = path.join(TEST_UI_DIR, 'node_modules', 'node-llama-cpp', 'dist', 'index.js')

// 面向玩家的话术（不暴露开发路径 / 模块名）
const MSG_COMPONENT = '当前版本未包含本地推理组件，无法使用本地对话与每日图片故事；请更新或重新安装完整版本'
const MSG_MODELS = '本地模型尚未就绪，请在「设置 → 本地模型」中下载 Qwen2.5-0.5B 与 WD14 模型后再试'

let modelsRootCache = null
function modelsRoot() {
  if (!modelsRootCache) modelsRootCache = resolveModelsRoot()
  return modelsRootCache
}

function componentReady() {
  try {
    for (const n of ['qwen.mjs', 'wd14.mjs', 'recognizer.mjs']) {
      if (!fs.existsSync(path.join(LIB_DIR, n))) return false
    }
    return fs.existsSync(NLC_ENTRY)
  } catch (_) {
    return false
  }
}

// 模型文件：内置目录直接放 <root>/<localDir>，下载器放 <root>/models/<dest>
function findModelFile(localDir, dest, relFile) {
  const root = modelsRoot()
  const cands = [
    path.join(root, localDir, relFile),
    path.join(root, 'models', dest, relFile),
  ]
  return cands.find((p) => fs.existsSync(p)) || ''
}
function qwenModelPath() {
  return findModelFile('Qwen2.5-0.5B-Instruct', 'qwen2.5-0.5b-instruct', 'qwen2.5-0.5b-instruct-q4_k_m.gguf')
}
function wd14ModelPath() {
  return findModelFile('WD14-ViT-v2', 'wd14-vit-v2', 'model.onnx')
}

// 未就绪原因（空串 = 就绪）
function notReadyReason() {
  if (!componentReady()) return MSG_COMPONENT
  if (!qwenModelPath() || !wd14ModelPath()) return MSG_MODELS
  return ''
}

// 底层模块缺失/加载报错常带绝对路径，换成面向玩家的提示
function friendlyError(err, fallback) {
  const raw = String((err && err.message) || err || '')
  if (/Cannot find module|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|Cannot find package|Failed to load|ERR_DLOPEN_FAILED/i.test(raw)) {
    return '本地推理组件不完整或加载失败，请更新或重新安装完整版本'
  }
  return raw || fallback || '本地推理失败'
}

// 模块级懒加载缓存：模型首次加载较慢（Qwen ~468MB），之后复用同一会话
const modCache = {}
async function loadLib(name) {
  if (modCache[name]) return modCache[name]
  const file = path.join(LIB_DIR, name)
  if (!fs.existsSync(file)) throw new Error(MSG_COMPONENT)
  try {
    modCache[name] = await import(pathToFileURL(file).href)
  } catch (e) {
    console.warn('[local-inference] 推理组件加载失败：' + name, e?.message || e)
    throw new Error('本地推理组件加载失败，请更新或重新安装完整版本')
  }
  return modCache[name]
}

// 共用同一份人设：渲染层 chatWithAI 已把 src/services/ai.js 的 AI_PERSONA（+记忆）
// 放进 messages[0].system，本地对话直接拿它当 systemPrompt，与在线模式同源。
function getSystemPrompt(messages) {
  return String((messages || []).find((m) => m.role === 'system')?.content || '').trim()
}

// 把 OpenAI 格式 messages 拆成「当前这句 + 最近对话」，供本地会话拼接
function toChatPayload(messages) {
  const list = (messages || []).filter((m) => m && m.role !== 'system')
  const last = list[list.length - 1]
  const message = String(last?.content || '').trim()
  const history = list.slice(0, -1).map((m) => ({
    role: m.role === 'user' ? 'user' : 'bot',
    content: String(m.content || '').replace(/\[emotion:[^\]]*\]/g, '').trim(),
  }))
  return { message, history }
}

// 本地聊天模型单例：复用现成的 Qwen GGUF，用 node-llama-cpp 绝对路径加载，
// 这样可以把 AI_PERSONA 作为 systemPrompt 传给 LlamaChatSession（qwen.chatReply 硬编码了 CHAT_SYSTEM）
let chatModel = null
let chatModelLoading = null
async function ensureChatModel() {
  if (chatModel) return chatModel
  if (chatModelLoading) return chatModelLoading
  chatModelLoading = (async () => {
    const modelPath = qwenModelPath()
    if (!modelPath) throw new Error(MSG_MODELS)
    if (!fs.existsSync(NLC_ENTRY)) throw new Error(MSG_COMPONENT)
    const { getLlama } = await import(pathToFileURL(NLC_ENTRY).href)
    const llama = await getLlama()
    chatModel = await llama.loadModel({ modelPath: path.normalize(modelPath) })
    return chatModel
  })()
  try {
    return await chatModelLoading
  } catch (e) {
    chatModelLoading = null
    throw e
  }
}

// 用共用 AI_PERSONA 作为 systemPrompt 的本地对话
async function localChatReply(systemPrompt, message, history) {
  const m = await ensureChatModel()
  const { LlamaChatSession } = await import(pathToFileURL(NLC_ENTRY).href)
  const lines = []
  for (const h of (history || []).slice(-8)) {
    const text = String(h.content || '').replace(/\s+/g, ' ').trim()
    if (text) lines.push((h.role === 'user' ? '开拓者' : '流萤') + '：' + text)
  }
  const prompt = (lines.length ? `【之前的对话】\n${lines.join('\n')}\n\n` : '')
    + `开拓者：${message}\n\n请以流萤的身份自然回复，只输出流萤说的话：`
  const ctx = await m.createContext()
  try {
    const session = new LlamaChatSession({
      contextSequence: ctx.getSequence(),
      systemPrompt: systemPrompt || '你是流萤，温柔安静的女孩，用中文简短自然地说话。',
    })
    return (await session.prompt(prompt, {
      temperature: 0.8,
      topP: 0.9,
      repeatPenalty: { penalty: 1.15, presencePenalty: 0, frequencyPenalty: 0 },
      maxTokens: 160,
    })).trim()
  } finally {
    try { await ctx.dispose() } catch (_) {}
  }
}

// 本地 0.5B 不会自己输出 [emotion:xxx] 标签，按关键词补一个，保证 3D 表情联动仍生效
function guessEmotion(text) {
  const s = String(text || '')
  if (/(对不起|抱歉|难过|伤心|别哭|累了|辛苦)/.test(s)) return '伤心'
  if (/(害羞|脸红|笨蛋|讨厌|别这样|不许)/.test(s)) return '害羞'
  if (/(生气|气鼓鼓|哼|才不)/.test(s)) return '生气'
  if (/(唔|嗯…|唔…|怎么了|担心|小心|休息)/.test(s)) return '困扰'
  if (/(想|记得|认真|一定|约定|遵守)/.test(s)) return '认真'
  if (/(呀|啦|呢|开心|好呀|喜欢|谢谢|一起|笑|真好)/.test(s)) return '开心'
  return '认真'
}

// 游戏自己的小故事生成：复用 Qwen 模型与 qwen.mjs 的清洗/去重/截断工具，
// 但用游戏自己的提示词（「我」和流萤认识很久、像女朋友与妻子一样亲近），不修改共享的推理组件文件。
function buildGameStoryPrompt(info) {
  const tags = (info.tags || []).map((t) => (typeof t === 'string' ? t : t.nameZh || t.name)).filter(Boolean)
  const tagText = tags.length ? tags.slice(0, 24).join('、') : '（未识别出明显标签）'
  const matches = (info.hits || []).filter(Boolean).join('、') || '未明确'
  const percent = info.percent != null ? `（对应率 ${info.percent}%）` : ''
  const focus = Array.isArray(info.focus) ? info.focus : []
  const focusNames = focus.map((x) => (typeof x === 'string' ? x : x.nameZh || x.name)).filter(Boolean)
  const specific = focusNames.filter((n) => !/^(食物|拿着|正在吃|正在喝|拿着食物|拿着东西|东西)$/.test(n))
  const focusText = (specific.length ? specific : focusNames).slice(0, 4).join('、')

  return `请以「我」的第一人称，写一篇今天的小日记，记录我和流萤（她，我们认识很久、感情很深，她是我的女朋友，也像妻子一样与我朝夕相伴）的一天，400 到 550 字。

【今天的画面】
画面里的物品和动作：${focusText || '未明确'}（一定要写进故事：她手里拿着什么、正在吃什么）
画面标签：${tagText}
流萤特征：${matches}${percent}

写法要求：
1. 开头就写今天流萤在做什么：她手里正拿着上面说的东西在吃，写清楚这件东西是哪来的（我在外面买的，或我送给她吃的）、她吃着是什么味道、她开心的样子。
2. 也顺带写我今天过得怎么样、我的心情，以及我和流萤认识很久、像女朋友和妻子一样亲密相处的日常。
3. 用第一人称「我」写，叫她「她」或「流萤」，我们认识很久、像女朋友和妻子一样亲密，语气温柔、生活化，像真的日记。
4. 结尾自然地问一句「你想不想也吃一口？」之类的话。
5. 不要写具体地名（海岛、景区、国家等），要写就说「在外面」「路上」「店里」；不要出现「虚拟主播」「角色」「模型」「图片」「标签」这类词。
6. 句子和段落不要重复，每句话都写新的内容，不要出现残缺的碎句。
7. 第一行只写一句简短的日期（如「7月18日 晴」），空一行后写正文；不要写编号，不要解释画面信息，不要任何方括号标记。

现在开始写：`
}

function stripLeadingDateLine(text) {
  const lines = String(text || '').split(/\r?\n/)
  if (!lines.length) return text
  const first = (lines[0] || '').trim()
  const isDateLike = /^\d{1,2}\s*[月\/.-]\s*\d{1,2}/.test(first)
    || (/^[^\s，。！？,.]{2,10}$/.test(first) && !/[。！？]/.test(first))
  if (isDateLike) return lines.slice(1).join('\n').trim()
  return text
}

const GAME_STORY_BAD_WORDS = /(画面标签|画面里的物品和动作|流萤特征|识别说明|写法要求|画面内容标签|【[^】]*】)/
const GAME_STORY_LEAK_RE = /(用第一人称|第一人称「我」|一定要写进故事|第一行只写|现在开始写|400 到 550 字)/

async function generateGameStory(info, onProgress) {
  const qwen = await loadLib('qwen.mjs')
  const m = await ensureChatModel()
  const { LlamaChatSession } = await import(pathToFileURL(NLC_ENTRY).href)
  const prompt = buildGameStoryPrompt(info)
  const genOpts = { temperature: 0.9, topP: 0.9, repetitionPenalty: 1.2 }
  const TARGET = 440
  const MAX_ATTEMPTS = 6

  let accumulated = ''
  let attempts = 0
  while (qwen.countAllChars(accumulated) < TARGET && attempts < MAX_ATTEMPTS) {
    attempts++
    const ctx = await m.createContext()
    try {
      const session = new LlamaChatSession({ contextSequence: ctx.getSequence() })
      const raw = await session.prompt(prompt, { ...genOpts, maxTokens: 640 })
      let piece = qwen.dedupeStory(qwen.cleanStory(raw))
      if (accumulated) piece = stripLeadingDateLine(piece)
      accumulated = qwen.dedupeStory(qwen.cleanStory(accumulated ? accumulated + '\n\n' + piece : piece))
      if (onProgress) onProgress(qwen.countChineseChars(accumulated))
    } finally {
      try { if (ctx && ctx.dispose) await ctx.dispose() } catch (_) {}
    }
  }

  let story = qwen.fitStoryLength(accumulated, qwen.MAX_STORY_CHARS)
  story = qwen.dedupeStory(qwen.cleanStory(story)).trim()
  if (qwen.countAllChars(story) < 400 || GAME_STORY_BAD_WORDS.test(story) || GAME_STORY_LEAK_RE.test(story)) {
    throw new Error(`本次生成质量不达标（${qwen.countAllChars(story)} 字或含提示词残留），已自动尝试 ${attempts} 次`)
  }
  return { story, chars: qwen.countAllChars(story), chineseChars: qwen.countChineseChars(story), rounds: attempts }
}

export function registerLocalInferenceIpc(ipcMain) {
  // 本地模型就绪状态（供界面提示）：组件缺失 / 模型未下载分别给可读原因
  ipcMain.handle('local:status', async () => {
    const reason = notReadyReason()
    return {
      success: true,
      ready: !reason,
      modelsDir: modelsRoot(),
      reason,
    }
  })

  // 任务 1：本地对话（关闭「使用 API Key」后走这里，真正不花钱就能聊）
  ipcMain.handle('local:chat', async (_event, { messages } = {}) => {
    try {
      const why = notReadyReason()
      if (why) return { success: false, error: why }
      const { message, history } = toChatPayload(messages)
      if (!message) return { success: false, error: '没有可回复的消息' }
      const systemPrompt = getSystemPrompt(messages)
      const reply = (await localChatReply(systemPrompt, message, history))
        .replace(/\[emotion:[^\]]*\]/g, '').trim()
      if (!reply) return { success: false, error: '本地模型未返回内容' }
      return { success: true, content: `[emotion:${guessEmotion(reply)}] ${reply}` }
    } catch (err) {
      return { success: false, error: friendlyError(err, '本地模型推理失败') }
    }
  })

  // 任务 2：识别玩家自选图片 + 生成当天小故事
  // imagePath 为玩家电脑上选中图片的绝对路径；返回识别档案与故事正文
  ipcMain.handle('local:daily-story', async (event, { imagePath } = {}) => {
    try {
      const why = notReadyReason()
      if (why) return { success: false, error: why }
      const resolved = String(imagePath || '').trim()
      if (!resolved || !fs.existsSync(resolved)) {
        return { success: false, error: '图片文件不存在，请重新选择' }
      }
      const stat = fs.statSync(resolved)
      if (!stat.isFile() || stat.size > 20 * 1024 * 1024) {
        return { success: false, error: '请选择 20MB 以内的图片文件' }
      }

      const sendProgress = (text) => {
        try { event.sender.send('local:story-progress', text) } catch (_) {}
      }
      sendProgress('正在识别图片…')
      const wd = await loadLib('wd14.mjs')
      const rec = await loadLib('recognizer.mjs')
      let tagged = await wd.tagImageFull(resolved)
      let profile = rec.scoreTagProfile(tagged.scores)
      // 暖光/夜景导致发色误判时，做一次白平衡重跑并取更优结果
      if (rec.shouldRetryWhiteBalance(profile)) {
        const wb = await wd.tagImageFull(resolved, 0.35, 20, { whiteBalance: true })
        const p2 = rec.scoreTagProfile(wb.scores)
        profile = rec.mergeProfiles(profile, p2)
        if (p2.percent >= profile.percent) tagged = wb
      }
      const keywordHit = rec.matchKeyword(resolved).length > 0
      const match = (profile.match && profile.percent >= STRICT_WD14_PERCENT) || keywordHit
      // 正确识别为萤宝的图片，把它的原始路径记进纯路径文件（一行一条，去重）
      const pathRecorded = match ? addRecognizedPath(resolved) : false
      const tags = (tagged.general || []).map((t) => t.name).slice(0, 24)
      const info = {
        tags,
        hits: profile.hits,
        percent: profile.percent,
        match,
        focus: (tagged.general || []).slice(0, 6).map((t) => t.name),
      }

      sendProgress('正在写今天的小故事…')
      const qwen = await loadLib('qwen.mjs')
      let story = ''
      try {
        const res = await generateGameStory(info, (chars) => sendProgress(`正在写今天的小故事… ${chars} 字`))
        story = res?.story || ''
      } catch (genErr) {
        // 0.5B 质量门禁较严，一次没达标时用更宽松的聊天接口兜底写一篇
        sendProgress('正在重新构思小故事…')
        const fallbackPrompt = `以「我」的第一人称，写一段 150 到 260 字的小日记，记录今天和流萤（银白长发、温柔安静、认识很久、像女朋友和妻子一样亲密）在一起的点滴。画面里有：${tags.slice(0, 10).join('、') || '温柔的午后'}。只输出日记正文，不要标题、不要列表、不要提到图片或标签。`
        story = (await qwen.chatReply({
          message: fallbackPrompt,
          history: [],
        })).replace(/\[emotion:[^\]]*\]/g, '').trim()
      }
      if (!story) return { success: false, error: '故事生成失败，请重试' }
      const imageExt = (path.extname(resolved) || '.png').replace(/^\./, '').toLowerCase()
      const imageData = fs.readFileSync(resolved).toString('base64')
      return {
        success: true,
        story,
        tags,
        percent: profile.percent,
        match,
        hits: profile.hits,
        keywordHit,
        pathRecorded,
        groups: (profile.groups || []).map((g) => ({ label: g.label, score: g.score, matched: g.matched })),
        imageExt,
        imageData,
        sourcePath: resolved,
      }
    } catch (err) {
      return { success: false, error: friendlyError(err, '图片识别 / 故事生成失败') }
    }
  })
}
