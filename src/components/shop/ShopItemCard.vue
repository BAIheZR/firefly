<template>
  <article
    class="shop-card"
    :class="{ selected, 'is-clothing': clothing, 'is-decoration': decoration }"
    tabindex="0"
    @click="emit('select', item)"
    @keydown.enter.self.prevent="emit('select', item)"
  >
    <div class="shop-card-media">
      <img v-if="img" :src="displayIcon" :alt="item.name" class="shop-card-img" />
      <i v-else :class="displayIcon || 'fa-solid fa-box'" class="shop-card-fallback"></i>

      <!-- 角标：服装显示拥有 / 穿戴状态，其余物品显示持有数量 -->
      <span v-if="clothing && owned > 0" class="shop-card-owned" :class="{ equip: equipped }">
        {{ equipped ? '穿戴中' : '已拥有' }}
      </span>
      <span v-else-if="!clothing && owned > 0" class="shop-card-owned">持有 ×{{ owned }}</span>
    </div>

    <div class="shop-card-body">
      <h3 class="shop-card-name" :title="item.name">{{ item.name }}</h3>
      <p class="shop-card-desc" :title="item.desc">{{ item.desc }}</p>

      <div v-if="badges.length" class="shop-card-badges">
        <span v-for="b in badges" :key="b.key" class="shop-badge" :class="'tone-' + b.tone">{{ b.label }}</span>
      </div>

      <div class="shop-card-foot">
        <div class="shop-card-price" :title="hasDiscount ? `原价 ${item.price}` : ''">
          <i class="fa-solid fa-coins"></i>
          <span class="price-now">{{ unitPrice }}</span>
          <span v-if="hasDiscount" class="price-was">{{ item.price }}</span>
          <span v-if="hasDiscount" class="price-off">{{ zhe }}折</span>
        </div>
        <button
          type="button"
          class="shop-card-buy"
          :class="'mode-' + state.mode"
          :disabled="state.disabled"
          @click.stop="onBuy"
        >
          {{ state.text }}
        </button>
      </div>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useInventoryStore } from '@/config/inventory'
import { useGoldStore } from '@/config/gold'
import { getShopDiscount } from '@/config/affectionUnlocks'
import {
  isClothing,
  isDecoration,
  isImgIcon,
  effectBadges,
  buyButtonState,
  formatZhe,
  itemUnitPrice,
  itemDisplayIcon,
} from './shopItem'

const props = defineProps({
  item: { type: Object, required: true },
  affection: { type: Number, default: 0 },
  selected: { type: Boolean, default: false },
})

const emit = defineEmits(['select', 'buy'])

const store = useInventoryStore()
const goldStore = useGoldStore()

const displayIcon = computed(() => itemDisplayIcon(props.item))
const img = computed(() => isImgIcon(displayIcon.value))
const clothing = computed(() => isClothing(props.item))
const decoration = computed(() => isDecoration(props.item))
const owned = computed(() => store.inventory[props.item.id] || 0)
const equipped = computed(() => clothing.value && store.equippedClothingId === props.item.id)
const unitPrice = computed(() => itemUnitPrice(props.item, props.affection))
const hasDiscount = computed(() => unitPrice.value < (props.item.price || 0))
const zhe = computed(() => formatZhe(getShopDiscount(props.affection)))
const badges = computed(() => effectBadges(props.item))
const state = computed(() =>
  buyButtonState(props.item, {
    gold: goldStore.currentGold,
    unitPrice: unitPrice.value,
    owned: owned.value,
    equipped: equipped.value,
  })
)

const onBuy = () => emit('buy', props.item)
</script>

<style scoped>
.shop-card {
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  border: 1px solid rgba(176, 138, 74, 0.26);
  background: #fbf7ee;
  box-shadow: 0 4px 14px rgba(120, 95, 60, 0.08);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
  outline: none;
}

.shop-card:hover {
  transform: translateY(-2px);
  border-color: rgba(176, 138, 74, 0.58);
  box-shadow: 0 10px 22px rgba(120, 95, 60, 0.14);
}

.shop-card:focus-visible {
  border-color: rgba(176, 138, 74, 0.75);
  box-shadow: 0 0 0 3px rgba(176, 138, 74, 0.18);
}

.shop-card.selected {
  border-color: #b08a4a;
  box-shadow: 0 0 0 2px rgba(176, 138, 74, 0.35), 0 10px 24px rgba(120, 95, 60, 0.16);
}

.shop-card-media {
  position: relative;
  height: 150px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background: radial-gradient(circle at 50% 38%, #fffdf8 0%, #f6efe1 72%, #f1e8d6 100%);
  border-bottom: 1px solid rgba(176, 138, 74, 0.16);
  overflow: hidden;
}

.shop-card-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  transition: transform 0.22s ease;
}

.shop-card:hover .shop-card-img {
  transform: scale(1.04);
}

.shop-card-fallback {
  font-size: 44px;
  color: #c7a877;
}

.shop-card-owned {
  position: absolute;
  top: 8px;
  right: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(46, 139, 111, 0.92);
  color: #fff;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.3px;
  box-shadow: 0 3px 8px rgba(46, 139, 111, 0.25);
}

.shop-card-owned.equip {
  background: linear-gradient(145deg, #c79a55, #a5763c);
  box-shadow: 0 3px 8px rgba(176, 138, 74, 0.3);
}

.shop-card-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px 12px;
  min-width: 0;
}

.shop-card-name {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: #3a3126;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shop-card-desc {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: #8a7757;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shop-card-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 18px;
}

.shop-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.65;
  white-space: nowrap;
}

.shop-badge.tone-affection {
  color: #d1668c;
  background: rgba(209, 102, 140, 0.12);
}

.shop-badge.tone-ap {
  color: #c98a2e;
  background: rgba(201, 138, 46, 0.14);
}

.shop-badge.tone-special {
  color: #8a6fc9;
  background: rgba(138, 111, 201, 0.13);
}

.shop-badge.tone-owned {
  color: #2e8b6f;
  background: rgba(46, 139, 111, 0.13);
}

.shop-card-foot {
  margin-top: auto;
  padding-top: 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.shop-card-price {
  display: inline-flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
  color: #b08a4a;
  font-size: 12px;
}

.shop-card-price .fa-coins {
  font-size: 11px;
}

.price-now {
  font-size: 15px;
  font-weight: 800;
  color: #9a6f2c;
  font-variant-numeric: tabular-nums;
}

.price-was {
  font-size: 11px;
  color: #b3a386;
  text-decoration: line-through;
  font-variant-numeric: tabular-nums;
}

.price-off {
  padding: 0 4px;
  border-radius: 5px;
  background: rgba(209, 102, 140, 0.12);
  color: #c2577e;
  font-size: 10px;
  font-weight: 700;
}

.shop-card-buy {
  flex-shrink: 0;
  padding: 6px 12px;
  border-radius: 9px;
  border: none;
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 0.16s ease, opacity 0.16s ease;
}

.shop-card-buy:hover:not(:disabled) {
  filter: brightness(0.94);
}

.shop-card-buy:disabled {
  cursor: not-allowed;
}

.shop-card-buy.mode-insufficient {
  background: transparent;
  border: 1px solid rgba(176, 138, 74, 0.32);
  color: #9b8968;
  font-weight: 600;
  font-size: 11px;
}

.shop-card-buy.mode-equip {
  background: linear-gradient(145deg, #3fa98a, #2e8b6f);
}

.shop-card-buy.mode-equipped {
  background: rgba(46, 139, 111, 0.14);
  color: #2e8b6f;
  border: 1px solid rgba(46, 139, 111, 0.32);
}

@media (max-width: 1024px) {
  .shop-card-media {
    height: 140px;
  }
}

@media (max-width: 767px) {
  .shop-card {
    border-radius: 14px;
  }
  .shop-card-media {
    height: 116px;
    padding: 8px;
  }
  .shop-card-body {
    padding: 8px 9px 10px;
    gap: 5px;
  }
  .shop-card-name {
    font-size: 12.5px;
  }
  .shop-card-desc {
    font-size: 11px;
  }
  .price-now {
    font-size: 13.5px;
  }
  .shop-card-buy {
    padding: 5px 9px;
    font-size: 11px;
  }
  .shop-card-buy.mode-insufficient {
    font-size: 10px;
    padding: 5px 7px;
  }
}
</style>
