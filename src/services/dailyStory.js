// 每日图片小故事 · 数据层
// 每个日期最多一篇：{ dateKey, story, tags, percent, match, hits, imageId, imageExt, createdAt, updatedAt }
// 图片本体落盘到 userData/images（走 storage:save-image），localStorage 只存元数据与故事正文，避免撑爆配额。
const STORY_KEY = 'firefly_daily_stories'

const isElectron = () => typeof window !== 'undefined' && window.electronAPI?.isElectron === true

export function loadDailyStories() {
  try {
    const raw = localStorage.getItem(STORY_KEY)
    const map = raw ? JSON.parse(raw) : {}
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {}
  } catch (e) {
    return {}
  }
}

export function getDailyStory(dateKey) {
  return loadDailyStories()[dateKey] || null
}

// 其它日期已经占用的图片来源路径（每日故事图片互不复用，排除当前日期自身）
export function getUsedStoryImagePaths(exceptDateKey) {
  const map = loadDailyStories()
  const out = []
  for (const key of Object.keys(map)) {
    if (key === exceptDateKey) continue
    const p = String(map[key]?.sourcePath || '').trim()
    if (p) out.push(p)
  }
  return out
}

// 旧数据兼容：某天已锁定的图片来源若与更早日期重复，则该天需要重挑图片（更早日期保留）
export function hasStoryImageConflict(dateKey) {
  const map = loadDailyStories()
  const norm = (p) => String(p || '').trim().replace(/\\/g, '/').toLowerCase()
  const mine = norm(map[dateKey]?.sourcePath)
  if (!mine) return false
  return Object.keys(map).some((key) => {
    if (key === dateKey || key > dateKey) return false
    return norm(map[key]?.sourcePath) === mine
  })
}

export function saveDailyStory(dateKey, payload) {
  if (!dateKey) return null
  const map = loadDailyStories()
  const now = Date.now()
  const prev = map[dateKey] || {}
  const entry = {
    dateKey,
    story: String(payload?.story || '').trim(),
    tags: Array.isArray(payload?.tags) ? payload.tags : [],
    percent: Number(payload?.percent) || 0,
    match: !!payload?.match,
    hits: Array.isArray(payload?.hits) ? payload.hits : [],
    groups: Array.isArray(payload?.groups) ? payload.groups : (prev.groups || []),
    sourcePath: payload?.sourcePath || prev.sourcePath || '',
    pathRecorded: payload?.pathRecorded != null ? !!payload.pathRecorded : !!prev.pathRecorded,
    imageId: payload?.imageId || prev.imageId || '',
    imageExt: payload?.imageExt || prev.imageExt || '',
    // 浏览器降级：无磁盘存储时把图片内联保存（Electron 下不用）
    imageDataUrl: !isElectron() ? (payload?.imageDataUrl || prev.imageDataUrl || '') : '',
    createdAt: Number(prev.createdAt) || now,
    updatedAt: now,
  }
  map[dateKey] = entry
  try {
    localStorage.setItem(STORY_KEY, JSON.stringify(map))
  } catch (e) { /* 忽略存储异常 */ }
  return entry
}

export function removeDailyStory(dateKey) {
  const map = loadDailyStories()
  const prev = map[dateKey]
  delete map[dateKey]
  try {
    localStorage.setItem(STORY_KEY, JSON.stringify(map))
  } catch (e) { /* 忽略存储异常 */ }
  // Electron 下顺手删掉落盘图片（失败不影响主流程）
  if (isElectron() && prev?.imageId && prev?.imageExt && window.electronAPI?.deleteImage) {
    window.electronAPI.deleteImage(prev.imageId, prev.imageExt).catch(() => {})
  }
  return map
}

// 把玩家选的本地图片存进 images 目录
export async function persistStoryImage(imageId, imageExt, imageDataBase64) {
  if (!isElectron() || !window.electronAPI?.saveImage) return false
  const res = await window.electronAPI.saveImage(imageId, imageDataBase64, imageExt)
  return !!(res && res.success)
}

// 读取落盘图片，拼成可直接放进 <img :src> 的 data URL
const imageUrlCache = new Map()
export async function readStoryImage(imageId, imageExt) {
  if (!imageId || !imageExt) return ''
  const cacheKey = `${imageId}.${imageExt}`
  if (imageUrlCache.has(cacheKey)) return imageUrlCache.get(cacheKey)
  if (!isElectron() || !window.electronAPI?.getImage) return ''
  const res = await window.electronAPI.getImage(imageId, imageExt)
  const url = res?.success && res.data ? `data:image/${imageExt === 'jpg' ? 'jpeg' : imageExt};base64,${res.data}` : ''
  if (url) imageUrlCache.set(cacheKey, url)
  return url
}

export function clearStoryImageCache() {
  imageUrlCache.clear()
}
