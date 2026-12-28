// 兑换码模块（校验 + 标记 + 发奖，奖励不走任何倍率）
// 校验算法必须与网页侧生成算法完全一致：
// D:\文档\Trae-CN\temp_20261218_02\assets\js\card-claim.js
// 码格式：YG-YYMMDD-BATCH-h8-check

const IDENTITY_KEY = 'redeem_identity'   // 当前存档身份码（UUID）
const REDEEMED_KEY = 'redeemed_codes'    // 已兑换批次记录（每个批次各可兑一次）

import { useInventoryStore, changeAffection, ALL_ITEMS } from './inventory'
import { useGoldStore } from './gold'
import { getRedeemReward } from './redeemRewards'

const CODE_PREFIX = 'YG'
// B01 = 3D 致谢贺卡，B02 = 开发者写给玩家的贺卡；每个批次独立一次性
const SUPPORTED_BATCHES = {
  B01: '致谢贺卡',
  B02: '玩家贺卡',
}

// fnv1a 32 位哈希（与网页侧逐字一致）
function fnv1a(str) {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

// 生成 UUID（优先 crypto.randomUUID，缺失时手写兜底）
function makeUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16)
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

// 读取当前存档身份码，没有就生成并保存
export function getIdentity() {
  let id = localStorage.getItem(IDENTITY_KEY)
  if (!id) {
    id = makeUuid()
    localStorage.setItem(IDENTITY_KEY, id)
  }
  return id
}

// 读取已兑换批次列表
function readRedeemedBatches() {
  try {
    const raw = localStorage.getItem(REDEEMED_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch (e) {
    return []
  }
}

// 获取所有批次的兑换状态，供界面显示
export function getRedeemStatus() {
  const done = readRedeemedBatches()
  return Object.keys(SUPPORTED_BATCHES).map((batch) => ({
    batch,
    label: SUPPORTED_BATCHES[batch],
    redeemed: done.includes(batch),
  }))
}

// 校验兑换码（只读，不写状态）
function verifyCode(input) {
  const code = String(input || '').trim().toUpperCase()
  if (!code) return { ok: false, msg: '请输入兑换码' }

  const m = /^YG-(\d{6})-([A-Z0-9]+)-([0-9A-F]{8})-([0-9A-F]{2})$/.exec(code)
  if (!m) return { ok: false, msg: '兑换码格式错误' }

  const [, day, batch, h8, check] = m

  if (!Object.prototype.hasOwnProperty.call(SUPPORTED_BATCHES, batch)) {
    return { ok: false, msg: '兑换码批次不支持' }
  }

  // 校验位
  const expectCheck = fnv1a(`CHECK|${batch}|${day}|${h8}`)
    .toString(16).toUpperCase().padStart(2, '0').slice(-2)
  if (check !== expectCheck) {
    return { ok: false, msg: '兑换码校验失败' }
  }

  // 身份码绑定：防跨存档乱用
  const identity = getIdentity()
  const expectH8 = fnv1a(`${CODE_PREFIX}|${identity}|${day}|${batch}`)
    .toString(16).toUpperCase().padStart(8, '0').slice(-8)
  if (h8 !== expectH8) {
    return { ok: false, msg: '该兑换码不属于当前存档' }
  }

  return { ok: true, code, batch, day }
}

// 执行兑换：纯标记，不发奖（每个批次各可兑一次）
export function redeem(input) {
  const v = verifyCode(input)
  if (!v.ok) return v

  // 该批次已兑换过 → 拒绝（其它批次不受影响）
  const done = readRedeemedBatches()
  if (done.includes(v.batch)) {
    return { ok: false, msg: `${SUPPORTED_BATCHES[v.batch]}已兑换过` }
  }

  done.push(v.batch)
  localStorage.setItem(REDEEMED_KEY, JSON.stringify(done))

  // 发奖：按批次取配置，全部走固定值，不乘任何永久加成倍率
  const reward = getRedeemReward(v.batch)
  // 明细：给「兑换成功」弹框展示用了什么，不参与发奖逻辑
  const detail = { gold: 0, affection: 0, items: [] }
  try {
    const inventory = useInventoryStore()
    const goldStore = useGoldStore()

    // 金币：setGold 直接写固定值，绕开 addGold 的倍率
    if (reward.gold > 0) {
      goldStore.setGold(goldStore.currentGold + reward.gold)
      detail.gold = reward.gold
    }

    // 好感度：skipBuff=true 跳过倍率，仍保留 clamp / 里程碑 / 飘字
    if (reward.affection) {
      changeAffection(reward.affection, true)
      detail.affection = reward.affection
    }

    // 物品：grantItem 本身不吃倍率
    if (Array.isArray(reward.items)) {
      for (const it of reward.items) {
        if (it && it.id != null && it.qty > 0) {
          inventory.grantItem(it.id, it.qty)
          const meta = ALL_ITEMS.find((m) => m.id === it.id)
          detail.items.push({
            id: it.id,
            name: meta ? meta.name : `物品 ${it.id}`,
            qty: it.qty,
            icon: meta ? meta.icon : '',
          })
        }
      }
    }
  } catch (e) {
    console.error('[redeem] 发奖失败', e)
  }

  return {
    ok: true,
    batch: v.batch,
    label: SUPPORTED_BATCHES[v.batch],
    msg: `${SUPPORTED_BATCHES[v.batch]}兑换成功`,
    detail,
  }
}
