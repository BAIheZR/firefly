<template>
  <div class="shop-page" :class="{ embedded }">
    <div class="shop-container">
      <ShopHeader :embedded="embedded" />

      <ShopCategoryNav
        :items="allItems"
        :category="category"
        :search="search"
        :sort="sort"
        :view="view"
        @update:category="category = $event"
        @update:search="search = $event"
        @update:sort="sort = $event"
        @update:view="view = $event"
      />

      <div class="shop-layout">
        <section class="shop-main">
          <div v-if="!filtered.length" class="shop-empty">
            <i class="fa-solid fa-box-open"></i>
            <p v-if="search.trim()">没找到和「{{ search.trim() }}」有关的东西</p>
            <p v-else>这个分类暂时空空如也</p>
            <button type="button" class="shop-empty-btn" @click="resetFilter">看看全部商品</button>
          </div>

          <div v-else-if="view === 'card'" class="shop-card-grid">
            <ShopItemCard
              v-for="it in filtered"
              :key="it.id"
              :item="it"
              :affection="store.affection"
              :selected="selectedId === it.id"
              @select="onSelect"
              @buy="onQuickBuy"
            />
          </div>

          <div v-else class="shop-list">
            <ShopItemRow
              v-for="it in filtered"
              :key="it.id"
              :item="it"
              :affection="store.affection"
              :selected="selectedId === it.id"
              @select="onSelect"
              @buy="onQuickBuy"
            />
          </div>
        </section>

        <div v-if="detailOpen" class="shop-detail-backdrop" @click="closeDetail"></div>
        <div class="shop-detail-col" :class="{ open: detailOpen }">
          <ShopItemDetail :item="selectedItem" :affection="store.affection" @close="closeDetail" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useInventoryStore } from '@/config/inventory'
import { useGoldStore } from '@/config/gold'
import { applyShopDiscount } from '@/config/affectionUnlocks'
import { ElMessage } from 'element-plus'
import ShopHeader from '@/components/shop/ShopHeader.vue'
import ShopCategoryNav from '@/components/shop/ShopCategoryNav.vue'
import ShopItemCard from '@/components/shop/ShopItemCard.vue'
import ShopItemRow from '@/components/shop/ShopItemRow.vue'
import ShopItemDetail from '@/components/shop/ShopItemDetail.vue'
import { isClothing, shopCategoryOf, affectionScore } from '@/components/shop/shopItem'

const route = useRoute()
// 作为「背包」的子页嵌入时，隐藏自己的返回键与标题（由 Bag.vue 提供外壳）
const embedded = computed(() => route.path.startsWith('/bag'))

const store = useInventoryStore()
const goldStore = useGoldStore()

// 商品数据仍来自 inventory store（物品在前、服装在后），这里不改数据只做展示派生
const allItems = computed(() => [...store.shopItems('item'), ...store.shopItems('clothing')])

const category = ref('all')
const search = ref('')
const sort = ref('default')
const view = ref('card')

// 分类 / 搜索 / 排序全部在前端派生
const filtered = computed(() => {
  const kw = search.value.trim().toLowerCase()
  let list = allItems.value.filter((it) => {
    if (category.value !== 'all' && shopCategoryOf(it) !== category.value) return false
    if (kw) {
      const hay = `${it.name || ''} ${it.desc || ''}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
  const priceOf = (it) => applyShopDiscount(it.price || 0, store.affection)
  if (sort.value === 'price-asc') list = [...list].sort((a, b) => priceOf(a) - priceOf(b))
  else if (sort.value === 'price-desc') list = [...list].sort((a, b) => priceOf(b) - priceOf(a))
  else if (sort.value === 'affection-desc') list = [...list].sort((a, b) => affectionScore(b) - affectionScore(a))
  return list
})

const selectedId = ref(null)
const detailOpen = ref(false)

// 选中项若被筛选 / 搜索过滤掉了，自动落到当前列表第一件
watch(
  filtered,
  (list) => {
    if (!list.length) return
    if (!list.some((it) => it.id === selectedId.value)) {
      selectedId.value = list[0].id
    }
  },
  { immediate: true }
)

const selectedItem = computed(() => {
  const inList = filtered.value.find((it) => it.id === selectedId.value)
  if (inList) return inList
  return filtered.value[0] || null
})

const onSelect = (item) => {
  selectedId.value = item.id
  detailOpen.value = true
}

const closeDetail = () => {
  detailOpen.value = false
}

const resetFilter = () => {
  category.value = 'all'
  search.value = ''
  sort.value = 'default'
}

// 卡片 / 列表上的快捷购买：服装已拥有则穿戴，否则直接买 1 件并轻提示
const onQuickBuy = (item) => {
  selectedId.value = item.id

  if (isClothing(item)) {
    const owned = (store.inventory[item.id] || 0) > 0
    if (owned) {
      if (store.equippedClothingId === item.id) {
        ElMessage.info(`已经在穿「${item.name}」啦`)
        return
      }
      const res = store.equipClothing(item.id)
      if (res.success) ElMessage.success(res.msg)
      else ElMessage.warning(res.msg || '穿戴失败')
      return
    }
  }

  const price = applyShopDiscount(item.price || 0, store.affection)
  if (goldStore.currentGold < price) {
    ElMessage.warning(`金币不足，还差 ${price - goldStore.currentGold} 金币`)
    return
  }
  // buyItem 内部已按同一折扣扣费、写任务统计，失败会自己 alert，这里只负责成功提示
  const ok = store.buyItem(item.id, 1)
  if (ok) ElMessage.success(`已购买「${item.name}」`)
}
</script>

<style scoped src="@/assets/styles/shop.css"></style>
