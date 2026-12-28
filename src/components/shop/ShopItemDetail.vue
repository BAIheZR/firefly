<template>
  <aside class="shop-detail" :class="{ empty: !item, 'is-clothing': clothing }">
    <template v-if="item">
      <button type="button" class="shop-detail-close" title="关闭" aria-label="关闭详情" @click="emit('close')">
        <i class="fa-solid fa-xmark"></i>
      </button>

      <div class="shop-detail-media">
        <img v-if="img" :src="displayIcon" :alt="item.name" />
        <i v-else :class="displayIcon || 'fa-solid fa-box'"></i>
      </div>

      <div class="shop-detail-head">
        <span class="shop-detail-kicker">{{ kicker }}</span>
        <h2 class="shop-detail-name">{{ item.name }}</h2>
        <p class="shop-detail-desc">{{ item.desc }}</p>
      </div>

      <div class="shop-detail-section">
        <div class="shop-detail-label"><i class="fa-solid fa-wand-magic-sparkles"></i><span>效果</span></div>
        <ul class="shop-detail-effects">
          <li v-for="(e, i) in effects" :key="i" class="shop-effect" :class="'tone-' + e.tone">
            <i :class="e.icon"></i>
            <span>{{ e.text }}</span>
          </li>
        </ul>
      </div>

      <div class="shop-detail-section shop-detail-pricebox">
        <div class="detail-row">
          <span class="row-key">原价</span>
          <span class="row-val" :class="{ strike: hasDiscount }">{{ item.price }} 金币</span>
        </div>
        <div v-if="hasDiscount" class="detail-row discount">
          <span class="row-key">好感折扣 · {{ stageTitle }}（{{ unlockTitle }}）</span>
          <span class="row-val off">{{ zhe }} 折</span>
        </div>
        <div class="detail-row">
          <span class="row-key">{{ clothing ? '售价' : '单价' }}</span>
          <span class="row-val now">{{ unitPrice }} 金币</span>
        </div>
        <div v-if="!clothing" class="detail-row qty-row">
          <span class="row-key">数量</span>
          <div class="shop-qty">
            <button type="button" class="qty-btn" :disabled="qty <= 1" aria-label="减少数量" @click="decQty">
              <i class="fa-solid fa-minus"></i>
            </button>
            <span class="qty-num">{{ qty }}</span>
            <button type="button" class="qty-btn" :disabled="qty >= maxQty" aria-label="增加数量" @click="incQty">
              <i class="fa-solid fa-plus"></i>
            </button>
          </div>
        </div>
        <div class="detail-row total">
          <span class="row-key">合计</span>
          <span class="row-val total-val">{{ totalPrice }} 金币</span>
        </div>
        <div v-if="hasDiscount" class="detail-saved">比原价省了 {{ savedTotal }} 金币</div>
        <div v-if="!clothing && gold < totalPrice" class="detail-warn">
          当前金币 {{ gold }}，还差 {{ totalPrice - gold }}
        </div>
      </div>

      <div class="shop-detail-meta">
        <span v-if="clothing">
          <i class="fa-solid fa-shirt"></i>
          {{ owned > 0 ? (equipped ? '已拥有 · 正在穿戴' : '已拥有 · 未穿戴') : '尚未拥有' }}
        </span>
        <span v-else>
          <i class="fa-solid fa-box-open"></i>
          {{ owned > 0 ? `已持有 ×${owned}` : '还没有买过' }}
        </span>
      </div>

      <div class="shop-detail-actions">
        <button
          type="button"
          class="shop-detail-buy"
          :class="'mode-' + mainAction.mode"
          :disabled="mainAction.disabled"
          @click="onMainAction"
        >
          {{ mainAction.text }}
        </button>
        <button v-if="clothing && owned > 0 && equipped" type="button" class="shop-detail-ghost" @click="unequip">
          脱下
        </button>
      </div>
    </template>

    <div v-else class="shop-detail-empty">
      <i class="fa-solid fa-bag-shopping"></i>
      <p>挑一件喜欢的<br />这儿会显示它的详情与效果</p>
    </div>
  </aside>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useInventoryStore } from '@/config/inventory'
import { useGoldStore } from '@/config/gold'
import { getAffectionUnlocks } from '@/config/affectionUnlocks'
import { ElMessage } from 'element-plus'
import {
  isClothing,
  isDecoration,
  isImgIcon,
  effectDetails,
  formatZhe,
  itemUnitPrice,
  itemDisplayIcon,
} from './shopItem'

const props = defineProps({
  item: { type: Object, default: null },
  affection: { type: Number, default: 0 },
})

const emit = defineEmits(['close'])

const store = useInventoryStore()
const goldStore = useGoldStore()

const displayIcon = computed(() => itemDisplayIcon(props.item))
const img = computed(() => isImgIcon(displayIcon.value))
const clothing = computed(() => isClothing(props.item))
const decoration = computed(() => isDecoration(props.item))
const kicker = computed(() => (clothing.value ? '主页服装' : decoration.value ? '纪念装饰 · 永久加成' : '好物'))
const effects = computed(() => effectDetails(props.item))
const owned = computed(() => (props.item ? store.inventory[props.item.id] || 0 : 0))
const equipped = computed(() => !!props.item && clothing.value && store.equippedClothingId === props.item.id)
const gold = computed(() => goldStore.currentGold)
const unitPrice = computed(() => itemUnitPrice(props.item, props.affection))
const hasDiscount = computed(() => unitPrice.value < (props.item?.price || 0))
const zhe = computed(() => formatZhe(getAffectionUnlocks(props.affection).unlock.discount))
const stageTitle = computed(() => getAffectionUnlocks(props.affection).stage.title)
const unlockTitle = computed(() => getAffectionUnlocks(props.affection).unlock.title)

const qty = ref(1)
const justBought = ref(false)
let doneTimer = null

const maxQty = computed(() => {
  if (!props.item) return 1
  if (clothing.value) return 1
  const unit = Math.max(1, unitPrice.value)
  return Math.max(1, Math.min(99, Math.floor(gold.value / unit)))
})

const totalPrice = computed(() => unitPrice.value * qty.value)
const savedTotal = computed(() => Math.max(0, (props.item?.price || 0) - unitPrice.value) * qty.value)

// 换商品：数量与「已购买」反馈归零
watch(
  () => props.item?.id,
  () => {
    qty.value = 1
    justBought.value = false
    if (doneTimer) {
      clearTimeout(doneTimer)
      doneTimer = null
    }
  }
)

// 金币变少后把数量收回可负担范围
watch(maxQty, (m) => {
  if (qty.value > m) qty.value = m
})

const decQty = () => {
  if (qty.value > 1) qty.value -= 1
}
const incQty = () => {
  if (qty.value < maxQty.value) qty.value += 1
}

const mainAction = computed(() => {
  if (!props.item) return { text: '', disabled: true, mode: 'none' }
  if (clothing.value && owned.value > 0) {
    if (equipped.value) return { text: '穿戴中', disabled: true, mode: 'equipped' }
    return { text: '立即穿戴', disabled: false, mode: 'equip' }
  }
  if (gold.value < totalPrice.value) {
    return {
      text: `金币不足 · 还差 ${totalPrice.value - gold.value}`,
      disabled: true,
      mode: 'insufficient',
    }
  }
  if (justBought.value) {
    return { text: '已购买 ✓', disabled: true, mode: 'done' }
  }
  return {
    text: qty.value > 1 ? `购买 ×${qty.value} · ${totalPrice.value} 金币` : `购买 · ${totalPrice.value} 金币`,
    disabled: false,
    mode: 'buy',
  }
})

const onMainAction = () => {
  if (!props.item) return
  const action = mainAction.value
  if (action.disabled) return

  if (action.mode === 'equip') {
    const res = store.equipClothing(props.item.id)
    if (res.success) ElMessage.success(res.msg)
    else ElMessage.warning(res.msg || '穿戴失败')
    return
  }
  if (action.mode !== 'buy') return

  const n = qty.value
  const ok = store.buyItem(props.item.id, n)
  if (!ok) return
  ElMessage.success(n > 1 ? `已购买「${props.item.name}」×${n}` : `已购买「${props.item.name}」`)
  justBought.value = true
  if (doneTimer) clearTimeout(doneTimer)
  doneTimer = setTimeout(() => {
    justBought.value = false
    doneTimer = null
  }, 1400)
}

const unequip = () => {
  store.unequipClothing()
  ElMessage.info('已脱下服装')
}

onBeforeUnmount(() => {
  if (doneTimer) clearTimeout(doneTimer)
})
</script>

<style scoped>
.shop-detail {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  padding: 16px;
  border-radius: 18px;
  border: 1px solid rgba(176, 138, 74, 0.28);
  background: #fbf7ee;
  box-shadow: 0 6px 20px rgba(120, 95, 60, 0.1);
}

.shop-detail-close {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(176, 138, 74, 0.32);
  background: rgba(255, 253, 248, 0.92);
  color: #8a6a2e;
  font-size: 13px;
  cursor: pointer;
  display: none;
  align-items: center;
  justify-content: center;
}

.shop-detail-close:hover {
  background: #fffdf8;
  border-color: rgba(176, 138, 74, 0.6);
}

.shop-detail-media {
  height: 176px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  background: radial-gradient(circle at 50% 38%, #fffdf8 0%, #f6efe1 72%, #f1e8d6 100%);
  border: 1px solid rgba(176, 138, 74, 0.16);
  overflow: hidden;
}

.shop-detail-media img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.shop-detail-media > i {
  font-size: 54px;
  color: #c7a877;
}

.shop-detail-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.shop-detail-kicker {
  display: inline-flex;
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(176, 138, 74, 0.14);
  color: #8a5f22;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.shop-detail-name {
  margin: 2px 0 0;
  font-size: 17px;
  font-weight: 800;
  line-height: 1.4;
  color: #3a3126;
}

.shop-detail-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: #6b5a40;
}

.shop-detail-section {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.shop-detail-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 700;
  color: #8a7757;
  letter-spacing: 0.5px;
}

.shop-detail-effects {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.shop-effect {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 6px 9px;
  border-radius: 9px;
  background: rgba(255, 253, 248, 0.8);
  border: 1px solid rgba(176, 138, 74, 0.16);
  font-size: 12px;
  line-height: 1.55;
  color: #5b4a33;
}

.shop-effect > i {
  margin-top: 2px;
  font-size: 11px;
  width: 13px;
  text-align: center;
  flex-shrink: 0;
}

.shop-effect.tone-affection > i,
.shop-effect.tone-affection {
  color: #c2577e;
}

.shop-effect.tone-ap > i,
.shop-effect.tone-ap {
  color: #b57a1f;
}

.shop-effect.tone-special > i,
.shop-effect.tone-special {
  color: #7a5fb8;
}

.shop-effect.tone-owned > i,
.shop-effect.tone-owned {
  color: #2e8b6f;
}

.shop-detail-pricebox {
  padding: 11px 12px;
  border-radius: 13px;
  background: rgba(255, 253, 248, 0.82);
  border: 1px solid rgba(176, 138, 74, 0.2);
  gap: 6px;
}

.detail-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
}

.row-key {
  color: #8a7757;
}

.row-val {
  color: #5b4a33;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.row-val.strike {
  color: #b3a386;
  text-decoration: line-through;
  font-weight: 500;
}

.row-val.off {
  color: #c2577e;
  font-weight: 700;
}

.row-val.now {
  color: #9a6f2c;
  font-weight: 700;
}

.detail-row.total {
  margin-top: 2px;
  padding-top: 7px;
  border-top: 1px dashed rgba(176, 138, 74, 0.32);
}

.total-val {
  color: #9a6f2c;
  font-size: 16px;
  font-weight: 800;
}

.detail-saved {
  text-align: right;
  font-size: 11px;
  color: #c2577e;
}

.detail-warn {
  margin-top: 2px;
  padding: 5px 8px;
  border-radius: 8px;
  background: rgba(209, 102, 140, 0.1);
  color: #b0496f;
  font-size: 11.5px;
  text-align: center;
}

.qty-row {
  margin-top: 2px;
}

.shop-qty {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border-radius: 9px;
  border: 1px solid rgba(176, 138, 74, 0.32);
  background: #fffdf8;
}

.qty-btn {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  border: none;
  background: rgba(176, 138, 74, 0.14);
  color: #8a6a2e;
  font-size: 10.5px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.16s ease;
}

.qty-btn:hover:not(:disabled) {
  background: rgba(176, 138, 74, 0.28);
}

.qty-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.qty-num {
  min-width: 28px;
  text-align: center;
  font-size: 13px;
  font-weight: 700;
  color: #3a3126;
  font-variant-numeric: tabular-nums;
}

.shop-detail-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #6b5a40;
}

.shop-detail-meta > span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(46, 139, 111, 0.1);
  color: #2e8b6f;
  font-weight: 600;
}

.shop-detail-actions {
  display: flex;
  gap: 8px;
  margin-top: 2px;
}

.shop-detail-buy {
  flex: 1;
  padding: 11px 14px;
  border-radius: 12px;
  border: none;
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  font: inherit;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 18px rgba(176, 138, 74, 0.28);
  transition: filter 0.16s ease, box-shadow 0.16s ease;
}

.shop-detail-buy:hover:not(:disabled) {
  filter: brightness(0.94);
}

.shop-detail-buy:disabled {
  cursor: not-allowed;
  box-shadow: none;
}

.shop-detail-buy.mode-insufficient {
  background: rgba(176, 138, 74, 0.12);
  color: #9b8968;
  border: 1px solid rgba(176, 138, 74, 0.28);
  box-shadow: none;
  font-weight: 600;
}

.shop-detail-buy.mode-equip {
  background: linear-gradient(145deg, #3fa98a, #2e8b6f);
  box-shadow: 0 8px 18px rgba(63, 169, 138, 0.28);
}

.shop-detail-buy.mode-equipped {
  background: rgba(46, 139, 111, 0.14);
  color: #2e8b6f;
  border: 1px solid rgba(46, 139, 111, 0.32);
  box-shadow: none;
}

.shop-detail-buy.mode-done {
  background: rgba(46, 139, 111, 0.16);
  color: #2e8b6f;
  box-shadow: none;
}

.shop-detail-ghost {
  flex-shrink: 0;
  padding: 11px 16px;
  border-radius: 12px;
  border: 1px solid rgba(176, 138, 74, 0.36);
  background: transparent;
  color: #8a6a2e;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.16s ease;
}

.shop-detail-ghost:hover {
  background: rgba(176, 138, 74, 0.1);
}

.shop-detail-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 280px;
  color: #a89574;
  text-align: center;
  font-size: 12.5px;
  line-height: 1.8;
}

.shop-detail-empty > i {
  font-size: 38px;
  color: #cfb787;
}

/* 1024 以下：详情变成弹层，关闭按钮出现 */
@media (max-width: 1024px) {
  .shop-detail {
    width: min(480px, 92vw);
    max-height: 86vh;
    overflow-y: auto;
    border-radius: 18px;
    box-shadow: 0 24px 60px rgba(60, 40, 15, 0.28);
  }
  .shop-detail-close {
    display: inline-flex;
  }
}

/* 768 以下：底部半屏弹层 */
@media (max-width: 767px) {
  .shop-detail {
    width: 100%;
    max-height: 86vh;
    border-radius: 18px 18px 0 0;
    padding: 14px 14px calc(14px + env(safe-area-inset-bottom, 0px));
    border-left: none;
    border-right: none;
    border-bottom: none;
  }
  .shop-detail-media {
    height: 140px;
  }
  .shop-detail-name {
    font-size: 16px;
  }
  .shop-detail-empty {
    min-height: 180px;
  }
}
</style>
