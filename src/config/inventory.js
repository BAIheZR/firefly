import { defineStore } from "pinia";
import { useGoldStore } from "./gold";
import { useTasksStore } from "./tasks";
import xmdgj from "@/images/item/xmdgj.png";
import trash from "@/images/item/trash.png";
import xq from "@/images/item/xq.png";
import spark_doll from "@/images/item/spark_doll.png";
import spark_dollTwo from "@/images/item/spark_dollTwo.png";
import Clock_Kid_Decoration from "@/images/item/Clock_Kid_Decoration.png";
import firefly_one from "@/images/item/firefly_one.png";
import zxyhzy from "@/images/item/zxyhzy.png";
import xbd from "@/images/item/xbd.png";
import Robin from "@/images/item/Robin.png";
import coffee from "@/images/item/coffee.png";
import suled from "@/images/item/suled.png";
import xy from "@/images/item/xy.png";
import concert_tickets from "@/images/item/concert_tickets.jpg";
// 新增一般商品图片
import suledp from "@/images/item/suledp.png";
// 装饰品（model_ 前缀，含手误 medel_）
import model_1 from "@/images/item/model_1.png";
import model_2 from "@/images/item/model_2.png";
import model_3 from "@/images/item/model_3.png";
import model_4 from "@/images/item/medel_4.png";
import model_samu from "@/images/item/medel_samu.png";
// 新增商品（匹诺康尼 / 流萤主题，图标取自崩坏：星穹铁道 BWIKI）
import cake_starry from "@/images/item/cake_starry.png";
import dream_ticket from "@/images/item/dream_ticket.png";
import zero_sundae from "@/images/item/zero_sundae.png";
import clock_pizza from "@/images/item/clock_pizza.png";
import trash_dignity from "@/images/item/trash_dignity.png";
import gooddream_soda from "@/images/item/gooddream_soda.png";
import model_dongdong from "@/images/item/model_dongdong.png";
import model_lighthouse from "@/images/item/model_lighthouse.png";
// 新增商品（图标取自崩坏：星穹铁道 BWIKI）
import golden_honey_cake from "@/images/item/golden_honey_cake.png";
import bread_soda from "@/images/item/bread_soda.png";
import spicy_sausage from "@/images/item/spicy_sausage.png";
import gold_badge from "@/images/item/gold_badge.png";
import fan_gift from "@/images/item/fan_gift.png";
import folded_photo from "@/images/item/folded_photo.png";
import trash_soda from "@/images/item/trash_soda.png";
import newspaper from "@/images/item/newspaper.png";
import red_soil_feed from "@/images/item/red_soil_feed.png";
import old_bell from "@/images/item/old_bell.png";
import fire_bell from "@/images/item/fire_bell.png";
import sun_candle from "@/images/item/sun_candle.png";
// 主页人物立绘
import fireflySpring from "@/images/game/firefly_spring.png";
import smallBd from "@/images/game/small_loli.png";
import fireflyZx from "@/images/game/firefly_zx.png";
import fireflyWar from "@/images/game/firefly_war.png";
import { AFFECTION_STAGES, getAffectionStageIndex, clampAffection } from "./affectionStages";
import { applyShopDiscount } from "./affectionUnlocks";
import { playSfx } from "@/utils/sfx";
import { loadMemory, saveMemory, appendMilestone } from "@/services/chatHistory";
// 商品总表（供商店 / 仓库 / 开箱等模块共用）
export const ALL_ITEMS =[
    // 物品
    {id:1,name:'橡木蛋糕卷',desc:'爱吃',price:850,icon: xmdgj, category: 'item',decs2:"+50好感度,+20行动点",affection:50,actionPoint:20},
    {id:2,name:'垃圾袋',desc:'有奇效',price:100,icon: trash, category: 'item',decs2:"-100好感度,+10行动点",affection:-100,actionPoint:10},
    {id:3,name:'星琼160',desc:'开拓者的最爱',price:800,icon: xq, category: 'item',decs2:"+50好感度,+10行动点",affection:50,actionPoint:10},
    {id:4,name:'火花玩偶',desc:'啊？是主播？！',price:150,icon: spark_doll, category: 'item',decs2:"+10好感度,+10行动点",affection:10,actionPoint:10},
    {id:5,name:'花火玩偶',desc:'好像没有什么危险',price:1000,icon: spark_dollTwo, category: 'item',decs2:"随机+—100好感度,随机-30/+40点行动点",affection:[-100,100],actionPoint:[-30,40]},
    {id:6,name:'钟表小子（装饰品）',desc:'据说，只有够纯真，直率，有童心的小朋友才能看见（芝士装饰品，非消耗品）',price:9500,icon: Clock_Kid_Decoration, category: 'item',decs2:"加成选择:好感度增长，行动点恢复，金币获取，运气值增加",tag:'decorations',affection:0,actionPoint:0},
    {id:7,name:'姬子的咖啡？',desc:'据说喝了之后有奇效,应该很好喝吧？',price:700,icon: coffee, category: 'item',decs2:"-30好感度,+50点行动点",affection:-30,actionPoint:50},
    {id:8,name:'知更鸟的吧唧?(不像)',desc:'这可是大名鼎鼎的歌手明星啊',price:1200,icon: Robin, category: 'item',decs2:"+100好感度,+40点行动点",affection:100,actionPoint:40},
    {id:9,name:'苏乐达',desc:'似乎味道和可乐一样呢（bushi）',price:50,icon: suled, category: 'item',decs2:"+10点行动点",affection:0,actionPoint:10},
    {id:10,name:'限定彩妆⌈夕颜⌋',desc:'在离开匹诺康尼前，给萤宝的小小纪念品，希望流萤会喜欢',price:750,icon: xy, category: 'item',decs2:"+200点好感度",affection:200,actionPoint:0},
    {id:11,name:'知更鸟的演唱会门票（bushi）',desc:'流萤想去看知更鸟的演唱会好久了呢，上一次看还是在上一次',price:600,icon: concert_tickets, category: 'item',decs2:"+150点好感度",affection:150,actionPoint:0},
    {id:13,name:'苏乐达瓶盖',desc:'？，苏乐达的瓶盖怎么在这里，那里来的垃圾，一边去！',price:10,icon: suledp, category: 'item',decs2:"+1点行动点",affection:0,actionPoint:1},

    {id:14,name:'星穹列车模型',desc:'据说是1:148的列车模型，不过为什么一个模型这么贵啊',price:8000,icon: model_1, category: 'item',tag:'decorations',allowedBuffTypes:['ap'],affection:0,actionPoint:0,decs2:"提供行动点随机加成"},
    {id:15,name:'知更鸟‘周边’？',desc:'听说流萤想要这个好久了',price:8000,icon: model_2, category: 'item',tag:'decorations',allowedBuffTypes:['affection'],affection:0,actionPoint:0,decs2:"提供好感度随机加成"},
    {id:16,name:'迷迷头套',desc:'带上去有神奇的事情发生',price:8000,icon: model_3, category: 'item',tag:'decorations',allowedBuffTypes:['luck','affection'],affection:0,actionPoint:0,decs2:"提供好感度，运气值等随机加成"},
    {id:17,name:'流萤猫猫糕',desc:'猫猫糕也有啊？买回去萤宝一定很喜欢吧？',price:10000,icon: model_4, category: 'item',tag:'decorations',allowedBuffTypes:['luck','ap'],affection:0,actionPoint:0,decs2:"提供行动点，运气值随机加成"},
    {id:18,name:'萨姆模型',desc:'1:72的萨姆模型，这么精致，买回去流萤会怎么说呢？',price:12000,icon: model_samu, category: 'item',tag:'decorations',allowedBuffTypes:['ap','affection'],affection:0,actionPoint:0,decs2:"提供好感度，行动点随机加成"},

    // 新增一般商品（匹诺康尼 / 梦境主题）
    {id:19,name:'切片蛋糕「仰望星空」',desc:'据说吃了能看见星空。流萤咬了一口，认真地说：我看见奶油了（确实看到了）。',price:900,icon: cake_starry, category: 'item',decs2:"+60好感度,+25行动点",affection:60,actionPoint:25},
    {id:20,name:'美梦镭射票',desc:'匹诺康尼限定镭射票，据说是通往美梦的门票。检票员是只折纸小鸟，票根概不退换（bushi）',price:1000,icon: dream_ticket, category: 'item',decs2:"+160好感度",affection:160,actionPoint:0},
    {id:21,name:'百层圣代（零卡）',desc:'整整一百层，标签上写着零卡。谁数的、谁测的都别问，问就是匹诺康尼科技。',price:400,icon: zero_sundae, category: 'item',decs2:"+20好感度,+35行动点",affection:20,actionPoint:35},
    {id:22,name:'钟表披萨（单片）',desc:'钟表小子亲手（？）转出来的披萨，每一口都准时抵达胃里。单片不配送，整张吃不完。',price:650,icon: clock_pizza, category: 'item',decs2:"+45好感度,+20行动点",affection:45,actionPoint:20},
    {id:23,name:'垃圾桶的尊严',desc:'把它摆上桌，它就不再是垃圾了。流萤郑重宣布：今后谁也不许往这里扔垃圾袋！（垃圾袋：？）',price:300,icon: trash_dignity, category: 'item',decs2:"+80好感度,-10行动点",affection:80,actionPoint:-10},
    {id:24,name:'好梦气泡饮',desc:'喝一口就想睡，醒来发现已经睡了八小时——赚了，今天也是好梦。',price:250,icon: gooddream_soda, category: 'item',decs2:"+10好感度,+20行动点",affection:10,actionPoint:20},

    // 新增装饰品
    {id:25,name:'「洞洞机」1:1仿真模型',desc:'1:1 还原的洞洞机模型，摆在房间相当气派。别问能不能真的打洞，问就是观赏用（bushi）',price:9000,icon: model_dongdong, category: 'item',tag:'decorations',allowedBuffTypes:['luck','ap'],affection:0,actionPoint:0,decs2:"提供行动点，运气值随机加成"},
    {id:26,name:'「灯塔」关节可动模型',desc:'关节可动的灯塔模型，放桌上一转就是一下午。流萤说，它像在给谁照亮回家的路。',price:8500,icon: model_lighthouse, category: 'item',tag:'decorations',allowedBuffTypes:['affection','luck'],affection:0,actionPoint:0,decs2:"提供好感度，运气值随机加成"},

    // 新增：零食饮品（食物 / 饮料，投喂要放到流萤头边）
    {id:27,name:'黄金蜜饼',desc:'奥赫玛限定的甜煎饼，最近火得连万敌都出来站台了。',price:950,icon: golden_honey_cake, category: 'item',decs2:"+70好感度,+25行动点",affection:70,actionPoint:25},
    {id:28,name:'吉姆•罗杰面包味汽水',desc:'面包味的汽水，喝一口就开始怀疑自己到底饿不饿。',price:320,icon: bread_soda, category: 'item',decs2:"+15好感度,+40行动点",affection:15,actionPoint:40},
    {id:29,name:'加钠润嘴烤肠',desc:'一根烤肠，一份咸到让人瞬间清醒的友情。',price:480,icon: spicy_sausage, category: 'item',decs2:"+35好感度,+30行动点",affection:35,actionPoint:30},

    // 新增：周边好物（小纪念品，放到流萤身边就行）
    {id:30,name:'金色徽章',desc:'一枚象征公正的徽章，别乱戴，容易被人当成药王秘传。',price:1100,icon: gold_badge, category: 'item',decs2:"+120好感度",affection:120,actionPoint:0},
    {id:31,name:'粉丝寄来的礼物',desc:'不知道哪位粉丝寄的，包装很认真，拆开全是心意（和一点灰）。',price:880,icon: fan_gift, category: 'item',decs2:"+90好感度,+15行动点",affection:90,actionPoint:15},
    {id:32,name:'叠好的照片',desc:'照片叠得整整齐齐，像是有人反复拿出来看过很多遍。',price:1300,icon: folded_photo, category: 'item',decs2:"+140好感度",affection:140,actionPoint:0},

    // 新增：整活杂货（这真的是能送人的东西吗？）
    {id:33,name:'垃圾气泡水',desc:'从垃圾桶里捞出来的气泡水，气泡确实还挺足的。',price:30,icon: trash_soda, category: 'item',decs2:"-40好感度,+45行动点",affection:-40,actionPoint:45},
    {id:34,name:'报纸',desc:'今天的报纸，头条写着「开拓者又在商店买垃圾」。',price:40,icon: newspaper, category: 'item',decs2:"+5好感度,+20行动点",affection:5,actionPoint:20},
    {id:35,name:'红土饲料',desc:'红土特产饲料，流萤看了沉默，萨姆看了想加餐。',price:60,icon: red_soil_feed, category: 'item',decs2:"-20好感度,+50行动点",affection:-20,actionPoint:50},

    // 新增：纪念装饰（永久加成，非消耗品）
    {id:36,name:'古旧的铃铛',desc:'摇起来叮当响，据说能召回走丢的好运（和走丢的开拓者）。',price:9200,icon: old_bell, category: 'item',tag:'decorations',allowedBuffTypes:['affection','luck'],affection:0,actionPoint:0,decs2:"提供好感度，运气值随机加成"},
    {id:37,name:'同心火铃',desc:'十王司的驱魔道具，铃声一响，岁阳和坏心情一起退散。',price:10500,icon: fire_bell, category: 'item',tag:'decorations',allowedBuffTypes:['ap','luck'],affection:0,actionPoint:0,decs2:"提供行动点，运气值随机加成"},
    {id:38,name:'岁阳•宝烛',desc:'点起来很长寿的宝烛，摆在桌上像一颗小小的太阳。',price:11500,icon: sun_candle, category: 'item',tag:'decorations',allowedBuffTypes:['affection','gold'],affection:0,actionPoint:0,decs2:"提供好感度，金币获取随机加成"},

    // 服装
    {id:101,name:'流萤&春日手信',desc:'据说很多人都喜欢这个服装',price:12000,icon: firefly_one, category: 'clothing', gameImg: fireflySpring},
    {id:102,name:'流萤&小不点',desc:'萝莉控？死刑o((>ω< ))o!',price:12000,icon: xbd, category: 'clothing', gameImg: smallBd},
    {id:103,name:'流萤&仲夏萤火之约',desc:'与萤火虫共舞的约定',price:12000,icon: zxyhzy, category: 'clothing',gameImg: fireflyZx},
    {id:104,name:'流萤&战斗服',desc:'老兵烧烤？',price:12000,icon: 'fa-solid fa-bread-slice', category: 'clothing',gameImg: fireflyWar},

]
// 行动点上限修复的一次性迁移标记（每档一次）：旧版本喂食会把「+行动点」错记进上限，
// 迁移时把被撑起来的上限收回基础值（详见 loadData 内注释）。
const AP_CAP_FIX_KEY = 'player_ap_cap_fix_v1'
// 好感度上升跨阶段时把新阶段写入长期记忆的「关系历程」；只记上升（掉档不回删里程碑）
function recordAffectionMilestones(prev, next) {
  try {
    const from = getAffectionStageIndex(prev)
    const to = getAffectionStageIndex(next)
    if (to <= from) return
    const mem = loadMemory()
    for (let i = from + 1; i <= to; i++) {
      appendMilestone(mem, AFFECTION_STAGES[i])
    }
    saveMemory(mem)
  } catch (e) {
    // 记里程碑失败不应影响好感度变更
  }
}

export const useInventoryStore = defineStore('inventory', {
  state: () => ({
    inventory: {},
    // 当前穿戴的服装ID（null 表示未穿戴）
    equippedClothingId: null,
    // 玩家好感度（默认 100，无上限，下限 0）
    affection: 100,
    // 行动点永久上限加成（属于「上限」的一部分；目前没有玩法发放，恒为 0。
    // ★ 喂食/使用食物加的「+行动点」是当前余额，不能再加到这里 —— 见 addActionPoint）
    actionBonus: 0,
    // 行动点余额（相对上限的差额，≤0；每 3 分钟自动恢复 +1 向 0 靠拢，享受「行动点恢复」加成倍率）
    actionRecover: 0,
  }),

  getters: {
    // 获取某一类别的商品列表（用于商店展示）
    shopItems: (state) => (category) => {
      return ALL_ITEMS.filter(item => item.category === category)
    },

    // 获取仓库中某一类别的商品列表（附带数量）
    warehouseItems: (state) => (category) => {
      return ALL_ITEMS
        .filter(item => item.category === category && (state.inventory[item.id] || 0) > 0)
        .map(item => ({
          ...item,
          count: state.inventory[item.id] || 0,
        }))
    },
    // 获取仓库中所有物品（附带数量）
    allWarehouseItems: (state) => {
      return ALL_ITEMS
        .filter(item => (state.inventory[item.id] || 0) > 0)
        .map(item => ({
          ...item,
          count: state.inventory[item.id] || 0,
        }))
    },
    // 获取玩家拥有的装饰品（tag === 'decorations'，用于永久加成）
    ownedDecorations: (state) => {
      return ALL_ITEMS
        .filter(item => item.tag === 'decorations' && (state.inventory[item.id] || 0) > 0)
        .map(item => ({
          ...item,
          count: state.inventory[item.id] || 0,
        }))
    },
    // 当前穿戴的服装（校验拥有，未穿戴或已失去返回 null）
    equippedClothing: (state) => {
      const id = state.equippedClothingId
      if (!id || (state.inventory[id] || 0) <= 0) return null
      return ALL_ITEMS.find(item => item.id === id) || null
    },
    // 可穿戴的服装（拥有且带主页立绘 gameImg）
    equippableClothings: (state) => {
      return ALL_ITEMS
        .filter(item => item.category === 'clothing' && item.gameImg && (state.inventory[item.id] || 0) > 0)
        .map(item => ({
          ...item,
          count: state.inventory[item.id] || 0,
        }))
    },
    // 兼容模板：代理到 goldStore
    currentGold() {
      const goldStore = useGoldStore()
      return goldStore.currentGold
    },
    // 兼容直接访问 store.gold 的写法
    gold() {
      const goldStore = useGoldStore()
      return goldStore.gold
    },
  },

  actions: {
    // 初始化（从 localStorage 恢复）
    loadData() {
      const goldStore = useGoldStore()
      // 先确保 goldStore 也加载过（处理旧存档迁移依赖顺序问题）
      goldStore.loadData()

      const saved = localStorage.getItem('game_inventory')
      if (saved) {
        try {
          const parsed = JSON.parse(saved)
          this.inventory = parsed.inventory ?? {}
          this.equippedClothingId = parsed.equippedClothingId ?? null
          // == 旧存档迁移：game_inventory 中可能还有 gold ==
          if (typeof parsed.gold === 'number' && !localStorage.getItem('game_gold_migrated')) {
            goldStore.setGold(parsed.gold)
            localStorage.setItem('game_gold_migrated', '1')
          }
          // == 旧存档迁移：服装 102/103 的 id 曾在某次版本更新中对调 ==
          // 旧版：102=仲夏萤火之约、103=小不点；新版：102=小不点、103=仲夏萤火之约。
          // 老玩家的存档里存的是旧 id，导致「买了小不点 → 更新后变成仲夏」。
          // 这里一次性把 inventory 与 equippedClothingId 里的 102/103 对调回来，且只执行一次。
          if (!localStorage.getItem('clothing_id_swap_migrated')) {
            const inv = this.inventory
            const v102 = inv[102] || 0
            const v103 = inv[103] || 0
            // 交换 102/103 的值（保留 0 时直接删除该键）
            if (v103 > 0) inv[102] = v103; else delete inv[102]
            if (v102 > 0) inv[103] = v102; else delete inv[103]
            // equippedClothingId 若是 102/103，也交换
            if (this.equippedClothingId === 102) this.equippedClothingId = 103
            else if (this.equippedClothingId === 103) this.equippedClothingId = 102
            localStorage.setItem('clothing_id_swap_migrated', '1')
          }
        } catch (e) {
          console.warn('读取存档失败，使用默认值')
        }
      }
      // 校验穿戴的服装是否仍拥有，若失去则自动脱下
      if (this.equippedClothingId && (this.inventory[this.equippedClothingId] || 0) <= 0) {
        this.equippedClothingId = null
      }
      // 加载好感度（默认 100，无上限）
      const affRaw = localStorage.getItem('player_affection')
      if (affRaw) {
        try {
          const v = JSON.parse(affRaw)
          if (typeof v === 'number') this.affection = clampAffection(v)
          else if (v && typeof v.affection === 'number') this.affection = clampAffection(v.affection)
        } catch (e) {}
      } else {
        this.affection = 100
        localStorage.setItem('player_affection', '100')
      }
      // 加载行动点加成（默认 0）
      const apRaw = localStorage.getItem('player_action_bonus')
      if (apRaw) {
        try {
          const v = JSON.parse(apRaw)
          if (typeof v === 'number') this.actionBonus = v
        } catch (e) {}
      }
      // 加载行动点恢复累计（默认 0）
      const arRaw = localStorage.getItem('player_action_recover')
      if (arRaw) {
        try {
          const v = JSON.parse(arRaw)
          if (typeof v === 'number') this.actionRecover = v
        } catch (e) {}
      }
      // == 旧存档修正：喂食/使用「+行动点」的物品时，旧代码把数值加进了 actionBonus（永久上限），
      //    导致行动点上限被食品越喂越高（2026-12-24 修）。这里一次性收回：
      //    上限恢复为基础值(50+等级×10)，当前行动点按原值夹到 [0, 基础上限]，用 actionRecover 记账。
      if (!localStorage.getItem(AP_CAP_FIX_KEY)) {
        const oldBonus = Number(this.actionBonus) || 0
        if (oldBonus !== 0) {
          const cap = getBaseActionCap()
          const current = cap + oldBonus + (Number(this.actionRecover) || 0)
          const fixed = Math.max(0, Math.min(cap, current))
          this.actionBonus = 0
          this.actionRecover = fixed - cap
          localStorage.setItem('player_action_bonus', '0')
          localStorage.setItem('player_action_recover', String(this.actionRecover))
        }
        localStorage.setItem(AP_CAP_FIX_KEY, '1')
      }
      // 首次运行或加载失败，会自动用 state 默认值，并保存一次
      this.saveData()
    },

    //保存到 localStorage
    saveData() {
      localStorage.setItem('game_inventory', JSON.stringify({
        inventory: this.inventory,
        equippedClothingId: this.equippedClothingId,
      }))
    },

    // 发放/增加物品（开箱、活动赠送等）；true=成功（含部分成功），false=商品不存在
    grantItem(itemId, quantity = 1) {
      const item = ALL_ITEMS.find(i => i.id === itemId)
      if (!item) return false
      const qty = Math.max(0, Math.floor(Number(quantity) || 0))
      if (qty <= 0) return false
      this.inventory[itemId] = (this.inventory[itemId] || 0) + qty
      this.saveData()
      playSfx('gain') // 获得物品的"叮咚"（开箱、活动赠送都打这儿过）
      return true
    },

    // 按 id 读取商品定义（开箱池构建等场景需要全量商品表）
    getItemById(itemId) {
      return ALL_ITEMS.find(i => i.id === itemId) || null
    },

    // 穿戴服装（仅允许已拥有且带主页立绘的服装）
    equipClothing(itemId) {
      const item = ALL_ITEMS.find(i => i.id === itemId)
      if (!item || item.category !== 'clothing' || !item.gameImg) {
        return { success: false, msg: '该服装无法穿戴' }
      }
      if ((this.inventory[itemId] || 0) <= 0) {
        return { success: false, msg: '尚未拥有该服装' }
      }
      this.equippedClothingId = itemId
      this.saveData()
      return { success: true, msg: `已穿戴「${item.name}」` }
    },

    // 脱下服装
    unequipClothing() {
      this.equippedClothingId = null
      this.saveData()
      return { success: true, msg: '已更换服装' }
    },

    //购买
    buyItem(itemId, quantity = 1) {
      const goldStore = useGoldStore()
      const tasksStore = useTasksStore()
      const item = ALL_ITEMS.find(i => i.id === itemId)
      if (!item) {
        alert('商品不存在')
        return false
      }
      // 服装只能购买一次
      if (item.category === 'clothing'){
        if(this.inventory[itemId]&&this.inventory[itemId]>0){
          alert("不可重复购买")
          return false
        }
        quantity = 1
      }
      // ★ 好感度阶段折扣必须在这里应用 —— 这里是**真正的扣费点**。
      //   只改界面展示会造成「看着便宜、扣的是原价」，是最招骂的一类 bug。
      //   shop.vue 那边用同一个 applyShopDiscount() 算显示价，两边同源才对得上（2026-10-09）
      const unitPrice = applyShopDiscount(item.price, this.affection)
      const totalCost = unitPrice * quantity
      // 用 goldStore.spendGold 统一扣费（自动检查余额 + 持久化）
      if (!goldStore.spendGold(totalCost, `购买${item.name}`)) {
        alert('金币不足！')
        return false
      }
      this.inventory[itemId] = (this.inventory[itemId] || 0) + quantity
      this.saveData()
      // 同步任务统计
      tasksStore.loadData()
      tasksStore.addStat('totalShopBuys', quantity)
      tasksStore.addStat('totalShopGold', totalCost)
      this._syncCollectStats(tasksStore)
      return true
    },

    //使用（消耗一个）
    useItem(itemId) {
      const tasksStore = useTasksStore()
      const item = ALL_ITEMS.find(i => i.id === itemId)
      if (!item) {
        alert('商品不存在')
        return false
      }
      if (!this.inventory[itemId] || this.inventory[itemId] <= 0) {
        alert('库存不足')
        return false
      }
      // 减库存
      this.inventory[itemId] -= 1
      if (this.inventory[itemId] === 0) {
        delete this.inventory[itemId]
      }
      this.saveData()
      // 应用好感度 / 行动点变化到 localStorage（供 Home 页面读取）
      this._applyPlayerStats(item)
      // 同步收集类统计
      tasksStore.loadData()
      this._syncCollectStats(tasksStore)
      return true
    },

    // 内部：根据物品的 affection / actionPoint 字段更新玩家状态
    _applyPlayerStats(item) {
      const aff = this._resolveStat(item.affection)
      const ap = this._resolveStat(item.actionPoint)
      if (aff === 0 && ap === 0) return
      // 好感度：必须走统一的 changeAffection()。
      // 旧写法在这里「直连加减」，等于把装饰品买的「好感度增长 +N%」倍率整个绕过去了 ——
      // 结果就是玩家花钱买的加成只对挂机/签到生效、对用物品无效（2026-10-08 修）。
      // changeAffection 内部已处理：只对正数乘倍率、clamp 到 [-999, 2000]、写盘、记跨档里程碑。
      if (aff !== 0) changeAffection(aff)
      // 行动点：加到「当前余额」（actionRecover），不是加「上限」（actionBonus）。
      // 旧写法把 ap 加进 actionBonus，结果每喂一份加行动点的食物，行动点上限也跟着涨（2026-12-24 修）。
      if (ap !== 0) this.addActionPoint(ap)
    },

    // 增减当前行动点（食物/物品的 ±行动点）：只动余额，不动上限；
    // 结果夹在 [0, 上限] 内 —— 已满时再喂不会溢出，扣减也不会跌破 0。
    addActionPoint(delta) {
      const d = Number(delta) || 0
      if (d === 0) return
      const cap = getBaseActionCap()
      const bonus = this.actionBonus || 0
      const maxAction = cap + bonus
      const current = maxAction + (this.actionRecover || 0)
      const next = Math.max(0, Math.min(maxAction, current + d))
      this.actionRecover = next - maxAction
      localStorage.setItem('player_action_recover', String(this.actionRecover))
      this.saveData()
    },

    // 内部：解析字段，数值直接返回，数组在 [min,max] 范围内随机整数
    _resolveStat(field) {
      if (Array.isArray(field)) {
        const min = field[0]
        const max = field[1]
        if (typeof min !== 'number' || typeof max !== 'number') return 0
        const lo = Math.min(min, max)
        const hi = Math.max(min, max)
        return Math.floor(Math.random() * (hi - lo + 1)) + lo
      }
      return typeof field === 'number' ? field : 0
    },

    // 行动点恢复：累加到 actionRecover（响应式）并持久化
    // gain 已含「行动点恢复」加成倍率，由调用方计算
    recoverActionPoint(gain) {
      if (typeof gain !== 'number' || gain <= 0) return
      this.actionRecover = (this.actionRecover || 0) + gain
      localStorage.setItem('player_action_recover', String(this.actionRecover))
      this.saveData()
    },

    // 消耗行动点（用于开局等）：只扣「当前余额」(actionRecover)，绝不动上限 (actionBonus)
    // 当前行动点 = 基础上限(cap) + actionBonus + actionRecover
    spendActionPoint(amount) {
      if (typeof amount !== 'number' || amount <= 0) return { success: false, msg: '消耗数量无效' }
      const cap = getBaseActionCap()
      const bonus = this.actionBonus || 0
      const recover = this.actionRecover || 0
      const maxAction = cap + bonus
      const total = maxAction + recover
      if (total < amount) {
        return { success: false, msg: `行动点不足（需 ${amount}，当前 ${total}）` }
      }
      // 只用「恢复余额」记账（可扣到负数，不会跌破 0：total ≥ amount 已保证 recover - amount ≥ -maxAction）
      this.actionRecover = Math.max(-maxAction, recover - amount)
      localStorage.setItem('player_action_recover', String(this.actionRecover || 0))
      this.saveData()
      return { success: true, msg: `消耗 ${amount} 行动点` }
    },

    // 出售（半价，消耗一个）
    sellItem(itemId) {
      const goldStore = useGoldStore()
      const tasksStore = useTasksStore()
      if (!this.inventory[itemId] || this.inventory[itemId] <= 0) {
        alert('库存不足')
        return false
      }
      const item = ALL_ITEMS.find(i => i.id === itemId)
      if (!item) return false
      const income = Math.floor(item.price * 0.5)
      goldStore.addGold(income, `出售${item.name}`)
      this.inventory[itemId] -= 1
      if (this.inventory[itemId] === 0) {
        delete this.inventory[itemId]
      }
      this.saveData()
      // 同步收集类统计
      tasksStore.loadData()
      this._syncCollectStats(tasksStore)
      return true
    },

    // 内部：同步服装/物品数量到任务收集类统计
    _syncCollectStats(tasksStore) {
      let clothCount = 0
      let itemCount = 0
      const inv = this.inventory || {}
      Object.entries(inv).forEach(([id, qty]) => {
        const idNum = Number(id)
        if (idNum >= 100 && idNum < 200) {
          clothCount += qty > 0 ? 1 : 0
        } else if (idNum >= 1 && idNum < 100) {
          itemCount += qty || 0
        }
      })
      tasksStore.setStat('totalClothCount', clothCount)
      tasksStore.setStat('totalItemCount', itemCount)
    },
  },
})

// 读取某类永久加成的总倍率（1 + sum(value)/100），typeKey: 'affection' | 'ap' | 'gold' | 'luck'
export const getBuffMultiplier = (typeKey) => {
  if (typeof window === 'undefined' || !window.localStorage) return 1
  const raw = localStorage.getItem('player_selected_buffs')
  if (!raw) return 1
  let list = []
  try { list = JSON.parse(raw) || [] } catch (e) { return 1 }
  let sum = 0
  for (const sb of list) {
    if (sb && sb.typeKey === typeKey && typeof sb.value === 'number') sum += sb.value
  }
  return 1 + sum / 100
}

// 修改玩家好感度（下限 -999、上限 2000；正向增长享受「好感度增长」加成倍率），返回最新好感度。
// ★ 这是好感度唯一的写入入口 —— 任何新增来源都必须调它，别自己改 store.affection，
//   否则会漏掉倍率 / clamp / 跨档里程碑这三件事（用物品那条路就是这么漏的，2026-10-08 修）。
// skipBuff=true 时跳过「好感度增长」倍率（兑换码奖励等固定值场景用），默认 false 不影响原有调用
export const changeAffection = (amount, skipBuff = false) => {
  const store = useInventoryStore()
  if (typeof amount !== 'number' || amount === 0) return store.affection
  let delta = amount
  if (amount > 0 && !skipBuff) delta = Math.round(amount * getBuffMultiplier('affection'))
  const prevAff = store.affection
  store.affection = clampAffection(store.affection + delta)
  localStorage.setItem('player_affection', String(store.affection))
  recordAffectionMilestones(prevAff, store.affection)
  // ★ 广播「好感度变了」，让界面飘一个 +N / -N 的反馈。
  //   以前只有主页按住才看得到数字，玩家根本感受不到自己在变好（2026-10-09）。
  //   delta 取 clamp 之后的**实际**变化量：贴到上下限时不会飘出「+50」却一点没涨。
  try {
    const real = store.affection - prevAff
    if (real !== 0) {
      window.dispatchEvent(new CustomEvent('affection-change', {
        detail: { delta: real, value: store.affection },
      }))
    }
  } catch (e) {
    /* 非浏览器环境（测试 / SSR）忽略 */
  }
  return store.affection
}

// 读取当前好感度（默认 100）
export const getCurrentAffection = () => useInventoryStore().affection

//  行动点口径（单一来源） 
//   当前行动点 = 基础上限(cap) + actionBonus + actionRecover
//   上限        = 基础上限(cap) + actionBonus
//   （actionBonus 是永久上限扩展，目前无玩法发放、恒为 0；actionRecover 是相对上限的余额，≤0 可为负）
//   ★ 食物/物品的 ±行动点只走 addActionPoint() 写 actionRecover，绝不能动 actionBonus（那会改上限）。
//
// 原先「等级 → 基础上限」这段在 App.vue / Chess.vue / GuessWord.vue / inventory.js
// 各抄了一份，连 BASE_ACTION_POINT / ACTION_POINT_PER_LEVEL 都各定义一遍 ——
// 改数值时极易漏改。统一收敛到这里（2026-10-09）。
export const LEVEL_KEY = 'player_level_data'
export const BASE_ACTION_POINT = 50
export const ACTION_POINT_PER_LEVEL = 10

// 玩家等级（存档损坏 / 字段异常一律按 0 级）
function getPlayerLevel() {
  let level = 0
  try {
    const p = JSON.parse(localStorage.getItem(LEVEL_KEY) || '{}')
    if (typeof p.level === 'number') level = p.level
  } catch (e) {
    /* 存档损坏按 0 级 */
  }
  return level
}

// 基础上限（不含物品加成 / 恢复余额）
export function getBaseActionCap() {
  return BASE_ACTION_POINT + getPlayerLevel() * ACTION_POINT_PER_LEVEL
}