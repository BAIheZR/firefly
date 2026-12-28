<template>
  <div
    class="star-card"
    :class="[`is-${state}`, { 'is-denied': denying }]"
    role="button"
    tabindex="0"
    :aria-label="`${def.skill}，${state === 'locked' ? (lockText || `灼度不足，需 ${def.cost}`) : state === 'selected' ? '已选中' : '可查看或打出'}`"
    @pointermove="onMove"
    @pointerleave="resetTilt"
    @pointercancel="resetTilt"
    @keydown.enter.prevent="activate"
    @keydown.space.prevent="activate"
  >
    <div class="star-card__frame">
      <div class="star-card__inner">
        <div class="star-card__art">
          <img :src="art" :alt="def.char" draggable="false" />
          <div class="star-card__shade"></div>
          <div class="star-card__vignette"></div>
          <div class="star-card__sheen"></div>
        </div>

        <div v-if="state === 'locked'" class="star-card__lock" aria-hidden="true">
          <div class="lock-badge">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            <span>{{ lockText || `灼度 ≥ ${def.cost}` }}</span>
          </div>
        </div>

        <span v-if="state === 'selected'" class="star-card__sel" aria-hidden="true"><i></i>已选中</span>
        <span v-if="level > 1" class="star-card__lv" aria-hidden="true">Lv.{{ level }}</span>

        <span class="star-card__type">{{ def.char }}</span>
        <div class="star-card__meta">
          <div class="meta-row">
            <span class="card-name">{{ def.skill }}</span>
            <span class="card-cost">
              <span class="cost-label">灼度</span>
              <span class="cost-num">{{ def.cost }}</span>
            </span>
          </div>
          <p class="card-hint">{{ def.upgrades?.[level - 1] || def.hint }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'

const props = defineProps({
  def: { type: Object, required: true },
  art: { type: String, required: true },
  // ready 可出 / selected 选中 / locked 灼度不足、未解锁或本轮已用
  state: { type: String, default: 'ready' },
  // 锁定角标文案（默认「灼度 ≥ cost」；未解锁传「Lv.11 解锁」，同类型本轮已打出传「本轮已用」）
  lockText: { type: String, default: '' },
  level: { type: Number, default: 1 },
})
const emit = defineEmits(['activate'])

const denying = ref(false)
let denyTimer = 0

const reduceMotion = typeof window !== 'undefined'
  && window.matchMedia
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function deny() {
  denying.value = false
  // 强制重排，让动画能连续触发
  void Promise.resolve()
  denying.value = true
  clearTimeout(denyTimer)
  denyTimer = window.setTimeout(() => { denying.value = false }, 380)
}

function activate() {
  emit('activate')
}

function onMove(e) {
  if (reduceMotion || e.pointerType === 'touch' || props.state === 'locked') return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  const px = (e.clientX - r.left) / r.width - 0.5
  const py = (e.clientY - r.top) / r.height - 0.5
  el.style.setProperty('--mx', `${((px + 0.5) * 100).toFixed(1)}%`)
  el.style.setProperty('--my', `${((py + 0.5) * 100).toFixed(1)}%`)
  const lift = props.state === 'selected' ? 18 : 8
  el.style.transform =
    `perspective(760px) translateY(${-lift}px) scale(1.02) ` +
    `rotateX(${(-py * 9).toFixed(2)}deg) rotateY(${(px * 11).toFixed(2)}deg)`
}

function resetTilt(e) {
  const el = e.currentTarget
  el.style.transform = ''
  el.style.removeProperty('--mx')
  el.style.removeProperty('--my')
}

defineExpose({ deny })

onBeforeUnmount(() => clearTimeout(denyTimer))
</script>

<style scoped>
@property --edge {
  syntax: "<angle>";
  inherits: false;
  initial-value: 0deg;
}

.star-card {
  --cut: 13px;
  --ink: #f2e9da;
  --amber: #efc37a;
  --cyan: #3ee0c8;
  --violet: #7c6cff;
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 3;
  cursor: pointer;
  outline: none;
  transform-style: preserve-3d;
  transition: transform 0.22s ease;
  will-change: transform;
  filter: drop-shadow(0 16px 22px rgba(0, 0, 0, 0.55));
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

.star-card:focus-visible {
  outline: 2px dashed rgba(239, 195, 122, 0.7);
  outline-offset: 8px;
  border-radius: 14px;
}

/* 外框：青 → 紫 → 金 流光描边，切角形状 */
.star-card__frame {
  position: absolute;
  inset: 0;
  padding: 1.2px;
  clip-path: polygon(
    var(--cut) 0,
    100% 0,
    100% calc(100% - var(--cut)),
    calc(100% - var(--cut)) 100%,
    0 100%,
    0 var(--cut)
  );
  background: conic-gradient(
    from var(--edge),
    rgba(62, 224, 200, 0.95),
    rgba(124, 108, 255, 0.72) 24%,
    rgba(239, 195, 122, 0.95) 48%,
    rgba(124, 108, 255, 0.7) 72%,
    rgba(62, 224, 200, 0.95)
  );
  animation: edgeFlow 7s linear infinite;
}

@keyframes edgeFlow {
  to {
    --edge: 360deg;
  }
}

/* 内层深紫黑底，切角与边框对齐 */
.star-card__inner {
  position: absolute;
  inset: 1.2px;
  overflow: hidden;
  isolation: isolate;
  background: #0a0918;
  clip-path: polygon(
    calc(var(--cut) - 1.2px) 0,
    100% 0,
    100% calc(100% - var(--cut) + 1.2px),
    calc(100% - var(--cut) + 1.2px) 100%,
    0 100%,
    0 calc(var(--cut) - 1.2px)
  );
}

.star-card__art {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.star-card__art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 22%;
  filter: saturate(0.92) brightness(0.92);
  transition: filter 0.35s ease, transform 0.4s ease;
  pointer-events: none;
  user-select: none;
}

/* 底部压暗，把原图大字与星级融进信息条 */
.star-card__shade {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 54%;
  background: linear-gradient(
    to top,
    rgba(8, 9, 22, 0.98) 0%,
    rgba(9, 10, 26, 0.86) 24%,
    rgba(10, 12, 30, 0.42) 52%,
    rgba(10, 12, 30, 0) 100%
  );
  pointer-events: none;
}

/* 色温拉齐：紫蓝暗角 + 顶部压暗盖住原图 logo */
.star-card__vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    to bottom,
    rgba(8, 8, 22, 0.72) 0%,
    rgba(8, 8, 22, 0.36) 9%,
    rgba(8, 8, 22, 0) 20%
  );
  box-shadow:
    inset 0 0 34px rgba(84, 66, 170, 0.55),
    inset 0 0 90px rgba(9, 8, 24, 0.34);
}

/* 全息扫光，跟随指针 */
.star-card__sheen {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  mix-blend-mode: screen;
  transition: opacity 0.25s ease;
  background: radial-gradient(
    170px circle at var(--mx, 50%) var(--my, 30%),
    rgba(176, 238, 255, 0.34),
    rgba(176, 238, 255, 0) 62%
  );
}

.star-card:hover .star-card__sheen {
  opacity: 1;
}

/* 左上角标签：这里放角色名 */
.star-card__type {
  position: absolute;
  top: 8px;
  left: 11px;
  z-index: 4;
  max-width: calc(100% - 22px);
  padding: 2px 7px;
  font-size: 9px;
  line-height: 1.25;
  letter-spacing: 0.12em;
  color: #dffbf5;
  background: rgba(8, 14, 28, 0.62);
  border: 1px solid rgba(62, 224, 200, 0.45);
  clip-path: polygon(4px 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%, 0 4px);
  backdrop-filter: blur(4px);
  text-shadow: 0 0 8px rgba(62, 224, 200, 0.5);
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 底部信息条：技能名 + 选盏提示 + 效果简述 */
.star-card__meta {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 4;
  height: 27%;
  padding: 0 11px 10px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 4px;
  background: linear-gradient(
    to top,
    rgba(8, 9, 24, 0.97) 0%,
    rgba(9, 10, 26, 0.82) 55%,
    rgba(9, 10, 26, 0) 100%
  );
  pointer-events: none;
}

.meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.card-name {
  font-family: "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif;
  font-weight: 600;
  font-size: 19px;
  line-height: 1.15;
  letter-spacing: 0.1em;
  color: #f6eddb;
  text-shadow: 0 0 14px rgba(239, 195, 122, 0.35);
  white-space: nowrap;
}

.card-cost {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #f0cf95;
  white-space: nowrap;
}

.cost-label {
  font-family: "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 8.5px;
  letter-spacing: 0.08em;
  color: rgba(214, 203, 232, 0.6);
  margin-right: 1px;
}

.cost-num { color: #f0cf95; font-weight: 700; }

/* 强化等级徽标 */
.star-card__lv {
  position: absolute;
  top: 30px;
  right: 8px;
  z-index: 4;
  padding: 2px 7px;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #1b130b;
  background: linear-gradient(180deg, #f6d79b, #e2ae62);
  clip-path: polygon(4px 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%, 0 4px);
  box-shadow: 0 0 12px rgba(239, 195, 122, 0.5);
  pointer-events: none;
}

/* 灼度不足 */
.star-card.is-locked { cursor: pointer; }
.star-card.is-locked .star-card__frame {
  animation: none;
  background: conic-gradient(
    from 20deg,
    rgba(128, 132, 168, 0.55),
    rgba(88, 80, 142, 0.5) 30%,
    rgba(152, 134, 106, 0.5) 55%,
    rgba(88, 80, 142, 0.5) 78%,
    rgba(128, 132, 168, 0.55)
  );
}
.star-card.is-locked .star-card__art img { filter: grayscale(0.85) saturate(0.5) brightness(0.58); }
.star-card.is-locked .star-card__meta { opacity: 0.8; }
.star-card.is-locked .card-name { color: #c9c4d6; text-shadow: none; }

.star-card__lock {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: none;
  pointer-events: none;
  background:
    repeating-linear-gradient(135deg, rgba(206, 214, 255, 0.055) 0 2px, transparent 2px 11px),
    linear-gradient(to top, rgba(9, 10, 24, 0.36), rgba(9, 10, 24, 0.1));
}
.star-card.is-locked .star-card__lock { display: block; }
.lock-badge {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: rgba(230, 226, 248, 0.85);
}
.lock-badge svg { width: 13px; height: 13px; }
.lock-badge span {
  padding: 2px 6px;
  font-size: 9px;
  letter-spacing: 0.1em;
  background: rgba(10, 11, 26, 0.72);
  border: 1px solid rgba(190, 186, 230, 0.3);
  border-radius: 999px;
  white-space: nowrap;
}

.card-hint {
  margin: 0;
  font-size: 10.5px;
  line-height: 1.45;
  letter-spacing: 0.02em;
  color: rgba(216, 211, 235, 0.72);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 可用 */
.star-card.is-ready {
  animation: cardBreathe 3.6s ease-in-out infinite;
}

@keyframes cardBreathe {
  0%,
  100% {
    filter:
      drop-shadow(0 16px 22px rgba(0, 0, 0, 0.55))
      drop-shadow(0 0 10px rgba(62, 224, 200, 0.28))
      drop-shadow(0 0 26px rgba(124, 108, 255, 0.16));
  }
  50% {
    filter:
      drop-shadow(0 16px 22px rgba(0, 0, 0, 0.55))
      drop-shadow(0 0 16px rgba(62, 224, 200, 0.55))
      drop-shadow(0 0 40px rgba(124, 108, 255, 0.32));
  }
}

.star-card.is-denied {
  animation: deny 0.32s ease;
}

@keyframes deny {
  0%,
  100% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-5px) rotate(-0.6deg);
  }
  45% {
    transform: translateX(4px) rotate(0.5deg);
  }
  70% {
    transform: translateX(-3px);
  }
  88% {
    transform: translateX(2px);
  }
}

/* 选中 */
.star-card.is-selected {
  transform: translateY(-12px);
  animation: selectedGlow 2.8s ease-in-out infinite;
}

@keyframes selectedGlow {
  0%,
  100% {
    filter:
      drop-shadow(0 18px 26px rgba(0, 0, 0, 0.55))
      drop-shadow(0 0 14px rgba(239, 195, 122, 0.45))
      drop-shadow(0 0 34px rgba(62, 224, 200, 0.22));
  }
  50% {
    filter:
      drop-shadow(0 18px 26px rgba(0, 0, 0, 0.55))
      drop-shadow(0 0 22px rgba(239, 195, 122, 0.72))
      drop-shadow(0 0 46px rgba(62, 224, 200, 0.38));
  }
}

.star-card.is-selected .star-card__art img {
  filter: saturate(1.02) brightness(0.98);
}

.star-card__sel {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: #1b130b;
  background: linear-gradient(180deg, #f6d79b, #e2ae62);
  clip-path: polygon(4px 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%, 0 4px);
  box-shadow: 0 0 14px rgba(239, 195, 122, 0.45);
  pointer-events: none;
}

.star-card__sel i {
  width: 5px;
  height: 5px;
  background: #4b3214;
  transform: rotate(45deg);
}

@media (prefers-reduced-motion: reduce) {
  .star-card__frame,
  .star-card.is-ready,
  .star-card.is-selected,
  .star-card.is-denied {
    animation: none;
  }
}
</style>
