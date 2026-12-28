// 萤宝日记 · 数据层
// 日记：按日期一篇（date 作为唯一键），来源 ai（流萤生成）或 manual（玩家手写）
// 聊天日志：按天记录与流萤的真实对话，供生成日记使用，仅保留最近 30 天
const DIARY_KEY = 'firefly_diary_entries'
const LOG_KEY = 'firefly_diary_chat_log'
const MAX_LOG_DAYS = 30

const pad2 = (n) => String(n).padStart(2, '0')

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function formatDiaryDate(dateKey) {
  const [y, m, d] = String(dateKey || '').split('-').map(Number)
  if (!y || !m || !d) return { year: '', month: '', day: '', weekday: '' }
  const dt = new Date(y, m - 1, d)
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return {
    year: String(y),
    month: `${m}月`,
    day: pad2(d),
    weekday: weekdays[dt.getDay()] || '',
  }
}

// ===== 日记 =====
export function loadDiaryEntries() {
  try {
    const raw = localStorage.getItem(DIARY_KEY)
    const list = raw ? JSON.parse(raw) : []
    if (!Array.isArray(list)) return []
    return list
      .filter((e) => e && typeof e.date === 'string' && typeof e.content === 'string')
      .map((e) => ({
        date: e.date,
        content: e.content,
        source: e.source === 'ai' ? 'ai' : 'manual',
        createdAt: Number(e.createdAt) || Date.now(),
        updatedAt: Number(e.updatedAt) || Number(e.createdAt) || Date.now(),
      }))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  } catch (e) {
    return []
  }
}

function saveDiaryEntries(list) {
  try {
    localStorage.setItem(DIARY_KEY, JSON.stringify(list))
  } catch (e) { /* 忽略存储异常 */ }
}

// 写入/覆盖某天的日记；source 默认 manual
export function upsertDiaryEntry(dateKey, content, source = 'manual') {
  const text = String(content || '').trim()
  if (!text) return null
  const now = Date.now()
  const list = loadDiaryEntries()
  const idx = list.findIndex((e) => e.date === dateKey)
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      content: text,
      source: source === 'ai' ? 'ai' : list[idx].source,
      updatedAt: now,
    }
  } else {
    list.push({ date: dateKey, content: text, source: source === 'ai' ? 'ai' : 'manual', createdAt: now, updatedAt: now })
  }
  list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  saveDiaryEntries(list)
  return list.find((e) => e.date === dateKey) || null
}

export function removeDiaryEntry(dateKey) {
  const list = loadDiaryEntries().filter((e) => e.date !== dateKey)
  saveDiaryEntries(list)
  return list
}

// ===== 每日聊天日志 =====
function loadLogMap() {
  try {
    const raw = localStorage.getItem(LOG_KEY)
    const map = raw ? JSON.parse(raw) : {}
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {}
  } catch (e) {
    return {}
  }
}

function pruneLogMap(map) {
  const keys = Object.keys(map).sort()
  if (keys.length <= MAX_LOG_DAYS) return map
  const keep = keys.slice(keys.length - MAX_LOG_DAYS)
  const next = {}
  for (const k of keep) next[k] = map[k]
  return next
}

// 记录一条真实对话（user / assistant），按天归档
export function appendDayMessage(role, content, at = Date.now()) {
  const text = String(content || '').trim()
  if (!text) return
  const day = todayKey(new Date(at))
  const map = loadLogMap()
  const list = Array.isArray(map[day]) ? map[day] : []
  list.push({
    role: role === 'user' ? 'user' : 'assistant',
    content: text,
    at,
  })
  map[day] = list
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(pruneLogMap(map)))
  } catch (e) { /* 忽略存储异常 */ }
}

export function getDayLog(dateKey) {
  const map = loadLogMap()
  const list = Array.isArray(map[dateKey]) ? map[dateKey] : []
  return list
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content, at: Number(m.at) || 0 }))
}
