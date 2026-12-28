<template>
  <div class="warehouse-page" :class="{ embedded }">
    <div class="warehouse-container">
      <header class="wh-header" :class="{ compact: embedded }">
        <template v-if="!embedded">
          <button class="wh-back" title="返回主页" @click="goBack">
            <i class="fa-solid fa-arrow-left"></i>
            <span>返回</span>
          </button>
          <div class="wh-brand">
            <div class="wh-title">仓库</div>
            <div class="wh-sub">买回来的宝贝都在这里</div>
          </div>
          <div class="wh-gold" title="金币">
            <i class="fa-solid fa-coins"></i>
            <span>{{ goldStore.currentGold }}</span>
          </div>
        </template>

        <div class="wh-summary">
          <span class="wh-sum-item">
            <i class="fa-solid fa-boxes-stacked"></i>
            已持有 {{ totalCount }} 件 · {{ ownedKinds }} 种
          </span>
          <span class="wh-sum-item">
            <i class="fa-solid fa-coins"></i>
            可回收 {{ totalResale }} 金币
          </span>
        </div>
      </header>

      <ShopCategoryNav
        :items="ownedItems"
        :category="category"
        :search="search"
        :sort="sort"
        :view="view"
        @update:category="category = $event"
        @update:search="search = $event"
        @update:sort="sort = $event"
        @update:view="view = $event"
      />

      <div class="wh-layout">
        <section class="wh-main">
          <div v-if="!filtered.length" class="wh-empty">
            <i class="fa-regular fa-folder-open"></i>
            <p v-if="!ownedItems.length">仓库空空如也，先去商店逛逛吧</p>
            <p v-else>这个分类里暂时没有东西</p>
            <button v-if="!ownedItems.length" type="button" class="wh-empty-btn" @click="goShop">去商店</button>
            <button v-else type="button" class="wh-empty-btn" @click="resetFilter">看看全部</button>
          </div>

          <!-- 卡片视图 -->
          <div v-else-if="view === 'card'" class="wh-card-grid">
            <article
              v-for="it in filtered"
              :key="it.id"
              class="wh-card"
              :class="{ selected: selectedId === it.id }"
              tabindex="0"
              @click="onSelect(it)"
              @keydown.enter.self.prevent="onSelect(it)"
            >
              <div class="wh-card-media">
                <img v-if="isImgIcon(itemDisplayIcon(it))" :src="itemDisplayIcon(it)" :alt="it.name" class="wh-card-img" />
                <i v-else :class="itemDisplayIcon(it) || 'fa-solid fa-box'" class="wh-card-fallback"></i>
                <span class="wh-card-count">{{ isClothing(it) ? '已拥有' : `×${it.count}` }}</span>
                <span v-if="isEquipped(it)" class="wh-card-equip">穿戴中</span>
              </div>
              <div class="wh-card-body">
                <h3 class="wh-card-name" :title="it.name">{{ it.name }}</h3>
                <p class="wh-card-desc" :title="it.desc">{{ it.desc }}</p>
                <div class="wh-card-badges">
                  <span v-for="b in effectBadges(it)" :key="b.key" class="wh-badge" :class="'tone-' + b.tone">{{ b.label }}</span>
                </div>
                <div class="wh-card-foot">
                  <div v-if="!isClothing(it)" class="wh-card-resale">
                    <i class="fa-solid fa-coins"></i>
                    <span class="wh-resale-num">+{{ sellPriceOf(it) }}</span>
                  </div>
                  <div v-else class="wh-card-resale muted">不可出售</div>
                  <div class="wh-card-actions">
                    <template v-if="isClothing(it)">
                      <button v-if="isEquipped(it)" type="button" class="wh-btn ghost" disabled>穿戴中</button>
                      <button v-else type="button" class="wh-btn equip" @click.stop="handleWear(it)">穿戴</button>
                    </template>
                    <template v-else>
                      <button type="button" class="wh-btn ghost" @click.stop="handleSell(it)">出售</button>
                      <button type="button" class="wh-btn primary" @click.stop="handleUse(it)">使用</button>
                    </template>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <!-- 列表视图 -->
          <div v-else class="wh-list">
            <article
              v-for="it in filtered"
              :key="it.id"
              class="wh-row"
              :class="{ selected: selectedId === it.id }"
              tabindex="0"
              @click="onSelect(it)"
              @keydown.enter.self.prevent="onSelect(it)"
            >
              <div class="wh-row-media">
                <img v-if="isImgIcon(itemDisplayIcon(it))" :src="itemDisplayIcon(it)" :alt="it.name" class="wh-row-img" />
                <i v-else :class="itemDisplayIcon(it) || 'fa-solid fa-box'" class="wh-row-fallback"></i>
              </div>
              <div class="wh-row-info">
                <div class="wh-row-titleline">
                  <span class="wh-row-name">{{ it.name }}</span>
                  <span class="wh-row-count">{{ isClothing(it) ? '已拥有' : `×${it.count}` }}</span>
                  <span v-if="isEquipped(it)" class="wh-row-equip">穿戴中</span>
                </div>
                <div class="wh-row-desc">{{ it.desc }}</div>
                <div class="wh-row-badges">
                  <span v-for="b in effectBadges(it)" :key="b.key" class="wh-badge" :class="'tone-' + b.tone">{{ b.label }}</span>
                </div>
              </div>
              <div v-if="!isClothing(it)" class="wh-row-resale">
                <span class="wh-resale-label">可回收</span>
                <span class="wh-resale-num"><i class="fa-solid fa-coins"></i> +{{ sellPriceOf(it) }}</span>
              </div>
              <div v-else class="wh-row-resale muted">不可出售</div>
              <div class="wh-row-actions">
                <template v-if="isClothing(it)">
                  <button v-if="isEquipped(it)" type="button" class="wh-btn ghost" disabled>穿戴中</button>
                  <button v-else type="button" class="wh-btn equip" @click.stop="handleWear(it)">穿戴</button>
                </template>
                <template v-else>
                  <button type="button" class="wh-btn ghost" @click.stop="handleSell(it)">出售</button>
                  <button type="button" class="wh-btn primary" @click.stop="handleUse(it)">使用</button>
                </template>
              </div>
            </article>
          </div>
        </section>

        <div v-if="detailOpen" class="wh-detail-backdrop" @click="closeDetail"></div>
        <div class="wh-detail-col" :class="{ open: detailOpen }">
          <aside class="wh-detail" :class="{ empty: !selectedItem }">
            <template v-if="selectedItem">
              <button type="button" class="wh-detail-close" title="关闭" aria-label="关闭详情" @click="closeDetail">
                <i class="fa-solid fa-xmark"></i>
              </button>

              <div class="wh-detail-media">
                <img v-if="isImgIcon(itemDisplayIcon(selectedItem))" :src="itemDisplayIcon(selectedItem)" :alt="selectedItem.name" />
                <i v-else :class="itemDisplayIcon(selectedItem) || 'fa-solid fa-box'"></i>
              </div>

              <div class="wh-detail-head">
                <span class="wh-detail-kicker">{{ detailKicker }}</span>
                <h2 class="wh-detail-name">{{ selectedItem.name }}</h2>
                <p class="wh-detail-desc">{{ selectedItem.desc }}</p>
              </div>

              <div class="wh-detail-section">
                <div class="wh-detail-label"><i class="fa-solid fa-wand-magic-sparkles"></i><span>效果</span></div>
                <ul class="wh-detail-effects">
                  <li v-for="(e, i) in effectDetails(selectedItem)" :key="i" class="wh-effect" :class="'tone-' + e.tone">
                    <i :class="e.icon"></i>
                    <span>{{ e.text }}</span>
                  </li>
                </ul>
              </div>

              <div class="wh-detail-section wh-detail-infobox">
                <div class="wh-info-row">
                  <span>持有数量</span>
                  <span class="wh-info-val">×{{ selectedItem.count }}</span>
                </div>
                <template v-if="!isClothing(selectedItem)">
                  <div class="wh-info-row">
                    <span>出售单价</span>
                    <span class="wh-info-val gold">+{{ sellPriceOf(selectedItem) }} 金币</span>
                  </div>
                  <div class="wh-info-row total">
                    <span>全部出售可得</span>
                    <span class="wh-info-val gold">{{ sellPriceOf(selectedItem) * selectedItem.count }} 金币</span>
                  </div>
                </template>
                <div v-else class="wh-info-row">
                  <span>穿戴状态</span>
                  <span class="wh-info-val" :class="{ green: isEquipped(selectedItem) }">{{ isEquipped(selectedItem) ? '正在穿戴' : '未穿戴' }}</span>
                </div>
              </div>

              <p v-if="!isClothing(selectedItem)" class="wh-detail-tip">出售按原价的一半回收；使用会消耗 1 个并立即生效。</p>

              <div class="wh-detail-actions">
                <template v-if="isClothing(selectedItem)">
                  <button v-if="isEquipped(selectedItem)" type="button" class="wh-detail-btn equip" disabled>穿戴中</button>
                  <button v-else type="button" class="wh-detail-btn equip" @click="handleWear(selectedItem)">立即穿戴</button>
                  <button v-if="isEquipped(selectedItem)" type="button" class="wh-detail-btn ghost" @click="handleUnequip">脱下</button>
                </template>
                <template v-else>
                  <button type="button" class="wh-detail-btn ghost" @click="handleSell(selectedItem)">出售 +{{ sellPriceOf(selectedItem) }} 金币</button>
                  <button type="button" class="wh-detail-btn primary" @click="handleUse(selectedItem)">使用 1 个</button>
                </template>
              </div>
            </template>

            <div v-else class="wh-detail-empty">
              <i class="fa-solid fa-box-open"></i>
              <p>选择一件藏品<br />这儿会显示详情与操作</p>
            </div>
          </aside>
        </div>
      </div>
    </div>

    <!-- 出售确认框 -->
    <ConfirmDialog
      v-model="showConfirm"
      title="出售确认"
      :message="sellMessage"
      confirm-text="出售"
      @confirm="confirmSell"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import ShopCategoryNav from '@/components/shop/ShopCategoryNav.vue'
import { useInventoryStore } from '@/config/inventory'
import { useGoldStore } from '@/config/gold'
import { goBackOrHome } from '@/utils/nav'
import {
  isClothing,
  isDecoration,
  isImgIcon,
  effectBadges,
  effectDetails,
  shopCategoryOf,
  itemDisplayIcon,
  affectionScore,
} from '@/components/shop/shopItem'

const router = useRouter()
const route = useRoute()
// 作为「背包」的子页嵌入时，隐藏自己的返回键与标题（由 Bag.vue 提供外壳）
const embedded = computed(() => route.path.startsWith('/bag'))
const store = useInventoryStore()
const goldStore = useGoldStore()

// 出售单价（半价，与 inventory.sellItem 的计算口径保持一致）
const sellPriceOf = (item) => Math.floor((item?.price || 0) * 0.5)
const isEquipped = (item) => isClothing(item) && store.equippedClothingId === item.id

const goBack = () => goBackOrHome(router)
const goShop = () => router.push('/bag/shop')

// 仓库数据：已拥有的全部物品（附带 count）
const ownedItems = computed(() => store.allWarehouseItems)

const totalCount = computed(() => ownedItems.value.reduce((sum, it) => sum + (it.count || 0), 0))
const ownedKinds = computed(() => ownedItems.value.length)
const totalResale = computed(() =>
  ownedItems.value
    .filter((it) => !isClothing(it))
    .reduce((sum, it) => sum + sellPriceOf(it) * (it.count || 0), 0)
)

const category = ref('all')
const search = ref('')
const sort = ref('default')
const view = ref('card')

const filtered = computed(() => {
  const kw = search.value.trim().toLowerCase()
  let list = ownedItems.value.filter((it) => {
    if (category.value !== 'all' && shopCategoryOf(it) !== category.value) return false
    if (kw) {
      const hay = `${it.name || ''} ${it.desc || ''}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
  if (sort.value === 'price-asc') list = [...list].sort((a, b) => sellPriceOf(a) - sellPriceOf(b))
  else if (sort.value === 'price-desc') list = [...list].sort((a, b) => sellPriceOf(b) - sellPriceOf(a))
  else if (sort.value === 'affection-desc') list = [...list].sort((a, b) => affectionScore(b) - affectionScore(a))
  return list
})

const selectedId = ref(null)
const detailOpen = ref(false)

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

const selectedItem = computed(() => filtered.value.find((it) => it.id === selectedId.value) || filtered.value[0] || null)

const detailKicker = computed(() => {
  const it = selectedItem.value
  if (!it) return ''
  if (isClothing(it)) return '主页服装'
  if (isDecoration(it)) return '纪念装饰 · 永久加成'
  return '好物'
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

const handleUse = (item) => {
  const ok = store.useItem(item.id)
  if (ok) {
    ElMessage.success(`使用了「${item.name}」${item.decs2 ? '：' + item.decs2 : ''}`)
  }
}

const showConfirm = ref(false)
const confirmItem = ref(null)

const sellMessage = computed(() => {
  const it = confirmItem.value
  if (!it) return '确定出售此物品？'
  return `确定出售 1 个「${it.name}」？可获得 ${sellPriceOf(it)} 金币`
})

const handleSell = (item) => {
  confirmItem.value = item
  showConfirm.value = true
}

const confirmSell = () => {
  const it = confirmItem.value
  if (!it) return
  const ok = store.sellItem(it.id)
  if (ok) {
    ElMessage.success(`出售「${it.name}」获得 ${sellPriceOf(it)} 金币`)
  }
  confirmItem.value = null
}

const handleWear = (item) => {
  const res = store.equipClothing(item.id)
  if (res.success) ElMessage.success(res.msg)
  else ElMessage.warning(res.msg || '穿戴失败')
}

const handleUnequip = () => {
  store.unequipClothing()
  ElMessage.info('已脱下服装')
}
</script>

<style scoped src="@/assets/styles/warehouse.css"></style>
