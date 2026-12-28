// 兑换码奖励配置表
// =========================================================
// 两张贺卡各一份奖励，按批次区分：
//   B01 = 3D 致谢贺卡
//   B02 = 开发者写给玩家的贺卡
//
// 字段说明：
//   gold      : 金币数量，直接加固定值，不乘「金币获取」永久加成倍率
//   affection : 好感度数值，直接加固定值，不乘「好感度增长」永久加成倍率
//   items     : 物品数组，每项 { id, qty }
//               id  = 商品 id（见 src/config/inventory.js 的 ALL_ITEMS）
//               qty = 数量
//               物品发放不走任何倍率
//
// 全部留空 = 兑换成功但不发任何东西（纯兑换）。
// 要发奖励就往下面对应批次的字段里填数字，改完即生效，不用动其它代码。
// =========================================================

const REDEEM_REWARDS = {
  B01: {
    gold: 20000,
    affection: 100,
    items: [
      {id:1,qty:7},
      {id:11,qty:2},
      {id:16,qty:1},
      {id:18,qty:1}
    ],
  },
  B02: {
    gold: 15500,
    affection: 30,
    items: [
      {id:3,qty:3},
      {id:5,qty:1},
      {id:8,qty:2},
      {id:38,qty:1}
    ]
  },
}

// 读取某个批次的奖励配置（缺省返回空配置，避免报错）
export function getRedeemReward(batch) {
  return REDEEM_REWARDS[batch] || { gold: 0, affection: 0, items: [] }
}
