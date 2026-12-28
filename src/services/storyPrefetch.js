// 后台预写今日小故事：在玩家还没点进日记之前，就按日期从「已确认图片路径」里挑一张，
// 提前识别、写好当天的小故事并落盘，直到写好为止。默认开启，可在设置页「本地模型」关闭。
import { getDailyStory, saveDailyStory, persistStoryImage, clearStoryImageCache, getUsedStoryImagePaths, hasStoryImageConflict } from './dailyStory'

const PREFETCH_KEY = 'firefly_story_prefetch'
const RETRY_MS = 15000 // 未写好时的重试间隔（模型加载/推理较慢，避免频繁空转）
const START_DELAY_MS = 3000 // 启动后稍等，避开启动门与开场剧情的资源高峰

let timer = null
let running = false
let active = false // 本次预写任务是否仍在等待「写好」

const api = () => (typeof window !== 'undefined' ? window.electronAPI : null)
const dateToKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const todayKey = () => dateToKey(new Date())

export function isStoryPrefetchEnabled() {
  try {
    const v = localStorage.getItem(PREFETCH_KEY)
    return v == null ? true : v !== '0'
  } catch (_) {
    return true
  }
}

export function setStoryPrefetchEnabled(enabled) {
  try { localStorage.setItem(PREFETCH_KEY, enabled ? '1' : '0') } catch (_) {}
  if (enabled) startStoryPrefetch()
  else stopStoryPrefetch()
}

// 当天故事是否已写好（story 非空）
function isTodayStoryWritten() {
  return !!getDailyStory(todayKey())?.story
}

// 尝试把当天的小故事写好一次。
// 返回 'done'（已写好）、'empty'（没有可用图片，今日无事发生，当天不再重试）、'retry'（稍后重试）
async function writeTodayStoryOnce() {
  const electron = api()
  if (!electron?.pickDailyStoryImage || !electron?.dailyStory) return 'retry'
  const dateKey = todayKey()
  let entry = getDailyStory(dateKey)
  if (entry?.story) return 'done' // 已经写好，无需重复生成

  let imageId
  let imageExt
  let sourcePath
  // 当天已经锁定了图片且未与更早日期重复：沿用已落盘图片，不再重挑
  const canReuse = !!(entry?.sourcePath && entry?.imageId && entry?.imageExt && !hasStoryImageConflict(dateKey))
  if (canReuse) {
    imageId = entry.imageId
    imageExt = entry.imageExt
    sourcePath = entry.sourcePath
  } else {
    // 从已确认路径里挑一张没被其它日期用过的图（同一天多次挑结果一致），锁定进当天记录
    const usedPaths = getUsedStoryImagePaths(dateKey)
    const picked = await electron.pickDailyStoryImage(dateKey, usedPaths)
    if (!picked?.success) return 'retry'
    if (picked.empty) return 'empty' // 图片已被其它日期用完或还没有图片：今日无事发生，停止预写
    imageId = `daily_story_${dateKey}`
    imageExt = picked.imageExt
    sourcePath = picked.path
    const ok = await persistStoryImage(imageId, imageExt, picked.imageData)
    if (!ok) return 'retry'
    entry = saveDailyStory(dateKey, {
      story: '',
      sourcePath,
      imageId,
      imageExt,
      match: true,
      pathRecorded: true,
    })
    clearStoryImageCache()
  }

  // 生成故事并保存，之后玩家点进日记按「展开」即可直接看到
  const res = await electron.dailyStory(sourcePath)
  if (!res?.success || !res.story) return 'retry'
  saveDailyStory(dateKey, {
    ...res,
    imageId,
    imageExt,
    sourcePath,
  })
  return 'done'
}

const tick = async () => {
  timer = null
  if (!active || !running || !isStoryPrefetchEnabled()) return
  let result = 'retry'
  try {
    result = await writeTodayStoryOnce()
  } catch (_) {
    result = 'retry'
  }
  if (!active || !running || !isStoryPrefetchEnabled()) return
  if (result === 'done' || result === 'empty') {
    active = false
    running = false
    return
  }
  // 还没写好：稍后重试，直到写好或玩家关闭开关 / 退出程序
  timer = setTimeout(tick, RETRY_MS)
}

export function startStoryPrefetch() {
  if (!isStoryPrefetchEnabled()) return
  if (running) return
  const electron = api()
  if (!electron?.pickDailyStoryImage || !electron?.dailyStory) return // 仅桌面版支持本地预写
  running = true
  if (isTodayStoryWritten()) { active = false; running = false; return }
  active = true
  timer = setTimeout(tick, START_DELAY_MS)
}

export function stopStoryPrefetch() {
  running = false
  active = false
  if (timer) { clearTimeout(timer); timer = null }
}
