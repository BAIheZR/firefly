<template>
  <div class="shop-nav">
    <div class="shop-cats" role="tablist" aria-label="商品分类">
      <button
        v-for="c in cats"
        :key="c.key"
        type="button"
        role="tab"
        class="shop-cat"
        :class="{ active: category === c.key }"
        :aria-selected="category === c.key"
        @click="emit('update:category', c.key)"
      >
        <i :class="['fa-solid', c.icon]"></i>
        <span class="shop-cat-label">{{ c.label }}</span>
        <span class="shop-cat-count">{{ c.count }}</span>
      </button>
    </div>

    <div class="shop-controls">
      <div class="shop-search">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input
          :value="search"
          type="text"
          class="shop-search-input"
          placeholder="搜点想买的，比如「蛋糕」「模型」…"
          aria-label="搜索商品"
          @input="onSearch"
        />
        <button v-if="search" type="button" class="shop-search-clear" title="清空搜索" @click="emit('update:search', '')">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="shop-sort">
        <i class="fa-solid fa-arrow-down-wide-short"></i>
        <select class="shop-sort-select" :value="sort" aria-label="排序方式" @change="onSort">
          <option value="default">默认推荐</option>
          <option value="price-asc">价格从低到高</option>
          <option value="price-desc">价格从高到低</option>
          <option value="affection-desc">好感增益优先</option>
        </select>
      </div>

      <div class="shop-view" role="group" aria-label="视图切换">
        <button
          type="button"
          class="shop-view-btn"
          :class="{ active: view === 'card' }"
          title="卡片视图"
          aria-label="卡片视图"
          @click="emit('update:view', 'card')"
        >
          <i class="fa-solid fa-table-cells-large"></i>
        </button>
        <button
          type="button"
          class="shop-view-btn"
          :class="{ active: view === 'list' }"
          title="列表视图"
          aria-label="列表视图"
          @click="emit('update:view', 'list')"
        >
          <i class="fa-solid fa-list"></i>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { shopCategoryOf } from './shopItem'

const props = defineProps({
  items: { type: Array, default: () => [] },
  category: { type: String, default: 'all' },
  search: { type: String, default: '' },
  sort: { type: String, default: 'default' },
  view: { type: String, default: 'card' },
})

const emit = defineEmits(['update:category', 'update:search', 'update:sort', 'update:view'])

// 分类完全由商品数据派生，不改数据；细分类规则见 shopItem.js 的 shopCategoryOf
const CATEGORY_META = [
  { key: 'all', label: '全部', icon: 'fa-store' },
  { key: 'snacks', label: '零食饮品', icon: 'fa-mug-hot' },
  { key: 'goods', label: '周边好物', icon: 'fa-gift' },
  { key: 'fun', label: '整活杂货', icon: 'fa-trash-can' },
  { key: 'decorations', label: '纪念装饰', icon: 'fa-gem' },
  { key: 'clothing', label: '服装', icon: 'fa-shirt' },
]

const cats = computed(() => {
  const list = props.items || []
  return CATEGORY_META.map((meta) => ({
    ...meta,
    count: meta.key === 'all' ? list.length : list.filter((it) => shopCategoryOf(it) === meta.key).length,
  }))
})

const onSearch = (e) => emit('update:search', e.target.value)
const onSort = (e) => emit('update:sort', e.target.value)
</script>

<style scoped>
.shop-nav {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
}

.shop-cats {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.shop-cat {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 11px;
  border: 1px solid rgba(176, 138, 74, 0.28);
  background: rgba(255, 253, 248, 0.72);
  color: #6b5a40;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s ease;
  white-space: nowrap;
}

.shop-cat:hover {
  border-color: rgba(176, 138, 74, 0.6);
  color: #8a6a2e;
}

.shop-cat.active {
  background: linear-gradient(145deg, #c79a55, #a5763c);
  border-color: transparent;
  color: #fff;
  box-shadow: 0 6px 16px rgba(176, 138, 74, 0.3);
}

.shop-cat-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: rgba(176, 138, 74, 0.14);
  color: #8a6a2e;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.shop-cat.active .shop-cat-count {
  background: rgba(255, 255, 255, 0.24);
  color: #fff;
}

.shop-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.shop-search {
  position: relative;
  flex: 1 1 220px;
  min-width: 160px;
  display: flex;
  align-items: center;
}

.shop-search > i {
  position: absolute;
  left: 12px;
  color: #b09a78;
  font-size: 12.5px;
  pointer-events: none;
}

.shop-search-input {
  width: 100%;
  height: 36px;
  padding: 0 34px 0 34px;
  border-radius: 10px;
  border: 1px solid rgba(176, 138, 74, 0.3);
  background: rgba(255, 253, 248, 0.88);
  color: #3a3126;
  font: inherit;
  font-size: 13px;
  outline: none;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.shop-search-input::placeholder {
  color: #b3a386;
}

.shop-search-input:focus {
  border-color: rgba(176, 138, 74, 0.72);
  box-shadow: 0 0 0 3px rgba(176, 138, 74, 0.12);
}

.shop-search-clear {
  position: absolute;
  right: 7px;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 50%;
  background: rgba(176, 138, 74, 0.14);
  color: #8a6a2e;
  font-size: 11px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.shop-search-clear:hover {
  background: rgba(176, 138, 74, 0.26);
}

.shop-sort {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px 0 12px;
  border-radius: 10px;
  border: 1px solid rgba(176, 138, 74, 0.3);
  background: rgba(255, 253, 248, 0.88);
  color: #8a7757;
  font-size: 12.5px;
  transition: border-color 0.18s ease;
}

.shop-sort:focus-within {
  border-color: rgba(176, 138, 74, 0.72);
}

.shop-sort-select {
  appearance: none;
  border: none;
  background: transparent;
  color: #5b4a33;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  padding-right: 14px;
  cursor: pointer;
  outline: none;
}

.shop-sort::after {
  content: '';
  position: absolute;
  right: 12px;
  top: 50%;
  width: 6px;
  height: 6px;
  border-right: 1.6px solid #a08a63;
  border-bottom: 1.6px solid #a08a63;
  transform: translateY(-70%) rotate(45deg);
  pointer-events: none;
}

.shop-view {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 3px;
  gap: 3px;
  border-radius: 10px;
  border: 1px solid rgba(176, 138, 74, 0.3);
  background: rgba(255, 253, 248, 0.88);
}

.shop-view-btn {
  width: 30px;
  height: 28px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: #9b8968;
  font-size: 12.5px;
  cursor: pointer;
  transition: all 0.16s ease;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.shop-view-btn:hover {
  color: #8a6a2e;
}

.shop-view-btn.active {
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  box-shadow: 0 3px 8px rgba(176, 138, 74, 0.28);
}

/* 窄屏：分类横向滚动，不换行 */
@media (max-width: 767px) {
  .shop-cats {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 2px;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  .shop-cats::-webkit-scrollbar {
    display: none;
  }
  .shop-cat {
    padding: 7px 12px;
    font-size: 12px;
  }
  .shop-search {
    flex: 1 1 100%;
  }
  .shop-sort {
    flex: 1;
    justify-content: space-between;
  }
}
</style>
