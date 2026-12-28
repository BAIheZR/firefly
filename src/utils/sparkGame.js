// 萤火火花 · 规则引擎（纯逻辑，不依赖 Vue / DOM）
//
// 一局流程（交互与界面参照《酒鬼女神的酒诡》，火光命名与奖励保持本项目设定）：
//   1. 开杯；每轮先展示三盏焰度，再播换位动画（纯视觉），
//      动画与焰度解耦，结束后由视图独立随机重排焰度。
//   2. 双方灼度 0 / 上限，先到上限者「熄灭」输掉；同一回合同时到上限 →「同熄」（遇「萤宝偏心」判玩家胜）。
//   3. 玩家先手：「可出牌」阶段可打出满足「灼度要求」的萤火牌（越醉越强、越强越险），
//      再用鼠标点一盏灯盏选中，按「揭晓」才喝下（揭晓前仍可打牌）。
//   4. 萤宝后手：由程序自行从剩下的灯盏里挑一盏喝下（玩家不递火）。
//   5. 每喝下一盏从 10 张卡池抽 1 张「萤火牌」（手牌上限 10，满了不再抽）；
//      筹码唯一来源是喝下灯盏：floor(焰度 / 6)（向下取整，0.01/0.23/0.99 这类小数一律舍为 0），其他途径一律不给筹码；
//      萤宝每喝满 3 盏触发一条「萤火变数」，后期叠加「双重梵诡」。
//   6. 对饮间隙可进「萤火商店」花筹码提升上限（每次 +5，每局限购 3 次）、强化萤火牌、换灯、驱散诡计、添蜡烛。
//   7. 蜡烛（生命）：默认 0 根，须在商店购买；等级只提高存放上限（Lv.1 存 1 根、Lv.6 存 2 根，最多 2 根）；
//      玩家熄灭时若还有蜡烛，消耗 1 根重开这一杯（保留轮数、筹码与「静心」压掉的上限）；蜡烛耗尽才真正判负。
//   8. 超燃：把对方推到超过其上限 10 点及以上，胜利时额外金币（自己超燃则失败）。
//
// 数值框架（对齐参考游戏的段位阶梯）：
//   - 玩家上限 = 20 + (等级−1)×1，再叠加商店「炼火淬火」(+5/次) 与「静心」(−5/−3/−2，本局永久)。
//   - 萤宝上限只由段位固定值决定，不乘任何玩家数值：
//       段位 1（Lv.1–5）26 · 段位 2（Lv.6–10）56 · 段位 3（Lv.11–15）104 · 段位 4（Lv.16–20）168，
//       再加 floor((轮数−1)/2)，并兜底 max(…, 玩家当前上限 + 6)。
//   - 灯盏按组合 45/45/5/5 发三盏（三淡 / 一烈两淡 / 两烈一淡 / 三烈）；段位焰度是整段范围：
//       1~3 · 2~8 · 4~15 · 7~36；段内再分淡档（下半段）/烈档（上半段），档内均匀随机取整数；
//       组合只决定三盏里淡/烈各几盏，不产筹码。
//   - 36 只是段位发盏范围的「基础」上限（R.lanternMax），不是硬封顶：
//       萤火牌（火上浇油）与变数（火势渐旺 / 三叠火 / 风助火势 / 烈酿）对焰度的放大 / 追加可超过 36，不设上限，仅保底 1。
//   - 同类型萤火牌每轮限用 1 次：state.roundUsedCards 记录本轮已打出的牌 id，下一轮 / 续命重开 / 新开一局时清空。

import {
  SPARK_RULES as R,
  SPARK_STAGES,
  SPARK_COMBOS,
  SPARK_CARDS,
  SPARK_CARD_MAP,
  SPARK_VARIANTS,
  SPARK_SHOP_ITEMS,
} from '@/config/fireflySpark'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const burnCeil = (max) => max + R.overdrinkCap

function nextUid(state) {
  state._seq = (state._seq || 0) + 1
  return state._seq
}

export function createSparkState() {
  return {
    phase: 'idle', // idle | player | opponent | over
    round: 0,
    turn: 0,            // 手数 TURN（每手 +1）
    playerBurn: 0,
    playerMax: R.burnMax,
    oppBurn: 0,
    oppMax: R.burnMax,
    baseMax: R.burnMax,     // 基准上限（等级 + 商店提升，「一线熄」退出时恢复）
    staticMaxLoss: 0,       // 「静心」累计永久压低的上限（续命后仍保留，下一局清零）
    shopMaxGain: 0,         // 商店「炼火淬火」累计提升的上限（每次 +5，每局最多 3 次）
    candles: 0,             // 剩余蜡烛（容错），默认 0，须在商店购买
    candlesUsed: 0,         // 本局已消耗的蜡烛根数（结算补贴用）
    level: 1,               // 玩家等级（决定段位、基础上限与蜡烛存放上限）
    chips: 0,               // 局内萤火筹码（对饮间隙在商店消费）
    drunkTotal: 0,          // 本局玩家实际喝下的累计焰度（经验按这个发，含续命前）
    oppDrinksCount: 0,      // 萤宝本阶段已喝盏数，满 3 触发变数
    variantTriggers: 0,     // 变数累计触发次数，达阈值后叠加「双重梵诡」
    lanterns: [], // { uid, value, special, pub, known, est }
    combo: null,  // 本轮三盏组合 { id, label, weight, chips, lights, strongs }
    hand: [],     // { uid, cardId, level }
    cardLevels: {}, // { cardId: level } 局内强化等级（1~3），同卡共享
    variant: null,      // 主「萤火变数」
    variant2: null,     // 后期叠加的第二条「萤火变数」（双重梵诡）
    shopBought: {},     // { itemId: count } 各商品本局已购次数
    roundFlags: { halfBurn: false, redirect: false, oppSkip: false, halfDiv: 2, redirectRate: 0.5 },
    roundUsedCards: [], // 本轮已打出的牌 id（同类型卡牌每轮限用 1 次）
    stats: { cardsPlayed: 0, drinks: 0, specials: 0, playerDrinks: 0, chipsEarned: 0 },
    _seq: 0,
  }
}

// 这盏灯盏的焰度是否「玩家已知」
export const knownOf = (l) => !!(l && (l.pub || l.known))

// 当前生效的变数 id 集合（主 + 双重梵诡第二条）
export function activeVariantIds(state) {
  return [state.variant?.id, state.variant2?.id].filter(Boolean)
}
function hasVariant(state, id) {
  return state.variant?.id === id || state.variant2?.id === id
}

/* ---------------- 段位 / 上限 ---------------- */
// 等级 → 段位（1 初酌 / 2 渐酣 / 3 大醉 / 4 酩酊）
export function stageOf(level) {
  const lv = clamp(Math.round(Number(level) || 1), 1, R.levelMax)
  return SPARK_STAGES.find((s) => lv >= s.minLevel && lv <= s.maxLevel) || SPARK_STAGES[SPARK_STAGES.length - 1]
}

// 玩家当前灼度上限（未计「一线熄」）：基础 + 淬火 − 静心，最低 burnMinMax
function playerMaxOf(state) {
  const base = state.baseMax || R.burnMax
  return Math.max(R.burnMinMax, base + (state.shopMaxGain || 0) - (state.staticMaxLoss || 0))
}

// 萤宝当前灼度上限：段位固定值 + floor((轮数−1)/2)，再用 max(…, 玩家上限+6) 兜底；不乘玩家任何数值
function oppMaxOf(state, playerCap = playerMaxOf(state)) {
  const st = stageOf(state.level)
  const grew = st.aiMax + Math.floor(Math.max(0, (state.round || 1) - 1) / R.aiRoundStep)
  return Math.max(grew, playerCap + R.aiFloorGap)
}

function specialChanceOf(state) {
  let c = R.specialChance
  if (hasVariant(state, 'triple')) c *= 2
  return Math.min(0.6, c)
}

/* ---------------- 灯盏生成：段位淡/烈档位 + 45/45/5/5 组合 ---------------- */
function shuffleArr(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = arr[i]
    arr[i] = arr[j]
    arr[j] = t
  }
  return arr
}

// 按权重抽本轮三盏的组合（三淡 5% / 一烈两淡 45% / 两烈一淡 45% / 三烈 5%）
function rollCombo(rng = Math.random) {
  const total = SPARK_COMBOS.reduce((s, c) => s + c.weight, 0)
  let r = rng() * total
  for (const c of SPARK_COMBOS) {
    r -= c.weight
    if (r < 0) return c
  }
  return SPARK_COMBOS[SPARK_COMBOS.length - 1]
}

function comboKinds(combo) {
  const arr = []
  for (let i = 0; i < (combo?.strongs || 0); i++) arr.push('strong')
  for (let i = 0; i < (combo?.lights || 0); i++) arr.push('light')
  return arr
}

// 段位灯盏焰度是「淡~烈」整段范围（例：初酌 1~3）；段内平分为两档：
// 淡档取下半段、烈档取上半段，档内均匀随机取整数（因此 1、2、3 都可能出现）
function kindRangeOf(stage, kind) {
  const lo = stage.light
  const hi = stage.strong
  const span = hi - lo + 1
  const lowCount = Math.ceil(span / 2)
  if (kind === 'strong') return [lo + lowCount, hi]
  return [lo, lo + lowCount - 1]
}

function rollBaseValue(state, kind, rng = Math.random) {
  const [lo, hi] = kindRangeOf(stageOf(state.level), kind)
  return lo + Math.floor(rng() * (hi - lo + 1))
}

// 变数对焰度的放大/抬升：不设上限（36 只是发盏基础范围上限），仅保底 1
function variantValue(state, v, rng) {
  const st = stageOf(state.level)
  let out = v
  if (hasVariant(state, 'raging')) out = Math.round(out * 1.25)
  if (hasVariant(state, 'triple')) out = Math.round(out * 1.5)
  // 风助火势：低于本段位烈档下限的新盏，抬到烈档上限的 1.4~2 倍
  if (hasVariant(state, 'wind')) {
    const [strongMin] = kindRangeOf(st, 'strong')
    if (out < strongMin) out = Math.round(st.strong * (1.4 + rng() * 0.6))
  }
  return Math.max(R.lanternMin, out)
}

// 萤宝对未知焰度的估算：本段位整段范围（淡~烈）的中值
function estValueOf(state) {
  const st = stageOf(state.level)
  return Math.round((st.light + st.strong) / 2)
}

function makeLantern(state, rng = Math.random, kind = null) {
  const k = kind || (rng() < 0.5 ? 'strong' : 'light')
  const value = variantValue(state, rollBaseValue(state, k, rng), rng)
  const pub = hasVariant(state, 'reveal')
  return {
    uid: nextUid(state),
    value,
    special: rng() < specialChanceOf(state),
    pub,
    known: false,
    est: pub ? value : estValueOf(state),
  }
}

function refillLanterns(state, rng = Math.random, kinds = null) {
  const target = hasVariant(state, 'less') ? R.lanternCountLess : R.lanternCount
  while (state.lanterns.length < target) {
    const kind = kinds ? kinds[state.lanterns.length] : null
    state.lanterns.push(makeLantern(state, rng, kind))
  }
}

function addChips(state, n) {
  if (!n) return
  state.chips += n
  if (state.stats) state.stats.chipsEarned += n
}

// 烈酿：本轮新发三盏中随机一盏的焰度 = 萤宝当前灼度的一半（向下取整，最低 1，不设上限）
function applyMash(state, rng) {
  if (!hasVariant(state, 'mash') || !state.lanterns.length) return
  const i = Math.floor(rng() * state.lanterns.length)
  const l = state.lanterns[i]
  l.value = Math.max(R.lanternMin, Math.floor(state.oppBurn / 2))
  if (l.pub) l.est = l.value
}

// 全量重发本轮灯盏：按组合发三盏（组合只决定淡/烈配比，不给筹码）
function dealLanterns(state, rng = Math.random) {
  const combo = rollCombo(rng)
  state.combo = combo
  const kinds = shuffleArr(comboKinds(combo), rng)
  state.lanterns = []
  refillLanterns(state, rng, kinds)
  applyMash(state, rng)
  return state.lanterns
}

// 依据当前所有生效变数 + 等级/商店/静心，统一重算双方灼度上限与明牌状态
function syncVariantEffects(state) {
  const stage = stageOf(state.level)
  let playerCap = Math.max(R.burnMinMax, playerMaxOf(state))
  let oppCap = stage.aiMax + Math.floor(Math.max(0, (state.round || 1) - 1) / R.aiRoundStep)
  if (hasVariant(state, 'sudden')) {
    playerCap = Math.max(R.burnMinMax, Math.floor(playerCap * R.suddenRatio))
    oppCap = Math.max(R.burnMinMax, Math.floor(oppCap * R.suddenRatio))
  }
  // 加法兜底：AI 上限始终至少比玩家当前上限高 aiFloorGap(6)
  oppCap = Math.max(oppCap, playerCap + R.aiFloorGap)
  state.playerMax = playerCap
  state.oppMax = oppCap
  if (hasVariant(state, 'reveal')) {
    state.lanterns.forEach((l) => { l.pub = true; l.est = l.value })
  }
}

// 换一条新变数（主变数轮换；到阈值后同时挂第二条形成「双重梵诡」）
function refreshVariant(state, rng = Math.random, forceId = null) {
  const used = activeVariantIds(state)
  const candidates = SPARK_VARIANTS.filter((v) => !used.includes(v.id))
  const pool = forceId ? SPARK_VARIANTS.filter((v) => v.id === forceId) : candidates
  const next = pool[Math.floor(rng() * pool.length)] || candidates[0] || SPARK_VARIANTS[0]
  state.variant = next
  // 达到阈值后补上第二条形成「双重梵诡」；之后只轮换主变数、第二条保留（直到被驱散）
  if (state.variantTriggers >= R.doubleVariantAt && !state.variant2) {
    const pool2 = SPARK_VARIANTS.filter((v) => v.id !== next.id)
    state.variant2 = pool2[Math.floor(rng() * pool2.length)] || null
  }
  syncVariantEffects(state)
  return next
}

export const cardLevelOf = (state, cardId) => Math.min(R.cardLevelMax, state.cardLevels?.[cardId] || 1)

// 牌堆即固定的 10 张卡池，不缩减；每次抽牌都从「当前等级已解锁」的牌里按 weight 权重随机取一张（可重复）。
// 未达到 unlockLevel 的牌不进入牌池（静心 Lv.11 解锁，Lv.11 前抽不到）
function availableCards(state) {
  return SPARK_CARDS.filter((c) => !c.unlockLevel || (state.level || 1) >= c.unlockLevel)
}

function drawCard(state, rng = Math.random) {
  if (state.hand.length >= R.handMax) return null
  const pool = availableCards(state)
  const total = pool.reduce((s, c) => s + (c.weight || 1), 0)
  let r = rng() * total
  let def = pool[pool.length - 1]
  for (const c of pool) {
    r -= (c.weight || 1)
    if (r < 0) { def = c; break }
  }
  const item = { uid: nextUid(state), cardId: def.id, level: cardLevelOf(state, def.id) }
  state.hand.push(item)
  return item
}

// 抽牌；手牌已满时这次抽牌作废（不给筹码，筹码只来自喝下灯盏的焰度）
function drawWithOverflow(state, rng) {
  if (state.hand.length >= R.handMax) {
    return { card: null, overflow: true }
  }
  return { card: drawCard(state, rng), overflow: false }
}

function freshRoundFlags() {
  return { halfBurn: false, redirect: false, oppSkip: false, halfDiv: 2, redirectRate: 0.5 }
}

// 蜡烛存放上限：默认 0 根须在商店购买，等级只提高「能存放几根」，最多 2 根
// Lv.1 起可存 1 根，Lv.6 起可存 2 根，封顶 R.candlesMax(2)
export function candleCapOf(level) {
  return Math.min(R.candlesMax, level >= 6 ? 2 : 1)
}

export function startGame(state, rng = Math.random, { level = 1 } = {}) {
  state.phase = 'player'
  state.level = clamp(Math.round(Number(level) || 1), 1, R.levelMax)
  state.round = 1
  state.turn = 1
  state.baseMax = R.burnMax + (state.level - 1) * R.burnPerLevel
  state.playerBurn = 0
  state.oppBurn = 0
  state.staticMaxLoss = 0
  state.shopMaxGain = 0
  state.candles = 0 // 默认没有蜡烛，须在商店购买（等级只提高存放上限）
  state.candlesUsed = 0
  state.chips = 0
  state.drunkTotal = 0
  state.oppDrinksCount = 0
  state.variantTriggers = 0
  state.lanterns = []
  state.combo = null
  state.hand = []
  state.cardLevels = {}
  state.shopBought = {}
  state.variant = null
  state.variant2 = null
  state.roundFlags = freshRoundFlags()
  state.roundUsedCards = []
  state.stats = { cardsPlayed: 0, drinks: 0, specials: 0, playerDrinks: 0, chipsEarned: 0 }
  syncVariantEffects(state)
  state.playerMax = state.baseMax
  state.oppMax = oppMaxOf(state, state.playerMax)
  dealLanterns(state, rng)
  for (let i = 0; i < R.handStart; i++) drawCard(state, rng)
}

// 蜡烛续命：保留轮数、筹码、卡牌强化与商店进度（含「静心」压掉的上限），
// 仅重置本杯的灼度/灯盘/变数/手牌状态
export function reviveRound(state, rng = Math.random) {
  state.phase = 'player'
  state.turn += 1
  state.playerBurn = 0
  state.oppBurn = 0
  state.playerMax = state.baseMax
  state.oppDrinksCount = 0
  state.variantTriggers = 0
  state.variant = null
  state.variant2 = null
  state.roundFlags = freshRoundFlags()
  state.roundUsedCards = []
  state.lanterns = []
  state.combo = null
  state.hand = []
  syncVariantEffects(state)
  dealLanterns(state, rng)
  for (let i = 0; i < R.handStart; i++) drawCard(state, rng)
}

// 「下一杯」：全量重发三盏（不残留上一杯的旧灯盏），重置单回合 buff，重算 AI 上限
export function nextRound(state, rng = Math.random) {
  state.round += 1
  state.turn += 1
  state.roundFlags = freshRoundFlags()
  state.roundUsedCards = []
  const doubleAdded = ensureDoubleVariant(state, rng)
  syncVariantEffects(state)
  dealLanterns(state, rng)
  state.phase = 'player'
  return { round: state.round, doubleAdded, combo: state.combo }
}

function cardDef(cardId) {
  return SPARK_CARD_MAP[cardId] || null
}

// 萤宝每喝满 3 盏，触发一条新的「萤火变数」
function maybeVariant(state, rng) {
  state.oppDrinksCount += 1
  if (state.oppDrinksCount < R.variantEvery) return { variantChanged: false, variant: null }
  state.oppDrinksCount = 0
  state.variantTriggers += 1
  const variant = refreshVariant(state, rng)
  return { variantChanged: true, variant, double: !!state.variant2 }
}

// 持久局兜底：打到一定轮数仍未出现双重梵诡时，补上第二条
function ensureDoubleVariant(state, rng = Math.random) {
  if (!state.variant2 && state.round >= R.doubleVariantRound && state.variant) {
    const pool2 = SPARK_VARIANTS.filter((v) => v.id !== state.variant.id)
    state.variant2 = pool2[Math.floor(rng() * pool2.length)] || null
    syncVariantEffects(state)
    return true
  }
  return false
}

// 一张牌当前是否被等级解锁门槛挡住（静心 Lv.11 解锁）
export function unlockLockOf(state, def) {
  const need = def?.unlockLevel || 0
  if (!need || (state.level || 1) >= need) return null
  return `Lv.${need} 解锁`
}

// 同类型（同一个 cardId）卡牌本轮是否已经使用过（每轮每类限用 1 次）
export function cardUsedThisRound(state, cardId) {
  return (state.roundUsedCards || []).includes(cardId)
}

// 打出一张牌：targets 是灯盏下标数组（0/1/2 个，按牌面 targets 数量）
// 返回 { ok, error?, events?: [{ type, ... }] }
export function playCard(state, handItem, targets = [], rng = Math.random) {
  if (state.phase !== 'player') return { ok: false, error: '现在不是你的回合' }
  const idxInHand = state.hand.findIndex((h) => h.uid === handItem.uid)
  if (idxInHand < 0) return { ok: false, error: '这张牌已经不在手牌里了' }
  const def = cardDef(handItem.cardId)
  if (!def) return { ok: false, error: '未知的萤火牌' }
  // 等级解锁门槛（静心 Lv.11 解锁；抽到仍在手牌、显示锁定、不可打出）
  const unlockLock = unlockLockOf(state, def)
  if (unlockLock) return { ok: false, error: `尚未解锁：${unlockLock}`, locked: true, unlockLevel: def.unlockLevel }
  // 同类型卡牌每轮限用 1 次（下一轮 / 续命重开 / 新开一局时重置）
  if (cardUsedThisRound(state, def.id)) {
    return { ok: false, error: `同类型卡牌每轮限用一次：「${def.skill}」本轮已使用`, onceUsed: true }
  }
  // 核心博弈：灼度达到「灼度要求」才能打出（越醉越强、越强越险）
  if (state.playerBurn < def.cost) {
    return { ok: false, error: `灼度不足：需达到 ${def.cost}`, needBurn: def.cost }
  }
  if (targets.length !== def.targets) {
    return { ok: false, error: def.targets === 0 ? '这张牌不需要选灯盏' : `需要选择 ${def.targets} 盏灯盏` }
  }
  const picked = targets.map((i) => state.lanterns[i])
  if (picked.some((l) => !l)) return { ok: false, error: '灯盏已经不在灯盘上了' }
  if (def.targets === 2 && targets[0] === targets[1]) return { ok: false, error: '需要选两盏不同的灯盏' }

  const lv = cardLevelOf(state, def.id)
  state.hand.splice(idxInHand, 1)
  state.stats.cardsPlayed += 1
  if (!Array.isArray(state.roundUsedCards)) state.roundUsedCards = []
  state.roundUsedCards.push(def.id)
  const events = []

  switch (def.id) {
    case 'walter': {
      // 观火：Lv.1 脑雾下看 1 盏；Lv.2+ 无视脑雾看全部
      if (lv < 2 && hasVariant(state, 'fog') && state.lanterns.length) {
        const i = Math.floor(rng() * state.lanterns.length)
        state.lanterns[i].known = true
      } else {
        state.lanterns.forEach((l) => { l.known = true })
      }
      if (lv >= 3) drawWithOverflow(state, rng)
      events.push({ type: 'reveal', text: '观火：看清了灯盏的焰度', lv })
      break
    }
    case 'yinlang': {
      // 换盏：复用原 uid，避免离场旧节点导致第 4 盏灯、粒子错位；Lv.2/3 压低新盏焰度（−4/−8）
      const l = state.lanterns[targets[0]]
      const oldValue = l.value
      const fresh = makeLantern(state, rng)
      const cut = [0, 0, 4, 8][lv] || 0
      l.value = Math.max(R.lanternMin, fresh.value - cut)
      l.special = fresh.special
      l.pub = fresh.pub
      l.known = false
      l.est = fresh.pub ? l.value : fresh.est
      events.push({ type: 'replace', idx: targets[0], oldValue, lv })
      break
    }
    case 'yinlang999': {
      // 移花接木：交换两盏的焰度；Lv.2/3 交换后把较低一盏再压低（−5/−10）
      const [ia, ib] = targets
      const a = state.lanterns[ia]
      const b = state.lanterns[ib]
      const knowA = a.pub || a.known
      const knowB = b.pub || b.known
      const tmpValue = a.value
      const tmpSpecial = a.special
      const tmpEst = a.est
      a.value = b.value
      b.value = tmpValue
      a.special = b.special
      b.special = tmpSpecial
      a.est = b.est
      b.est = tmpEst
      a.known = knowB
      b.known = knowA
      if (lv >= 2) {
        const cut = [0, 0, 5, 10][lv] || 0
        const low = a.value <= b.value ? a : b
        low.value = Math.max(R.lanternMin, low.value - cut)
        low.est = Math.max(R.lanternMin, low.est - cut)
      }
      events.push({ type: 'swap', a: ia, b: ib, lv })
      break
    }
    case 'tuozheW': {
      // 掀盏：掀翻一盏作废（不再补发）；Lv.2/3 额外抽牌（手牌满换算筹码）
      const dead = state.lanterns.splice(targets[0], 1)[0]
      let overflow = 0
      for (let k = 1; k < lv; k++) {
        if (drawWithOverflow(state, rng).overflow) overflow += 1
      }
      events.push({ type: 'remove', idx: targets[0], value: dead.value, special: dead.special, lv, overflow })
      break
    }
    case 'tuozheM': {
      // 硬扛：本回合自己喝下的灼度按 1/2、1/3、1/4 计算
      state.roundFlags.halfBurn = true
      state.roundFlags.halfDiv = lv + 1
      events.push({ type: 'buff', text: `硬扛：本回合灼度算 1/${lv + 1}`, lv })
      break
    }
    case 'ji': {
      // 压焰：焰度 −7 / −11 / −16（最低 1）
      const delta = [0, 7, 11, 16][lv] || 7
      const l = state.lanterns[targets[0]]
      l.value = Math.max(R.lanternMin, l.value - delta)
      l.est = Math.max(R.lanternMin, l.est - delta)
      events.push({ type: 'modify', idx: targets[0], delta: -delta, lv })
      break
    }
    case 'danheng': {
      // 静心（Lv.11 解锁）：灼度 −15/22/30，上限本局永久 −5/3/2（续命后仍保留）
      const heal = [0, 15, 22, 30][lv]
      const maxLoss = [0, 5, 3, 2][lv]
      state.playerBurn = Math.max(0, state.playerBurn - heal)
      state.staticMaxLoss += maxLoss
      syncVariantEffects(state)
      // 上限降了以后如果灼度已经贴到上限，留一口气（压到上限 −1），避免被自己的牌直接判熄灭
      if (state.playerBurn >= state.playerMax) state.playerBurn = Math.max(0, state.playerMax - 1)
      events.push({ type: 'selfCare', heal, maxLoss, lv })
      break
    }
    case 'liuying': {
      // 火上浇油：焰度 ×2 / ×3 / ×4（不设上限，可超过 36 基础上限）
      const mult = lv + 1
      const l = state.lanterns[targets[0]]
      l.value = l.value * mult
      l.est = l.est * mult
      events.push({ type: 'modify', idx: targets[0], delta: `+x${mult}`, lv })
      break
    }
    case 'kafuka': {
      // 反客为主：萤宝立刻喝下指定灯盏，且本回合玩家不再选盏；Lv.2/3 额外抽牌
      const l = state.lanterns.splice(targets[0], 1)[0]
      const gain = l.value
      state.oppBurn = Math.min(burnCeil(state.oppMax), state.oppBurn + gain)
      state.roundFlags.oppSkip = true
      let overflow = 0
      for (let k = 1; k < lv; k++) {
        if (drawWithOverflow(state, rng).overflow) overflow += 1
      }
      const v = maybeVariant(state, rng)
      events.push({ type: 'oppBurn', gain, lantern: l, from: 'card', lv, overflow, ...v })
      break
    }
    case 'xilian': {
      // 有难同当：本回合自己摄入的灼度按 50% / 65% / 80% 转给萤宝
      state.roundFlags.redirect = true
      state.roundFlags.redirectRate = [0, 0.5, 0.65, 0.8][lv]
      events.push({ type: 'buff', text: `有难同当：${Math.round(state.roundFlags.redirectRate * 100)}% 灼度转给萤宝`, lv })
      break
    }
    default:
      return { ok: false, error: '这张牌还没有实现效果' }
  }

  return { ok: true, def, lv, events }
}

// 玩家喝下第 idx 盏（自燃）
export function playerDrinks(state, idx, rng = Math.random) {
  const l = state.lanterns[idx]
  if (!l) return null
  state.lanterns.splice(idx, 1)
  state.stats.drinks += 1
  state.stats.playerDrinks = (state.stats.playerDrinks || 0) + 1
  state.turn += 1
  const flags = state.roundFlags

  let gain = l.value
  let halved = false
  if (flags.halfBurn) {
    gain = Math.floor(gain / (flags.halfDiv || 2))
    halved = true
  }
  let transferred = 0
  if (flags.redirect) {
    transferred = Math.floor(gain * (flags.redirectRate || 0.5))
    gain -= transferred
  }
  state.playerBurn = Math.min(burnCeil(state.playerMax), state.playerBurn + gain)
  if (transferred > 0) {
    state.oppBurn = Math.min(burnCeil(state.oppMax), state.oppBurn + transferred)
  }
  // 经验：本局自己累计喝下的焰度（含续命前，输了照给）
  state.drunkTotal = (state.drunkTotal || 0) + gain

  // 局内筹码唯一来源：喝下灯盏的焰度 → floor(焰度 / 6)（向下取整，小数部分 0.01/0.23/0.99 一律舍去）
  const chipsGain = Math.floor(l.value / R.chipsDivisor)
  addChips(state, chipsGain)

  // 喝下就抽牌；星火盏额外再抽 1 张；手牌满 10 时这次抽牌作废（不给筹码）
  const draws = 1 + (l.special ? 1 : 0)
  let drawn = null
  let extra = null
  let overflow = 0
  if (l.special) state.stats.specials += 1
  for (let i = 0; i < draws; i++) {
    const d = drawWithOverflow(state, rng)
    if (d.overflow) overflow += 1
    else if (i === 0) drawn = d.card
    else extra = d.card
  }
  return { lantern: l, gain, halved, transferred, chipsGain, drawn, extra, overflow }
}

// 萤宝喝下第 idx 盏（自己挑一盏）
export function oppDrinks(state, idx, rng = Math.random) {
  const l = state.lanterns[idx]
  if (!l) return null
  state.lanterns.splice(idx, 1)
  state.stats.drinks += 1
  const gain = l.value
  state.oppBurn = Math.min(burnCeil(state.oppMax), state.oppBurn + gain)
  // 回火变数：萤宝喝下时余火溅到玩家，玩家吃 30%
  let backfire = 0
  if (hasVariant(state, 'backfire')) {
    backfire = Math.floor(gain * 0.3)
    state.playerBurn = Math.min(burnCeil(state.playerMax), state.playerBurn + backfire)
  }
  const v = maybeVariant(state, rng)
  return { lantern: l, gain, backfire, ...v }
}

// 蜡烛续命：玩家熄灭但还有蜡烛时，消耗 1 根，返回 true（由视图重开一局，不结算本局）
export function consumeCandle(state) {
  if (state.playerBurn < state.playerMax) return false
  if (state.candles <= 0) return false
  state.candles -= 1
  state.candlesUsed = (state.candlesUsed || 0) + 1
  return true
}

// 是否超燃（超过上限 +10）
export function isOverdrink(state, who = 'opp') {
  return who === 'opp'
    ? state.oppBurn >= state.oppMax + R.overdrinkMargin
    : state.playerBurn >= state.playerMax + R.overdrinkMargin
}

// 萤宝的决策：自己挑一盏灯盏喝下（玩家只选自己要喝的那盏，不存在递火）
// 返回 { idx }，idx 为灯盏下标
export function aiPick(state, rng = Math.random) {
  const n = state.lanterns.length
  if (!n) return null
  const st = stageOf(state.level)
  const noiseAmp = Math.max(1, st.strong * 0.3) // 估算误差随段位放大，让萤宝不是每次都算得那么准
  const estOf = (l) => {
    if (l.pub) return l.value
    const noise = (rng() - 0.5) * noiseAmp * 2
    return Math.max(0, l.est + noise) // 焰度可超过 36，估算不设上限
  }
  const arr = state.lanterns.map((l, i) => ({ i, e: estOf(l) })).sort((a, b) => a.e - b.e)
  const low = arr[0]
  const oppLeft = state.oppMax - state.oppBurn
  // 越接近自己熄灭、越保守，优先喝估算最低的一盏；偶尔冒进挑一盏中等的
  if (arr.length > 1 && arr[1].e < oppLeft && rng() < 0.18) {
    return { idx: arr[1].i }
  }
  return { idx: low.i }
}

// 结算：'player_win' | 'player_lose' | 'draw' | null
export function checkEnd(state) {
  const pOut = state.playerBurn >= state.playerMax
  const oOut = state.oppBurn >= state.oppMax
  if (pOut && oOut) return hasVariant(state, 'bias') ? 'player_win' : 'draw'
  if (pOut) return 'player_lose'
  if (oOut) return 'player_win'
  return null
}

/* ---------------- 局内商店 ---------------- */
export function shopPrice(state, itemId) {
  const item = SPARK_SHOP_ITEMS.find((x) => x.id === itemId)
  if (!item) return Infinity
  const bought = state.shopBought?.[itemId] || 0
  return item.price + bought * item.step
}

export function shopStockLeft(state, itemId) {
  const item = SPARK_SHOP_ITEMS.find((x) => x.id === itemId)
  if (!item) return 0
  return Math.max(0, item.stock - (state.shopBought?.[itemId] || 0))
}

// 购买商店商品：payload 用于 cardUp = { handUid }，返回 { ok, error?, msg? }
export function buyShopItem(state, itemId, payload = {}, rng = Math.random) {
  const item = SPARK_SHOP_ITEMS.find((x) => x.id === itemId)
  if (!item) return { ok: false, error: '没有这件商品' }
  if (shopStockLeft(state, itemId) <= 0) return { ok: false, error: '本局已售罄' }
  const price = shopPrice(state, itemId)
  if (state.chips < price) return { ok: false, error: `筹码不足（需 ${price}）` }

  let msg = ''
  switch (itemId) {
    case 'maxUp': {
      state.shopMaxGain += R.maxUpAmount
      syncVariantEffects(state)
      msg = `灼度上限 +${R.maxUpAmount}（本局）`
      break
    }
    case 'cardUp': {
      const h = state.hand.find((x) => x.uid === payload.handUid) || state.hand[0]
      if (!h) return { ok: false, error: '手里没有可强化的萤火牌' }
      const cur = cardLevelOf(state, h.cardId)
      if (cur >= R.cardLevelMax) return { ok: false, error: '这张牌已是最高 Lv.3' }
      state.cardLevels[h.cardId] = cur + 1
      h.level = cur + 1
      msg = `「${cardDef(h.cardId).skill}」强化至 Lv.${cur + 1}`
      break
    }
    case 'rerollLights': {
      dealLanterns(state, rng)
      msg = `这一杯的灯盏已全部重配（${state.combo?.label || '新组合'}）`
      break
    }
    case 'clearVariant': {
      state.variant = null
      state.variant2 = null
      state.oppDrinksCount = 0
      syncVariantEffects(state)
      msg = '萤宝的诡计已驱散'
      break
    }
    case 'candle': {
      const cap = candleCapOf(state.level || 1)
      if (state.candles >= cap) return { ok: false, error: `蜡烛存放已满（当前等级上限 ${cap} 根）` }
      state.candles += 1
      msg = `蜡烛 +1（现在 ${state.candles}/${cap} 根）`
      break
    }
    default:
      return { ok: false, error: '这件商品暂不可用' }
  }
  state.chips -= price
  state.shopBought[itemId] = (state.shopBought[itemId] || 0) + 1
  return { ok: true, msg, price, combo: state.combo }
}
