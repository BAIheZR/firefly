// 商店展示用的纯函数：图标判断、效果徽章 / 明细、折数、购买按钮状态。
// 只做「怎么显示」，不做任何存档 / 扣费逻辑 —— 价格一律走 applyShopDiscount，
// 与 inventory.buyItem 的扣费算法同源，避免「看着便宜、扣的是原价」。
import { applyShopDiscount } from '@/config/affectionUnlocks'

export const isImgIcon = (icon) => !!icon && typeof icon === 'string' && !icon.startsWith('fa')

export const isClothing = (item) => item?.category === 'clothing'
export const isDecoration = (item) => item?.category === 'item' && item?.tag === 'decorations'

// 商店细分类：只在商店展示层做归类，不改 inventory.js 的商品数据。
//  - 零食饮品：真吃喝的东西
//  - 周边好物：吧唧 / 门票 / 镭射票 / 彩妆 / 玩偶 / 星琼这类收藏向好物
//  - 整活杂货：垃圾袋 / 苏乐达瓶盖 / 垃圾桶的尊严这类玩梗杂物
//  - 纪念装饰：带永久加成的模型（由 tag === 'decorations' 直接判定）
//  - 服装：category === 'clothing'
const SNACK_IDS = [1, 7, 9, 19, 21, 22, 24, 27, 28, 29] // 蛋糕 / 咖啡 / 苏乐达 / 圣代 / 披萨 / 蜜饼 / 面包汽水 / 烤肠
const FUN_IDS = [2, 13, 23, 33, 34, 35] // 垃圾袋 / 瓶盖 / 垃圾桶的尊严 / 垃圾气泡水 / 报纸 / 红土饲料

export function shopCategoryOf(item) {
  if (!item) return 'goods'
  if (isClothing(item)) return 'clothing'
  if (isDecoration(item)) return 'decorations'
  if (SNACK_IDS.includes(item.id)) return 'snacks'
  if (FUN_IDS.includes(item.id)) return 'fun'
  return 'goods'
}

// 投喂规则（首页长按模型使用）：
//  - 'mouth'：零食饮品，必须拖到嘴边才算正常投喂
//  - 'model'：周边好物 / 整活杂货，拖到模型范围内即可给予
//  - null：服装、纪念装饰等不可投喂
export function feedRuleOf(item) {
  if (!item) return null
  if (isClothing(item) || isDecoration(item)) return null
  return shopCategoryOf(item) === 'snacks' ? 'mouth' : 'model'
}

// 卡片 / 列表行 / 详情里实际用来显示图片的地址：服装的 icon 不是图片时退回 gameImg（如「战斗服」）
export function itemDisplayIcon(item) {
  if (!item) return ''
  if (isClothing(item) && !isImgIcon(item.icon) && item.gameImg) return item.gameImg
  return item.icon || ''
}

// 折扣系数 → 折数文本：0.95 → '9.5'、0.9 → '9'、1 → '10'
export function formatZhe(discount) {
  const n = Number(discount)
  if (!Number.isFinite(n)) return '10'
  return String(Math.round(n * 100) / 10)
}

// 加成类型的中文名（短名用于徽章，全名用于详情）
const BUFF_LABELS = {
  affection: { short: '好感', full: '好感度' },
  ap: { short: '行动点', full: '行动点' },
  luck: { short: '运气', full: '运气值' },
  gold: { short: '金币', full: '金币获取' },
}

const BUFF_TONE = { affection: 'affection', ap: 'ap', luck: 'special', gold: 'special' }
const ALL_BUFF_TYPES = ['affection', 'ap', 'gold', 'luck']

const fmtSigned = (n) => `${n > 0 ? '+' : ''}${n}`

// 装饰品允许的加成类型；没写 allowedBuffTypes 的（如钟表小子）视为四种任选
function decoBuffTypes(item) {
  if (Array.isArray(item.allowedBuffTypes) && item.allowedBuffTypes.length) {
    return item.allowedBuffTypes.filter((t) => BUFF_LABELS[t])
  }
  return ALL_BUFF_TYPES.slice()
}

// 卡片 / 列表行上的效果徽章：[{ key, label, tone }]
export function effectBadges(item) {
  if (!item) return []
  if (isDecoration(item)) {
    const hasLimited = Array.isArray(item.allowedBuffTypes) && item.allowedBuffTypes.length > 0
    const types = decoBuffTypes(item)
    if (!hasLimited) {
      return [
        { key: 'perm', label: '永久加成', tone: 'special' },
        { key: 'buff-any', label: '四种加成可选', tone: 'special' },
      ]
    }
    return [
      { key: 'perm', label: '永久加成', tone: 'special' },
      ...types.map((t) => ({
        key: `buff-${t}`,
        label: `${BUFF_LABELS[t].short}随机加成`,
        tone: BUFF_TONE[t] || 'special',
      })),
    ]
  }
  if (isClothing(item)) {
    return [{ key: 'cloth', label: '主页服装', tone: 'owned' }]
  }
  const out = []
  const pushStat = (key, label, value, tone) => {
    if (Array.isArray(value)) {
      const lo = Math.min(value[0], value[1])
      const hi = Math.max(value[0], value[1])
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) return
      out.push({ key, label: `${label} ${fmtSigned(lo)}~${fmtSigned(hi)}`, tone: 'special' })
    } else if (typeof value === 'number' && value !== 0) {
      out.push({ key, label: `${fmtSigned(value)} ${label}`, tone })
    }
  }
  pushStat('aff', '好感', item.affection, 'affection')
  pushStat('ap', '行动点', item.actionPoint, 'ap')
  return out
}

// 详情面板的效果明细：[{ icon, text, tone }]
export function effectDetails(item) {
  if (!item) return []
  if (isDecoration(item)) {
    const hasLimited = Array.isArray(item.allowedBuffTypes) && item.allowedBuffTypes.length > 0
    const out = [{ icon: 'fa-solid fa-cube', text: '永久加成：拥有后长期生效', tone: 'special' }]
    if (!hasLimited) {
      out.push({ icon: 'fa-solid fa-arrow-trend-up', text: '可从好感度 / 行动点 / 金币获取 / 运气值中任选一种加成', tone: 'affection' })
    } else {
      for (const t of decoBuffTypes(item)) {
        out.push({
          icon: t === 'affection' ? 'fa-solid fa-heart' : t === 'ap' ? 'fa-solid fa-bolt' : 'fa-solid fa-dice',
          text: `${BUFF_LABELS[t].full}随机加成`,
          tone: BUFF_TONE[t] || 'special',
        })
      }
    }
    return out
  }
  if (isClothing(item)) {
    return [
      { icon: 'fa-solid fa-shirt', text: '主页服装，拥有后可直接穿戴到主页', tone: 'owned' },
    ]
  }
  const out = []
  const pushStat = (value, name, tone, icon) => {
    if (Array.isArray(value)) {
      const lo = Math.min(value[0], value[1])
      const hi = Math.max(value[0], value[1])
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) return
      out.push({ icon, text: `${name} 随机 ${fmtSigned(lo)} ~ ${fmtSigned(hi)}`, tone: 'special' })
    } else if (typeof value === 'number' && value !== 0) {
      out.push({ icon, text: `${name} ${fmtSigned(value)}`, tone })
    }
  }
  pushStat(item.affection, '好感度', 'affection', 'fa-solid fa-heart')
  pushStat(item.actionPoint, '行动点', 'ap', 'fa-solid fa-bolt')
  if (!out.length) out.push({ icon: 'fa-solid fa-circle-info', text: '使用后生效', tone: 'special' })
  return out
}

// 卡片 / 列表行上「购买」按钮的状态
// 返回 { text, disabled, mode }，mode: buy | equip | equipped | insufficient
export function buyButtonState(item, { gold, unitPrice, owned, equipped }) {
  if (isClothing(item)) {
    if (owned > 0) {
      return equipped
        ? { text: '穿戴中', disabled: true, mode: 'equipped' }
        : { text: '立即穿戴', disabled: false, mode: 'equip' }
    }
    if (gold < unitPrice) {
      return { text: `还差 ${unitPrice - gold} 金币`, disabled: true, mode: 'insufficient' }
    }
    return { text: '购买', disabled: false, mode: 'buy' }
  }
  if (gold < unitPrice) {
    return { text: `还差 ${unitPrice - gold} 金币`, disabled: true, mode: 'insufficient' }
  }
  return { text: '购买', disabled: false, mode: 'buy' }
}

// 好感增益排序分：数组取上限，服装 / 装饰品记 0
export function affectionScore(item) {
  if (!item || isClothing(item) || isDecoration(item)) return 0
  if (Array.isArray(item.affection)) return Math.max(item.affection[0] || 0, item.affection[1] || 0)
  return typeof item.affection === 'number' ? item.affection : 0
}

export const itemUnitPrice = (item, affection) => applyShopDiscount(item?.price || 0, affection)
