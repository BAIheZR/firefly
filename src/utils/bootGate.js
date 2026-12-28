import { reactive } from 'vue'

// 启动加载门（bootGate）
// 首次进入首页时，主页在加载层后面先挂载、先把人物模型（3D PMX / Live2D / 2D 立绘）拉起来；
// 加载层盖在最上面，等人物真正就绪（或超时 / 非首页路由）后再淡出，正式露出主页。
// 这样玩家第一眼看到的就是已经站好的流萤，而不是先闪一下空白 / 加载文字再出人。

// 满进度后停留一小会儿再淡出，让进度条走完这件事被看见
const BOOT_DONE_HOLD_MS = 220
// 模型迟迟不就绪时的兜底时长（毫秒）：超时强制放行，绝不无限卡在加载层
export const BOOT_TIMEOUT_MS = 20000

export const boot = reactive({
  visible: true, // 加载层是否还在 DOM 中（淡出结束置 false）
  done: false, // 是否已就绪 / 已放行
  progress: 0, // 0~100；0 表示暂无具体进度（进度条走不确定态动画）
  text: '正在唤醒流萤…',
})

let hideTimer = null

// 上报模型加载进度（只增不减，避免多路回调来回跳）
export function bootProgress(percent) {
  if (boot.done) return
  const p = Math.round(Number(percent) || 0)
  if (p > boot.progress) boot.progress = Math.min(100, p)
}

// 就绪：进度拉满 → 稍作停留 → 淡出加载层（幂等，可被多处调用）
export function bootReady() {
  if (boot.done) return
  boot.done = true
  boot.progress = 100
  boot.text = '准备就绪'
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    boot.visible = false
    hideTimer = null
  }, BOOT_DONE_HOLD_MS)
}

// 立即关闭（非首页路由、卸载清理用）
export function bootForceClose() {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
  boot.done = true
  boot.visible = false
}
