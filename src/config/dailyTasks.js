import { defineStore } from 'pinia'
import { useTasksStore } from './tasks'
import { useGoldStore } from './gold'

// 每日任务池（共 100 个，全部「当天完成」，0 点换批）
// =========================================================
// 原则：每日任务不是长期任务，所有目标都必须当天能完成。
// 进度追踪：复用 tasksStore.stats 的累计统计，按「当日增量」计算：
//   todayProgress = 当前累计值 - 当天 0 点时的基线值
// 这样不用改各页面埋点，现有 addStat/setStat 照常工作即可。
//
// 类别（按需求收敛）：
//   sign   签到：今天签到 1 次（totalSignDays 当日增量）
//   shop   购物：今天购物 1 次（totalShopBuys 当日增量）
//   chest  宝箱：今天开 1 次箱子（totalChestOpened 当日增量）
//   buff   加成：今天装备 1 个加成（totalBuffsEquipped 当日增量）
//   earn   赚取：今天累计赚取若干金币（totalEarnedGold 当日增量，挂机/签到/开箱/
//          小游戏/出售都计入；任务奖励与兑换码不计入）
// 不含听歌类，不含「拥有 N 件 / 累计 N 天」等长期目标。
//
// reward 为固定金币，直接加，不走「金币获取」倍率。
// =========================================================

const SIGN_NAMES = [
  '今日打卡', '早起报到', '萤火早安', '今天也在', '签个小到',
  '别忘了我', '一日之约', '乖乖签到', '晨间问候', '点亮今天',
  '准时赴约', '萤宝在等', '日常报到', '打个卡呗', '今天没缺席',
  '日历添一笔', '早安流萤', '约定照旧', '签到小能手', '又见面啦',
]
const SHOP_NAMES = [
  '逛逛小店', '带点甜的', '顺手买一件', '给流萤挑礼物', '今日采购',
  '小小消费', '小店走一遭', '挑个喜欢的', '投喂补给', '败家一下',
  '货架打卡', '买点好吃的', '为一个惊喜', '橱窗时光', '添点存货',
  '为她花钱', '今日下单', '商店巡礼', '入手一件', '甜蜜采购',
]
const CHEST_NAMES = [
  '开个箱子', '拆一份惊喜', '试试手气', '今日一开', '盲盒时刻',
  '揭晓答案', '手气如何', '拆箱快乐', '开启好运', '碰碰运气',
  '箱子里有啥', '轻轻一揭', '期待一下', '出货啦', '开箱仪式',
  '小小赌一把', '拆开看看', '今日份玄学', '一键开启', '惊喜揭晓',
]
const BUFF_NAMES = [
  '装个加成', '添点 buff', '备战一下', '装备增益', '强化一点点',
  '加成位别空', '挑个祝福', '小小地变强', '挂上加成', '给流萤加 buff',
  '增益就位', '装备一个', '变强第一步', '选个好兆头', '强化装备',
  '加成打卡', '来点助力', '装上新增益', '添一份加成', '今天起变强',
]
const EARN_TIERS = [
  50, 80, 100, 150, 200, 300, 400, 500, 600, 800,
  1000, 1200, 1500, 1800, 2200, 2600, 3000, 4000, 5000, 8000,
]
const EARN_NAMES = [
  '叮当进账', '小赚一笔', '进账啦', '荷包回血', '摸鱼有赏',
  '挂机回本', '白捡的快乐', '金币叮咚', '睡后小收入', '零花钱到账',
  '钱包鼓鼓', '财运来了', '满仓小赚', '日进斗金', '财气满满',
  '荷包满满', '金光闪闪', '小金库膨胀', '躺着也在赚', '今日大丰收',
]

const DAILY_TASKS = [
  // 签到类 20：今天签到 1 次
  ...SIGN_NAMES.map((name, i) => ({
    id: `d_sign_${i + 1}`, name, desc: '今天完成 1 次签到',
    category: 'sign', icon: 'fa-solid fa-calendar-check',
    statKey: 'totalSignDays', target: 1, reward: 60, unit: '次',
  })),
  // 购物类 20：今天购物 1 次
  ...SHOP_NAMES.map((name, i) => ({
    id: `d_shop_${i + 1}`, name, desc: '今天在商店购买 1 件物品',
    category: 'shop', icon: 'fa-solid fa-cart-shopping',
    statKey: 'totalShopBuys', target: 1, reward: 80, unit: '次',
  })),
  // 宝箱类 20：今天开 1 次箱子
  ...CHEST_NAMES.map((name, i) => ({
    id: `d_chest_${i + 1}`, name, desc: '今天开启 1 个宝箱',
    category: 'chest', icon: 'fa-solid fa-box-open',
    statKey: 'totalChestOpened', target: 1, reward: 100, unit: '次',
  })),
  // 加成类 20：今天装备 1 个加成
  ...BUFF_NAMES.map((name, i) => ({
    id: `d_buff_${i + 1}`, name, desc: '今天新装备 1 个加成',
    category: 'buff', icon: 'fa-solid fa-gem',
    statKey: 'totalBuffsEquipped', target: 1, reward: 120, unit: '个',
  })),
  // 赚取类 20：今天累计赚取若干金币（挂机/签到/开箱/小游戏/出售都计入）
  ...EARN_TIERS.map((amount, i) => ({
    id: `d_earn_${i + 1}`, name: EARN_NAMES[i], desc: `今天累计赚取 ${amount} 金币`,
    category: 'earn', icon: 'fa-solid fa-sack-dollar',
    statKey: 'totalEarnedGold', target: amount, reward: Math.max(30, Math.round(amount * 0.12)), unit: '金币',
  })),
]

const DAILY_KEY = 'daily_tasks_data'

// 每日 3 个任务的状态：{ date, ids, claimed, baseline }
// date     : 任务日期 YYYY-MM-DD，用于 0 点换批
// ids      : 当天抽到的 3 个任务 id
// claimed  : 当天已领取的任务 id
// baseline : 当天 0 点各统计的基线值 { statKey: value }

function todayStr() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// 用日期做种子伪随机，保证同一天抽到的 3 个固定（刷新不变）
function seededShuffle(arr, seed) {
  const a = arr.slice()
  let s = seed >>> 0
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    const t = a[i]; a[i] = a[j]; a[j] = t
  }
  return a
}

function dateSeed(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

export const useDailyTasksStore = defineStore('dailyTasks', {
  state: () => ({
    date: '',
    ids: [],
    claimed: [],
    baseline: {},
  }),

  getters: {
    // 当天的 3 个任务（带进度/完成/领取状态）
    todayTasks(state) {
      const tasksStore = useTasksStore()
      const stats = tasksStore.stats || {}
      return state.ids.map((id) => {
        const task = DAILY_TASKS.find((t) => t.id === id)
        if (!task) return null
        const base = state.baseline[task.statKey] || 0
        const now = Number(stats[task.statKey]) || 0
        const delta = Math.max(0, now - base)
        const current = Math.min(delta, task.target)
        const isCompleted = delta >= task.target
        const isClaimed = state.claimed.includes(task.id)
        return {
          ...task,
          current,
          percent: Math.min(100, Math.floor((delta / task.target) * 100)),
          isCompleted,
          isClaimed,
          canClaim: isCompleted && !isClaimed,
        }
      }).filter(Boolean)
    },

    claimableCount() {
      return this.todayTasks.filter((t) => t.canClaim).length
    },
  },

  actions: {
    loadData() {
      let saved = null
      try {
        const raw = localStorage.getItem(DAILY_KEY)
        if (raw) saved = JSON.parse(raw)
      } catch (e) {
        saved = null
      }
      // 兼容旧存档：ids 必须正好 3 个且全部能在当前任务池里找到，
      // 否则（任务池改版/ID 变化）直接重新抽，避免页面只显示部分任务。
      const idsValid = !!saved
        && Array.isArray(saved.ids)
        && saved.ids.length === 3
        && saved.ids.every((id) => DAILY_TASKS.some((t) => t.id === id))
      if (saved && saved.date === todayStr() && idsValid) {
        this.date = saved.date
        this.ids = saved.ids
        this.claimed = Array.isArray(saved.claimed) ? saved.claimed : []
        this.baseline = saved.baseline || {}
      } else {
        this.resetToday()
      }
    },

    saveData() {
      localStorage.setItem(DAILY_KEY, JSON.stringify({
        date: this.date,
        ids: this.ids,
        claimed: this.claimed,
        baseline: this.baseline,
      }))
    },

    // 换新一批：从 5 个类别各抽 1 个，凑 3 个不同类别 + 记录统计基线
    resetToday() {
      const tasksStore = useTasksStore()
      const seed = dateSeed(todayStr())
      const byCategory = {}
      for (const t of DAILY_TASKS) {
        if (!byCategory[t.category]) byCategory[t.category] = []
        byCategory[t.category].push(t)
      }
      const categories = seededShuffle(Object.keys(byCategory), seed)
      const picked = categories.slice(0, 3).map((cat) => {
        const list = seededShuffle(byCategory[cat], seed ^ cat.length)
        return list[0]
      })
      this.ids = picked.map((t) => t.id)
      this.claimed = []
      this.baseline = {}
      const statKeys = new Set(picked.map((t) => t.statKey).filter(Boolean))
      for (const k of statKeys) {
        this.baseline[k] = Number(tasksStore.stats?.[k]) || 0
      }
      this.date = todayStr()
      this.saveData()
    },

    // 每次进页面调用：跨天则自动换批
    checkRollOver() {
      if (this.date !== todayStr()) this.resetToday()
    },

    // 领取当日任务奖励（固定值，不走倍率）
    claimTask(taskId) {
      this.checkRollOver()
      if (this.claimed.includes(taskId)) return { success: false, msg: '今天已领取过' }
      const task = this.todayTasks.find((t) => t.id === taskId)
      if (!task || !task.canClaim) return { success: false, msg: '任务未完成' }

      this.claimed.push(taskId)
      this.saveData()

      if (task.reward > 0) {
        const goldStore = useGoldStore()
        goldStore.setGold(goldStore.currentGold + task.reward)
      }
      return { success: true, msg: `领取成功，获得 ${task.reward} 金币` }
    },
  },
})
