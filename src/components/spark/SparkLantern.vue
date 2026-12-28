<template>
  <div class="lantern-wrap" :class="{ 'is-hidden': !revealed, 'is-special': lantern.special }">
    <button
      type="button"
      class="lantern"
      :class="[
        `state-${stateKey}`,
        {
          'is-off': stateKey === 'off',
          'is-overload': stateKey === 'overload',
          'is-selected': selected,
          'is-targetable': targetable,
          'is-picked': targetPicked,
          'is-static': disabled,
        },
      ]"
      :style="cssVars"
      :disabled="disabled"
      :aria-label="`灯盏，${revealed ? `焰度 ${lantern.value}，${label}` : '焰度未知'}${lantern.special ? '，星火盏' : ''}`"
      :aria-pressed="selected ? 'true' : 'false'"
      @click="$emit('pick')"
    >
      <div class="ambient" aria-hidden="true"></div>
      <img class="lantern-img" :src="lightSrc" alt="灯盏" draggable="false" />
      <div class="select-ring" aria-hidden="true"></div>
      <div class="target-ring" aria-hidden="true"></div>
      <span v-if="lantern.special" class="special-tag">
        <i class="fa-solid fa-star" aria-hidden="true"></i>星火盏
      </span>
    </button>

    <div class="lantern-info">
      <div class="fire-show">
        <span class="fire-num">{{ revealed ? lantern.value : '?' }}</span>
        <span class="fire-unit">焰度</span>
      </div>
      <span class="state-chip" :data-state="revealed ? stateKey : 'hidden'">
        {{ revealed ? label : '未明' }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import lightSrc from '@/images/game/fireflySpark/light.png'
import { lanternCssVars, metricsOf as _metricsOf } from '@/utils/sparkFlame'

const props = defineProps({
  lantern: { type: Object, required: true },
  revealed: { type: Boolean, default: false },
  // 用于显示的焰度（未知时由父组件传入一个中性的值，避免泄露真实焰度）
  fire: { type: Number, default: 46 },
  label: { type: String, default: '燃焰' },
  stateKey: { type: String, default: 'normal' },
  selected: { type: Boolean, default: false },
  targetable: { type: Boolean, default: false },
  targetPicked: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})

defineEmits(['pick'])

// 星火盏（未知态）给一层暖金色光晕，区别于普通灯盏的青色
const cssVars = computed(() => {
  if (!props.revealed && props.lantern.special) {
    const p = _metricsOf(58)
    return {
      '--glow-rgb': '239, 195, 122',
      '--glow-a': (0.3 + p.glowA * 0.5).toFixed(3),
      '--glow-r': (8 + p.glowR * 0.3).toFixed(2),
      '--bright': '1.02',
      '--sat': '1.02',
      '--ui-rgb': '168, 118, 40',
    }
  }
  return lanternCssVars(props.fire)
})
</script>

<style scoped>
@property --breath {
  syntax: "<number>";
  inherits: false;
  initial-value: 1;
}

.lantern-wrap {
  --glow-rgb: 62, 224, 200;
  --glow-a: 0.5;
  --glow-r: 12;
  --bright: 1;
  --sat: 1;
  --ui-rgb: 62, 224, 200;
  --select-a: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.lantern {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  outline: none;
  transform-origin: 50% 85%;
  will-change: transform;
}

.lantern:focus-visible {
  outline: 2px dashed rgba(239, 195, 122, 0.7);
  outline-offset: 6px;
  border-radius: 22px;
}

.lantern.is-static {
  cursor: default;
}

/* 第 1 层 · 静态底图 + CSS 光晕呼吸（对应灯盏演示） */
.lantern-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  will-change: filter, transform;
  filter:
    drop-shadow(0 0 calc(var(--glow-r) * 1px * var(--breath))
      rgba(var(--glow-rgb), calc(var(--glow-a) * var(--breath))))
    drop-shadow(0 0 calc(var(--glow-r) * 2.3 * 1px * var(--breath))
      rgba(var(--glow-rgb), calc(var(--glow-a) * 0.5 * var(--breath))))
    drop-shadow(0 0 calc(var(--glow-r) * 1.6 * 1px)
      rgba(239, 195, 122, calc(var(--select-a) * 0.6)))
    brightness(var(--bright))
    saturate(var(--sat));
  animation: breathe 3.2s ease-in-out infinite, floaty 5.8s ease-in-out infinite;
}

@keyframes breathe {
  0%,
  100% {
    --breath: 0.8;
  }
  50% {
    --breath: 1.24;
  }
}

@keyframes floaty {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-6px);
  }
}

/* 环境光晕 */
.ambient {
  position: absolute;
  left: 50%;
  top: 53%;
  width: 84%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(
    circle,
    rgba(var(--glow-rgb), calc(var(--glow-a) * 0.8)) 0%,
    rgba(var(--glow-rgb), calc(var(--glow-a) * 0.3)) 36%,
    transparent 66%
  );
  filter: blur(12px);
  transition: background 0.25s linear;
}

/* 未知焰度：压暗、偏冷，和已揭晓的灯盏区分开 */
.lantern-wrap.is-hidden .lantern-img {
  filter:
    drop-shadow(0 0 calc(var(--glow-r) * 1px * var(--breath))
      rgba(var(--glow-rgb), calc(var(--glow-a) * 0.55 * var(--breath))))
    brightness(0.82)
    saturate(0.72);
}

.lantern-wrap.is-hidden .lantern::after {
  content: '';
  position: absolute;
  inset: 12%;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(circle, rgba(58, 42, 26, 0.1), rgba(58, 42, 26, 0.24) 72%);
}

/* 熄灭 */
.lantern.is-off .lantern-img {
  filter: grayscale(1) brightness(0.5);
  animation: none;
}

.lantern.is-off .ambient {
  opacity: 0;
}

/* 过载 */
.lantern.is-overload {
  animation: shake 0.18s linear infinite;
}

@keyframes shake {
  0% {
    transform: translate(0, 0) rotate(0);
  }
  25% {
    transform: translate(0.7px, -0.5px) rotate(0.15deg);
  }
  50% {
    transform: translate(-0.6px, 0.4px) rotate(-0.12deg);
  }
  75% {
    transform: translate(0.4px, 0.6px) rotate(0.08deg);
  }
  100% {
    transform: translate(0, 0) rotate(0);
  }
}

/* 选中底环 */
.select-ring {
  position: absolute;
  left: 50%;
  bottom: 8.5%;
  width: 56%;
  height: 8%;
  transform: translateX(-50%) scale(0.86);
  border-radius: 50%;
  border: 1.5px solid rgba(239, 195, 122, 0.85);
  box-shadow: 0 0 22px rgba(239, 195, 122, 0.38), inset 0 0 16px rgba(239, 195, 122, 0.18);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.lantern.is-selected .select-ring {
  opacity: 1;
  transform: translateX(-50%) scale(1);
  animation: ringPulse 2.4s ease-in-out infinite;
}

@keyframes ringPulse {
  0%,
  100% {
    box-shadow: 0 0 16px rgba(239, 195, 122, 0.26), inset 0 0 10px rgba(239, 195, 122, 0.12);
  }
  50% {
    box-shadow: 0 0 30px rgba(239, 195, 122, 0.55), inset 0 0 20px rgba(239, 195, 122, 0.26);
  }
}

/* 打牌指定目标时的可点高亮 */
.target-ring {
  position: absolute;
  inset: 4%;
  border-radius: 22px;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease, box-shadow 0.2s ease;
}

.lantern.is-targetable .target-ring {
  opacity: 1;
  box-shadow:
    0 0 0 1.5px rgba(239, 195, 122, 0.75),
    inset 0 0 22px rgba(239, 195, 122, 0.22);
  animation: targetPulse 1.6s ease-in-out infinite;
}

.lantern.is-targetable:hover .target-ring {
  box-shadow:
    0 0 0 2px rgba(255, 226, 160, 0.95),
    0 0 24px rgba(239, 195, 122, 0.55),
    inset 0 0 26px rgba(239, 195, 122, 0.3);
}

@keyframes targetPulse {
  0%,
  100% {
    box-shadow:
      0 0 0 1.5px rgba(239, 195, 122, 0.45),
      inset 0 0 16px rgba(239, 195, 122, 0.14);
  }
  50% {
    box-shadow:
      0 0 0 1.5px rgba(239, 195, 122, 0.9),
      inset 0 0 24px rgba(239, 195, 122, 0.3);
  }
}

.lantern.is-picked .target-ring {
  opacity: 1;
  box-shadow:
    0 0 0 2.5px rgba(255, 226, 160, 1),
    0 0 28px rgba(239, 195, 122, 0.75),
    inset 0 0 26px rgba(239, 195, 122, 0.35);
  animation: none;
}

.lantern.is-selected .lantern-img {
  --select-a: 1;
}

/* 星火盏角标 */
.special-tag {
  position: absolute;
  left: 50%;
  top: 2%;
  transform: translateX(-50%);
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10px;
  letter-spacing: 0.12em;
  color: #2a1c08;
  background: linear-gradient(180deg, #ffe6ad, #e8b862);
  box-shadow: 0 0 14px rgba(239, 195, 122, 0.65);
  white-space: nowrap;
  pointer-events: none;
}

.special-tag i {
  font-size: 8px;
}

/* 读数区 */
.lantern-info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.fire-show {
  display: flex;
  align-items: baseline;
  gap: 4px;
  color: rgb(var(--ui-rgb));
  transition: color 0.3s;
}

.fire-num {
  font-family: "Cascadia Mono", "SFMono-Regular", Consolas, monospace;
  font-size: 26px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 0 16px rgba(var(--ui-rgb), 0.5);
}

.fire-unit {
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: #a3947f;
}

.state-chip {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  letter-spacing: 0.12em;
  border: 1px solid rgba(var(--ui-rgb), 0.42);
  color: rgb(var(--ui-rgb));
  background: rgba(var(--ui-rgb), 0.1);
  transition: color 0.3s, border-color 0.3s, background 0.3s;
  white-space: nowrap;
}

.state-chip[data-state="hidden"] {
  color: #9a8a74;
  border-color: rgba(176, 138, 74, 0.3);
  background: rgba(176, 138, 74, 0.1);
}

@media (prefers-reduced-motion: reduce) {
  .lantern-img,
  .lantern.is-overload,
  .lantern.is-selected .select-ring,
  .lantern.is-targetable .target-ring {
    animation: none;
  }
}
</style>
