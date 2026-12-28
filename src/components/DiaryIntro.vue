<template>
  <div
    class="diary-intro"
    :class="{ 'is-reveal': revealing }"
    role="dialog"
    aria-modal="true"
    aria-label="开场剧情：萤养日记"
  >
    <!-- 夜空星海 + 萤火粒子（纯 CSS 程序化，无新素材） -->
    <div class="intro-sky" aria-hidden="true">
      <span v-for="i in stars" :key="'s' + i" class="intro-star" :style="starStyle(i)"></span>
      <span v-for="i in fireflies" :key="'f' + i" class="intro-firefly" :style="fireflyStyle(i)"></span>
    </div>

    <!-- 顶部：5 个节拍指示 + 跳过 -->
    <header class="intro-top">
      <div class="intro-beats">
        <span
          v-for="(b, bi) in beats"
          :key="b.key"
          class="intro-beat"
          :class="{ 'is-active': bi === beatIdx, 'is-done': bi < beatIdx }"
        >
          <i></i><em>{{ b.label }}</em>
        </span>
      </div>
      <button type="button" class="intro-skip" @click.stop="skip">
        跳过 <i class="fa-solid fa-forward-step"></i>
      </button>
    </header>

    <!-- 舞台：照片 / 日记 + 打字机对话框 -->
    <main class="intro-stage" @click="advance">
      <div class="intro-photo-wrap">
        <Transition name="photo" mode="out-in">
          <!-- 有图：单张表情 / 第一句话的三连轮播 -->
          <figure v-if="photoSrc" :key="photoSrc" class="intro-photo">
            <img :src="photoSrc" :alt="photoAlt" draggable="false" />
          </figure>
          <!-- 无图：日记本占位（收尾几句） -->
          <figure v-else key="diary" class="intro-diary">
            <div class="intro-diary-book"><i class="fa-solid fa-book-open"></i></div>
          </figure>
        </Transition>
        <!-- 三连轮播页码 -->
        <span v-if="isTriptych && photoSrc" class="intro-photo-count">{{ triIdx + 1 }} / {{ line.images.length }}</span>
        <!-- 表情节点标签（10 个节点各异，各只出现一次） -->
        <span v-if="line.emotion" class="intro-emotion-tag">{{ line.emotion }}</span>
      </div>

      <section class="intro-dialog">
        <div class="intro-dialog-head">
          <span class="intro-who" :class="{ 'is-narrator': isNarrator }">{{ who }}</span>
          <span v-if="line.node" class="intro-node">表情 {{ line.node }} / 10</span>
        </div>

        <p class="intro-text">{{ typedText }}<span v-if="!lineDone" class="intro-caret"></span></p>

        <!-- 玩家三选一 -->
        <div v-if="showChoices" class="intro-choices">
          <button
            v-for="(c, ci) in line.choice"
            :key="ci"
            type="button"
            class="intro-choice"
            @click.stop="pickChoice(c)"
          >
            <span class="intro-choice-idx">{{ ci + 1 }}</span>
            <span class="intro-choice-label">{{ c.label }}</span>
            <i class="fa-solid fa-chevron-right"></i>
          </button>
        </div>

        <div class="intro-dialog-foot">
          <template v-if="!showChoices">
            <button v-if="isLast && lineDone" type="button" class="intro-enter" @click.stop="finish(false)">
              进入主页 <i class="fa-solid fa-arrow-right"></i>
            </button>
            <span v-else-if="lineDone" class="intro-next-hint">点击继续 <i class="fa-solid fa-angle-down"></i></span>
            <span v-else class="intro-next-hint is-typing">……</span>
          </template>
          <span v-else class="intro-next-hint is-typing">选一个吧，萤宝在听</span>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup>
defineOptions({ name: 'DiaryIntro' })
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { DIARY_INTRO_BEATS, DIARY_INTRO_TIMING } from '@/config/diaryIntro'
import { changeAffection } from '@/config/inventory'

const props = defineProps({
  // 首次观看才发放选项好感奖励；设置页重看只播剧情，不再加好感（避免反复刷）
  reward: { type: Boolean, default: false },
})
const emit = defineEmits(['finish'])

const TIMING = DIARY_INTRO_TIMING
const beats = DIARY_INTRO_BEATS.map((b) => ({ key: b.key, label: b.label }))

// 拍平成线性台词表（每句记录所属节拍下标）
const lines = []
DIARY_INTRO_BEATS.forEach((beat, bi) => {
  beat.lines.forEach((l) => lines.push({ ...l, beatIdx: bi }))
})

const idx = ref(0)
const typed = ref(0) // 当前句已显示字数（打字机）
const triIdx = ref(0) // 三连轮播当前下标
const reply = ref(null) // 选项回应句（临时插在选项句之后）
const lastPhoto = ref('') // 最近一张显式图片（选项句 / 回应句沿用）
const revealing = ref(false)

// 当前句：选项回应优先，否则取 lines[idx]
const line = computed(() => reply.value || lines[idx.value] || {})
const lineKey = computed(() => (reply.value ? `reply-${idx.value}` : `line-${idx.value}`))
const beatIdx = computed(() => line.value.beatIdx || 0)
const who = computed(() => line.value.who || '流萤')
const isNarrator = computed(() => who.value === '旁白')
const fullText = computed(() => line.value.text || '')
const typedText = computed(() => fullText.value.slice(0, typed.value))
const lineDone = computed(() => typed.value >= fullText.value.length)
const showChoices = computed(() => !!line.value.choice && lineDone.value && !reply.value)
const isLast = computed(() => !reply.value && idx.value >= lines.length - 1)
const isTriptych = computed(() => Array.isArray(line.value.images) && line.value.images.length > 1)

// 当前该显示的图：三连轮播 → 单张 → 沿用上一张 → 日记占位
const photoSrc = computed(() => {
  const l = line.value
  if (l.diary) return ''
  if (Array.isArray(l.images) && l.images.length) return l.images[triIdx.value % l.images.length]
  if (l.image) return l.image
  return lastPhoto.value
})
const photoAlt = computed(() => (line.value.emotion ? `流萤 · ${line.value.emotion}` : who.value))

let typeTimer = 0
let holdTimer = 0
let triTimer = 0
let revealTimer = 0
let finished = false

function stopType() {
  if (typeTimer) { clearInterval(typeTimer); typeTimer = 0 }
}
function stopHold() {
  if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0 }
}
function stopTri() {
  if (triTimer) { clearInterval(triTimer); triTimer = 0 }
}

// 自动推进等待时长：三连句给足三张图的时间；回应句 / 终句各自微调
function holdMsOf(l) {
  if (typeof l.hold === 'number') return l.hold
  if (Array.isArray(l.images) && l.images.length > 1) return TIMING.triptychHold
  if (l.reply) return TIMING.replyHold
  if (!reply.value && idx.value >= lines.length - 1) return TIMING.finalHold
  return TIMING.hold
}

function startTyping() {
  stopType()
  typed.value = 0
  const full = fullText.value
  if (!full) return
  typeTimer = setInterval(() => {
    if (typed.value >= full.length) { stopType(); return }
    typed.value += 1
    if (typed.value >= full.length) stopType()
  }, TIMING.type)
}

function scheduleAuto() {
  stopHold()
  if (!lineDone.value) return
  if (line.value.choice) return // 等玩家三选一
  if (finished || revealing.value) return
  holdTimer = setTimeout(() => {
    holdTimer = 0
    advance()
  }, holdMsOf(line.value))
}

// 切入新的一句：重置打字机 / 轮播，记住显式图片
function startLine() {
  stopType()
  stopHold()
  stopTri()
  triIdx.value = 0
  const l = line.value
  if (Array.isArray(l.images) && l.images.length) lastPhoto.value = l.images[0]
  else if (l.image) lastPhoto.value = l.image
  if (Array.isArray(l.images) && l.images.length > 1) {
    const imgs = l.images
    triTimer = setInterval(() => {
      triIdx.value = (triIdx.value + 1) % imgs.length
    }, TIMING.triptychStep)
  }
  startTyping()
  if (!fullText.value) scheduleAuto()
}

// 点击舞台：打字中 → 先补全；写完 → 进入下一句 / 收尾
function advance() {
  if (finished || revealing.value) return
  if (showChoices.value) return // 等选选项
  const l = line.value
  if (!lineDone.value) {
    stopType()
    typed.value = (l.text || '').length // lineDone 监听会接上自动推进
    return
  }
  stopHold()
  if (reply.value) {
    reply.value = null
    if (idx.value >= lines.length - 1) { finish(false); return }
    idx.value += 1
    return
  }
  if (idx.value >= lines.length - 1) { finish(false); return }
  idx.value += 1
}

// 玩家三选一：发放少量好感（仅首次观看）+ 播放对应回应句
function pickChoice(c) {
  if (finished || revealing.value || !showChoices.value) return
  if (props.reward && c.affection > 0) {
    try { changeAffection(c.affection) } catch (e) { /* 忽略非浏览器环境 */ }
  }
  reply.value = { who: '流萤', reply: true, beatIdx: line.value.beatIdx, text: c.reply }
}

function finish(skipped = false) {
  if (finished) return
  finished = true
  stopType()
  stopHold()
  stopTri()
  revealing.value = true
  revealTimer = setTimeout(() => {
    revealTimer = 0
    emit('finish', { skipped: !!skipped })
  }, TIMING.revealHold)
}

function skip() {
  if (finished) return
  finish(true)
}

function onKeydown(e) {
  if (finished) return
  if (e.key === 'Escape') { skip(); return }
  if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
    e.preventDefault()
    advance()
  }
}

// 星点 / 萤火的确定性伪随机布局（每次渲染一致，不依赖 Math.random）
const stars = Array.from({ length: 34 }, (_, i) => i + 1)
const fireflies = Array.from({ length: 16 }, (_, i) => i + 1)
const pseudo = (n, seed) => {
  const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453
  return x - Math.floor(x)
}
function starStyle(i) {
  const size = 1.6 + pseudo(i, 6) * 2.2
  return {
    left: (pseudo(i, 1) * 100).toFixed(2) + '%',
    top: (pseudo(i, 2) * 70).toFixed(2) + '%',
    width: size.toFixed(1) + 'px',
    height: size.toFixed(1) + 'px',
    opacity: (0.25 + pseudo(i, 3) * 0.55).toFixed(2),
    animationDelay: (pseudo(i, 4) * 4).toFixed(2) + 's',
    animationDuration: (2.6 + pseudo(i, 5) * 3.2).toFixed(2) + 's',
  }
}
function fireflyStyle(i) {
  return {
    left: (4 + pseudo(i, 11) * 92).toFixed(2) + '%',
    top: (16 + pseudo(i, 12) * 68).toFixed(2) + '%',
    '--size': (4 + pseudo(i, 17) * 6).toFixed(1) + 'px',
    '--dx': ((pseudo(i, 13) - 0.5) * 190).toFixed(0) + 'px',
    '--dy': (-36 - pseudo(i, 14) * 150).toFixed(0) + 'px',
    animationDelay: (pseudo(i, 15) * 6.5).toFixed(2) + 's',
    animationDuration: (7.5 + pseudo(i, 16) * 7).toFixed(2) + 's',
  }
}

watch(lineKey, () => startLine())
watch(lineDone, (done) => { if (done) scheduleAuto() })

onMounted(() => {
  // 预加载全部剧情图，避免切图时闪白
  const urls = new Set()
  lines.forEach((l) => {
    if (l.image) urls.add(l.image)
    if (Array.isArray(l.images)) l.images.forEach((u) => urls.add(u))
  })
  urls.forEach((u) => { const im = new Image(); im.src = u })
  startLine()
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  stopType()
  stopHold()
  stopTri()
  if (revealTimer) { clearTimeout(revealTimer); revealTimer = 0 }
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
/* ---------- 开场剧情（暖墨夜空 + 萤火金，衔接纸感主题） ---------- */
.diary-intro {
  position: fixed;
  inset: 0;
  z-index: 30000; /* 压过启动加载层（20000）与所有弹层 */
  overflow: hidden;
  display: flex;
  flex-direction: column;
  color: #f6ead2;
  background:
    radial-gradient(ellipse at 50% 16%, rgba(239, 195, 122, 0.20), transparent 56%),
    radial-gradient(ellipse at 50% 104%, rgba(70, 50, 26, 0.85), transparent 72%),
    linear-gradient(180deg, #0f0d0a 0%, #1b1610 48%, #120e0a 100%);
  animation: intro-in 0.65s ease both;
  user-select: none;
}
.diary-intro.is-reveal {
  animation: intro-out 0.62s ease forwards;
  pointer-events: none;
}
@keyframes intro-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes intro-out {
  0% { opacity: 1; filter: brightness(1); }
  55% { opacity: 1; filter: brightness(1.35); }
  100% { opacity: 0; filter: brightness(1.6); }
}

/* 天空层 */
.intro-sky {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}
.intro-sky::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(60% 42% at 50% 0%, rgba(244, 211, 138, 0.12), transparent 70%),
    radial-gradient(42% 36% at 12% 88%, rgba(120, 88, 44, 0.16), transparent 72%),
    radial-gradient(46% 40% at 88% 82%, rgba(120, 88, 44, 0.14), transparent 72%);
}
.intro-star {
  position: absolute;
  border-radius: 50%;
  background: #fff3d0;
  box-shadow: 0 0 6px rgba(255, 236, 190, 0.85);
  animation: star-twinkle 3.6s ease-in-out infinite;
}
@keyframes star-twinkle {
  0%, 100% { transform: scale(0.8); opacity: 0.35; }
  50% { transform: scale(1.15); opacity: 1; }
}
.intro-firefly {
  position: absolute;
  width: var(--size, 6px);
  height: var(--size, 6px);
  border-radius: 50%;
  background: radial-gradient(circle, #fff6d8 0%, #f3c76d 45%, rgba(239, 195, 122, 0) 72%);
  box-shadow: 0 0 14px 4px rgba(243, 199, 109, 0.55);
  opacity: 0;
  animation: firefly-drift 9s ease-in-out infinite;
}
@keyframes firefly-drift {
  0% { opacity: 0; transform: translate(0, 0) scale(0.6); }
  18% { opacity: 0.9; }
  50% { opacity: 0.55; transform: translate(var(--dx), var(--dy)) scale(1.12); }
  80% { opacity: 0.75; }
  100% { opacity: 0; transform: translate(calc(var(--dx) * 0.4), calc(var(--dy) * 1.28)) scale(0.7); }
}

/* 顶栏 */
.intro-top {
  position: relative;
  z-index: 2;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: max(14px, env(safe-area-inset-top)) clamp(14px, 3vw, 30px) 6px;
}
.intro-beats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  min-width: 0;
}
.intro-beat {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  letter-spacing: 0.5px;
  color: rgba(246, 234, 210, 0.36);
  transition: color 0.35s ease;
  white-space: nowrap;
}
.intro-beat i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.55;
  transition: all 0.35s ease;
}
.intro-beat em { font-style: normal; }
.intro-beat.is-done { color: rgba(239, 195, 122, 0.55); }
.intro-beat.is-active { color: #f3d391; }
.intro-beat.is-active i {
  background: #f3c76d;
  opacity: 1;
  box-shadow: 0 0 10px 2px rgba(243, 199, 109, 0.7);
}
.intro-skip {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid rgba(239, 195, 122, 0.42);
  background: rgba(25, 20, 14, 0.55);
  color: #eed9ad;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
  backdrop-filter: blur(4px);
}
.intro-skip:hover {
  background: rgba(239, 195, 122, 0.18);
  border-color: rgba(239, 195, 122, 0.8);
}
.intro-skip:active { transform: scale(0.96); }

/* 舞台 */
.intro-stage {
  position: relative;
  z-index: 2;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(14px, 2.6vh, 26px);
  padding: 6px clamp(16px, 4vw, 40px) max(18px, env(safe-area-inset-bottom));
  cursor: pointer;
}
@media (min-width: 940px) and (min-height: 560px) {
  .intro-stage {
    flex-direction: row;
    gap: clamp(26px, 4vw, 54px);
  }
}

/* 照片区（拍立得纸片） */
.intro-photo-wrap {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
}
.intro-photo {
  position: relative;
  margin: 0;
  padding: 9px 9px 22px;
  background: linear-gradient(180deg, #fffaf0, #f3e7cf);
  border-radius: 8px;
  box-shadow:
    0 22px 46px rgba(0, 0, 0, 0.55),
    0 0 0 1px rgba(239, 195, 122, 0.45),
    0 0 34px rgba(239, 195, 122, 0.18);
  transform: rotate(-1.6deg);
}
.intro-photo::after {
  /* 纸胶带 */
  content: '';
  position: absolute;
  top: -10px;
  left: 50%;
  width: 74px;
  height: 20px;
  transform: translateX(-50%) rotate(2deg);
  background: rgba(239, 195, 122, 0.42);
  border-left: 1px dashed rgba(255, 255, 255, 0.35);
  border-right: 1px dashed rgba(255, 255, 255, 0.35);
  border-radius: 2px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}
.intro-photo img {
  display: block;
  width: auto;
  height: auto;
  max-height: min(40vh, 420px);
  max-width: min(72vw, 430px);
  object-fit: contain;
  border-radius: 4px;
  background: #14110d;
}
@media (min-width: 940px) and (min-height: 560px) {
  .intro-photo img {
    max-height: min(62vh, 560px);
    max-width: min(36vw, 440px);
  }
}
.intro-diary {
  margin: 0;
  width: min(46vw, 230px);
  aspect-ratio: 3 / 4;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  background: linear-gradient(160deg, #2b2115, #17120c);
  border: 1px solid rgba(239, 195, 122, 0.38);
  box-shadow: 0 20px 46px rgba(0, 0, 0, 0.5), 0 0 40px rgba(239, 195, 122, 0.16);
  transform: rotate(1.4deg);
}
.intro-diary-book i {
  font-size: clamp(52px, 9vh, 78px);
  color: #efc37a;
  text-shadow: 0 0 26px rgba(243, 199, 109, 0.75);
  animation: diary-breathe 2.6s ease-in-out infinite;
}
@keyframes diary-breathe {
  50% { text-shadow: 0 0 40px rgba(243, 199, 109, 1); transform: scale(1.04); }
}
.intro-photo-count {
  position: absolute;
  right: -8px;
  bottom: 14px;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(20, 16, 11, 0.82);
  border: 1px solid rgba(239, 195, 122, 0.55);
  color: #f3d391;
  font-size: 12px;
  letter-spacing: 0.06em;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}
.intro-emotion-tag {
  position: absolute;
  left: -10px;
  top: 14px;
  padding: 4px 11px;
  border-radius: 999px;
  background: linear-gradient(135deg, #f0bd62, #c8982e);
  color: #3a2a10;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  box-shadow: 0 6px 16px rgba(200, 152, 46, 0.45);
  transform: rotate(-2deg);
}

/* 对话框（纸感米白） */
.intro-dialog {
  position: relative;
  width: min(600px, 92vw);
  padding: 18px 22px 14px;
  border-radius: 18px;
  background: linear-gradient(180deg, #fffaf0 0%, #f6ead4 100%);
  border: 1px solid rgba(200, 152, 46, 0.45);
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  color: #3a3126;
  cursor: pointer;
}
.intro-dialog-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.intro-who {
  display: inline-flex;
  align-items: center;
  padding: 3px 14px;
  border-radius: 999px;
  background: linear-gradient(135deg, #f0bd62, #c8982e);
  color: #38280e;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.12em;
  box-shadow: 0 4px 10px rgba(200, 152, 46, 0.35);
}
.intro-who.is-narrator {
  background: linear-gradient(135deg, #e8dfcc, #d3c4a6);
  color: #5c4a30;
  box-shadow: none;
}
.intro-node {
  margin-left: auto;
  font-size: 11px;
  color: #a08e74;
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
}
.intro-text {
  margin: 0;
  min-height: 3.6em;
  font-size: clamp(15px, 1.7vw, 18px);
  line-height: 1.8;
  color: #3a3126;
  font-weight: 500;
  letter-spacing: 0.02em;
  white-space: pre-wrap;
  word-break: break-word;
}
.intro-caret {
  display: inline-block;
  width: 2px;
  height: 1.05em;
  margin-left: 3px;
  vertical-align: -0.16em;
  background: #c8982e;
  animation: intro-caret-blink 0.85s steps(1) infinite;
}
@keyframes intro-caret-blink {
  50% { opacity: 0; }
}

/* 三选一 */
.intro-choices {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}
.intro-choice {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid rgba(200, 152, 46, 0.45);
  background: linear-gradient(145deg, #fffdf8, #f8eedb);
  color: #3a3126;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  transition: transform 0.15s ease, box-shadow 0.2s ease, border-color 0.2s ease, background 0.2s ease;
  animation: choice-in 0.32s ease both;
}
.intro-choice:nth-child(2) { animation-delay: 0.06s; }
.intro-choice:nth-child(3) { animation-delay: 0.12s; }
.intro-choice:hover {
  transform: translateY(-1px);
  border-color: #c8982e;
  box-shadow: 0 8px 18px rgba(200, 152, 46, 0.24);
  background: linear-gradient(145deg, #fff8e8, #f3e1bd);
}
.intro-choice:active { transform: scale(0.985); }
.intro-choice-idx {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #f0bd62, #c8982e);
  color: #38280e;
  font-size: 12px;
  font-weight: 700;
}
.intro-choice-label { flex: 1; }
.intro-choice i {
  font-size: 11px;
  color: #b08a4a;
}
@keyframes choice-in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 底部提示 / 进入主页 */
.intro-dialog-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 10px;
  min-height: 26px;
}
.intro-next-hint {
  font-size: 12px;
  color: #a08e74;
  letter-spacing: 0.08em;
  animation: hint-bob 1.4s ease-in-out infinite;
}
.intro-next-hint.is-typing {
  animation: none;
  opacity: 0.65;
}
@keyframes hint-bob {
  50% { transform: translateY(2px); opacity: 0.65; }
}
.intro-enter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 22px;
  border: none;
  border-radius: 999px;
  background: linear-gradient(145deg, #f0bd62, #c8982e);
  color: #38280e;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.08em;
  cursor: pointer;
  box-shadow: 0 8px 20px rgba(200, 152, 46, 0.42);
  transition: transform 0.15s ease, filter 0.2s ease;
}
.intro-enter:hover {
  filter: brightness(1.06);
  transform: translateY(-1px);
}
.intro-enter:active { transform: scale(0.97); }

/* 切换图片淡入淡出 */
.photo-enter-active,
.photo-leave-active {
  transition: opacity 0.3s ease;
}
.photo-enter-from,
.photo-leave-to {
  opacity: 0;
}

/* 小屏适配 */
@media (max-height: 660px) {
  .intro-photo img { max-height: 30vh; }
  .intro-dialog { padding: 14px 18px 10px; }
  .intro-text { min-height: 3.2em; line-height: 1.7; }
}
@media (prefers-reduced-motion: reduce) {
  .diary-intro,
  .intro-star,
  .intro-firefly,
  .intro-diary-book i,
  .intro-caret,
  .intro-next-hint,
  .intro-choice {
    animation: none;
  }
  .photo-enter-active,
  .photo-leave-active {
    transition: none;
  }
}
</style>
