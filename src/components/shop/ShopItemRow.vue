<template>
  <article
    class="shop-row"
    :class="{ selected, 'is-clothing': clothing }"
    tabindex="0"
    @click="emit('select', item)"
    @keydown.enter.self.prevent="emit('select', item)"
  >
    <div class="shop-row-media">
      <img v-if="img" :src="displayIcon" :alt="item.name" class="shop-row-img" />
      <i v-else :class="displayIcon || 'fa-solid fa-box'" class="shop-row-fallback"></i>
    </div>

    <div class="shop-row-info">
      <div class="shop-row-titleline">
        <span class="shop-row-name">{{ item.name }}</span>
        <span v-if="clothing && owned > 0" class="shop-row-owned" :class="{ equip: equipped }">
          {{ equipped ? '穿戴中' : '已拥有' }}
        </span>
        <span v-else-if="!clothing && owned > 0" class="shop-row-owned">持有 ×{{ owned }}</span>
      </div>
      <div class="shop-row-desc">{{ item.desc }}</div>
      <div v-if="badges.length" class="shop-row-badges">
        <span v-for="b in badges" :key="b.key" class="shop-badge" :class="'tone-' + b.tone">{{ b.label }}</span>
      </div>
    </div>

    <div class="shop-row-price">
      <div class="shop-row-price-line">
        <i class="fa-solid fa-coins"></i>
        <span class="price-now">{{ unitPrice }}</span>
      </div>
      <div v-if="hasDiscount" class="shop-row-price-sub">
        <span class="price-was">{{ item.price }}</span>
        <span class="price-off">{{ zhe }}折</span>
      </div>
    </div>

    <button
      type="button"
      class="shop-row-buy"
      :class="'mode-' + state.mode"
      :disabled="state.disabled"
      @click.stop="onBuy"
    >
      {{ state.text }}
    </button>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useInventoryStore } from '@/config/inventory'
import { useGoldStore } from '@/config/gold'
import { getShopDiscount } from '@/config/affectionUnlocks'
import {
  isClothing,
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
const owned = computed(() => store.inventory[props.item.id] || 0)
const equipped = computed(() => clothing.value && store.equippedClothingId === props.item.id)
const unitPrice = computed(() => itemUnitPrice(props.item, props.affection))
const hasDiscount = computed(() => unitPrice.value < (props.item.price || 0))
const zhe = computed(() => formatZhe(getShopDiscount(props.affection)))
const badges = computed(() => effectBadges(props.item).slice(0, 4))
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
.shop-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 14px;
  border: 1px solid rgba(176, 138, 74, 0.24);
  background: #fbf7ee;
  box-shadow: 0 3px 10px rgba(120, 95, 60, 0.06);
  cursor: pointer;
  outline: none;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}

.shop-row:hover {
  border-color: rgba(176, 138, 74, 0.58);
  box-shadow: 0 8px 18px rgba(120, 95, 60, 0.12);
}

.shop-row:focus-visible {
  border-color: rgba(176, 138, 74, 0.75);
  box-shadow: 0 0 0 3px rgba(176, 138, 74, 0.18);
}

.shop-row.selected {
  border-color: #b08a4a;
  box-shadow: 0 0 0 2px rgba(176, 138, 74, 0.32), 0 8px 20px rgba(120, 95, 60, 0.14);
}

.shop-row-media {
  flex-shrink: 0;
  width: 62px;
  height: 62px;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  background: radial-gradient(circle at 50% 38%, #fffdf8 0%, #f6efe1 72%, #f1e8d6 100%);
  border: 1px solid rgba(176, 138, 74, 0.16);
  overflow: hidden;
}

.shop-row-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.shop-row-fallback {
  font-size: 24px;
  color: #c7a877;
}

.shop-row-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.shop-row-titleline {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.shop-row-name {
  font-size: 13.5px;
  font-weight: 700;
  color: #3a3126;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shop-row-owned {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(46, 139, 111, 0.13);
  color: #2e8b6f;
  font-size: 10.5px;
  font-weight: 700;
}

.shop-row-owned.equip {
  background: rgba(176, 138, 74, 0.16);
  color: #8a5f22;
}

.shop-row-desc {
  font-size: 11.5px;
  line-height: 1.5;
  color: #8a7757;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shop-row-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 1px;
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

.shop-row-price {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  min-width: 74px;
}

.shop-row-price-line {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  color: #b08a4a;
  font-size: 11px;
}

.price-now {
  font-size: 15px;
  font-weight: 800;
  color: #9a6f2c;
  font-variant-numeric: tabular-nums;
}

.shop-row-price-sub {
  display: inline-flex;
  align-items: center;
  gap: 4px;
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

.shop-row-buy {
  flex-shrink: 0;
  padding: 7px 14px;
  border-radius: 9px;
  border: none;
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 0.16s ease;
}

.shop-row-buy:hover:not(:disabled) {
  filter: brightness(0.94);
}

.shop-row-buy:disabled {
  cursor: not-allowed;
}

.shop-row-buy.mode-insufficient {
  background: transparent;
  border: 1px solid rgba(176, 138, 74, 0.32);
  color: #9b8968;
  font-weight: 600;
  font-size: 11px;
}

.shop-row-buy.mode-equip {
  background: linear-gradient(145deg, #3fa98a, #2e8b6f);
}

.shop-row-buy.mode-equipped {
  background: rgba(46, 139, 111, 0.14);
  color: #2e8b6f;
  border: 1px solid rgba(46, 139, 111, 0.32);
}

@media (max-width: 767px) {
  .shop-row {
    gap: 9px;
    padding: 8px 9px;
    border-radius: 12px;
    flex-wrap: wrap;
  }
  .shop-row-media {
    width: 50px;
    height: 50px;
    border-radius: 9px;
  }
  .shop-row-name {
    font-size: 12.5px;
  }
  .shop-row-desc {
    font-size: 11px;
  }
  .shop-row-badges {
    display: none;
  }
  .shop-row-price {
    min-width: 0;
  }
  .shop-row-buy {
    padding: 6px 10px;
    font-size: 11px;
  }
  .shop-row-buy.mode-insufficient {
    font-size: 10px;
    padding: 6px 8px;
  }
}
</style>
