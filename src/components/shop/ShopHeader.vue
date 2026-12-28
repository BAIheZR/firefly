<template>
  <header class="shop-header" :class="{ compact: embedded }">
    <!-- 独立访问（非背包嵌入）时：返回 + 店名 + 金币 + 仓库 -->
    <template v-if="!embedded">
      <button class="shop-back" title="返回主页" @click="goBack">
        <i class="fa-solid fa-arrow-left"></i>
        <span>返回</span>
      </button>
      <div class="shop-brand">
        <div class="shop-title">萤光小铺</div>
        <div class="shop-sub">东西不多，但每一件都认真挑过</div>
      </div>
      <div class="shop-header-right">
        <div class="shop-discount" tabindex="0">
          <i class="fa-solid fa-tag"></i>
          <span v-if="hasDiscount">{{ zhe }} 折 · {{ stageTitle }}</span>
          <span v-else>原价 · {{ stageTitle }}</span>
          <div class="shop-discount-tip">
            <div v-for="(line, i) in tipLines" :key="i" class="tip-line">{{ line }}</div>
          </div>
        </div>
        <div class="shop-gold" title="金币">
          <i class="fa-solid fa-coins"></i>
          <span>{{ gold }}</span>
        </div>
        <button class="shop-warehouse" title="去仓库" @click="goWarehouse">
          <i class="fa-solid fa-warehouse"></i>
          <span>仓库</span>
        </button>
      </div>
    </template>

    <!-- 嵌在背包里时：金币与标题由 Bag.vue 外壳负责，这里只留折扣徽章 -->
    <template v-else>
      <div class="shop-discount" tabindex="0">
        <i class="fa-solid fa-tag"></i>
        <span v-if="hasDiscount">{{ zhe }} 折 · {{ stageTitle }}</span>
        <span v-else>原价 · {{ stageTitle }}</span>
        <div class="shop-discount-tip">
          <div v-for="(line, i) in tipLines" :key="i" class="tip-line">{{ line }}</div>
        </div>
      </div>
      <div class="shop-header-note">好感度越高，小店给的折扣越好</div>
    </template>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useInventoryStore } from '@/config/inventory'
import { useGoldStore } from '@/config/gold'
import { getAffectionUnlocks } from '@/config/affectionUnlocks'
import { getAffectionProgress } from '@/config/affectionStages'
import { goBackOrHome } from '@/utils/nav'
import { formatZhe } from './shopItem'

defineProps({
  embedded: { type: Boolean, default: false },
})

const router = useRouter()
const store = useInventoryStore()
const goldStore = useGoldStore()

const gold = computed(() => goldStore.currentGold)
const affection = computed(() => store.affection)
const unlocks = computed(() => getAffectionUnlocks(affection.value))
const stageTitle = computed(() => unlocks.value.stage.title)
const unlockTitle = computed(() => unlocks.value.unlock.title)
const discount = computed(() => unlocks.value.unlock.discount)
const hasDiscount = computed(() => discount.value < 1)
const zhe = computed(() => formatZhe(discount.value))

// 下一档信息：只在下一档确实有更好折扣时宣称「享 X 折」，否则只报进度
const nextInfo = computed(() => {
  const { nextStage, nextUnlock } = unlocks.value
  if (!nextStage) return null
  const { remain } = getAffectionProgress(affection.value)
  const nextDiscount = nextUnlock?.discount ?? 1
  return {
    title: nextStage.title,
    min: nextStage.min,
    remain,
    zhe: formatZhe(nextDiscount),
    better: nextDiscount < discount.value,
  }
})

const tipLines = computed(() => {
  const lines = [
    `当前关系：${stageTitle.value} · ${unlockTitle.value}`,
    `商店折扣：${hasDiscount.value ? `${zhe.value} 折` : '暂无折扣'}`,
  ]
  const n = nextInfo.value
  if (!n) {
    lines.push('已经拿到最高档折扣啦')
  } else if (n.better) {
    lines.push(`好感度到 ${n.min}（${n.title}）享 ${n.zhe} 折，还差 ${n.remain} 点`)
  } else {
    lines.push(`距离「${n.title}」还差 ${n.remain} 点好感度`)
  }
  return lines
})

const goBack = () => goBackOrHome(router)
const goWarehouse = () => router.push('/warehouse')
</script>

<style scoped>
.shop-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 2px 0 14px;
}

.shop-header.compact {
  padding: 0 0 12px;
  gap: 10px;
  flex-wrap: wrap;
}

.shop-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 10px;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: rgba(251, 247, 238, 0.86);
  color: #6b5a40;
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.shop-back:hover {
  color: #8a6a2e;
  border-color: rgba(176, 138, 74, 0.68);
}

.shop-brand {
  min-width: 0;
}

.shop-title {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #3a3126;
  line-height: 1.3;
}

.shop-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #8a7757;
}

.shop-header-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.shop-discount {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid rgba(176, 138, 74, 0.32);
  background: linear-gradient(145deg, rgba(255, 248, 230, 0.96), rgba(246, 234, 208, 0.92));
  color: #8a5f22;
  font-size: 12.5px;
  font-weight: 700;
  cursor: default;
  outline: none;
}

.shop-discount:hover,
.shop-discount:focus-visible {
  border-color: rgba(176, 138, 74, 0.6);
}

.shop-discount-tip {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 30;
  width: 260px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: #fbf7ee;
  box-shadow: 0 12px 28px rgba(96, 72, 34, 0.18);
  color: #5b4a33;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.7;
  opacity: 0;
  visibility: hidden;
  transform: translateY(-4px);
  transition: opacity 0.16s ease, transform 0.16s ease, visibility 0.16s;
  pointer-events: none;
}

.shop-discount:hover .shop-discount-tip,
.shop-discount:focus .shop-discount-tip,
.shop-discount:focus-visible .shop-discount-tip {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.tip-line + .tip-line {
  margin-top: 2px;
  color: #6b5a40;
}

.shop-header-note {
  font-size: 11.5px;
  color: #9b8968;
}

.shop-gold {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid rgba(176, 138, 74, 0.28);
  background: rgba(251, 247, 238, 0.9);
  color: #b08a4a;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.shop-warehouse {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 10px;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: rgba(251, 247, 238, 0.86);
  color: #6b5a40;
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.shop-warehouse:hover {
  color: #8a6a2e;
  border-color: rgba(176, 138, 74, 0.68);
  background: #fffdf8;
}

@media (max-width: 767px) {
  .shop-discount-tip {
    left: auto;
    right: 0;
  }
  .shop-title {
    font-size: 17px;
  }
}
</style>
