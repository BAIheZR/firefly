// 萤火火花（三盏轮盘）配置：规则 / 卡牌 / 变数 / 商店 / 台词
// 名词统一用「火光」版：灯盏、焰度、灼度、熄灭、同熄、星火盏、萤火牌、萤火变数、蜡烛、超燃。
// 交互与界面布局参照《酒鬼女神的酒诡》，但数值、角色卡与奖励保持本项目设定。

export const SPARK_RULES = {
  burnMax: 20,             // 初始默认灼度上限（可被「静心」压低）
  burnMinMax: 8,           // 灼度上限最低压到多少，防止被刷成负数
  lanternMin: 1,           // 单盏焰度下限
  lanternMax: 36,          // 段位发盏范围的单盏「基础」上限（不是硬封顶：萤火牌 / 变数放大与追加可超过 36，不设上限，仅保底 1）
  lanternCount: 3,         // 灯盘默认盏数
  lanternCountLess: 2,     // 「少一盏」变数下的盏数
  specialChance: 0.12,     // 一盏灯盏成为「星火盏」的概率
  handMax: 10,             // 手牌上限
  handStart: 0,            // 起手无手牌，全部从牌堆抽
  variantEvery: 3,         // 萤宝每喝满 3 盏，触发一次「萤火变数」（规则变化）
  suddenRatio: 0.7,        // 「一线熄」变数：双方上限压到当前上限的 70%
  overdrinkMargin: 10,     // 超燃：超过上限 10 点及以上
  overdrinkCap: 40,        // 灼度最多记到 上限 + 40，避免无限累加
  candlesMax: 2,           // 蜡烛存放上限（最多 2 根；默认 0 根，须在商店购买，等级只提高可存放数）
  levelMax: 20,            // 等级上限
  expPerLevel: 50,         // 每级升级所需经验基数（level * 50）
  burnPerLevel: 1,         // 每级提升的灼度上限（Lv1 20 → Lv20 39）
  cardLevelMax: 3,         // 萤火牌强化最高等级
  chipsDivisor: 6,         // 筹码唯一来源：喝下灯盏得 floor(焰度 / 6) 枚筹码（向下取整，小数部分一律舍去）
  aiFloorGap: 6,           // 加法兜底：AI 上限至少比玩家当前上限高 6
  aiRoundStep: 2,          // AI 上限每 2 轮 +1
  maxUpAmount: 5,          // 商店「炼火淬火」每次提升的上限
  doubleVariantAt: 2,      // 萤宝第 N 次触发变数后，开始叠加「双重梵诡」
  doubleVariantRound: 4,   // 持久局兜底：打到第 N 轮仍未双重时补上第二条
}

// 四段位固定表（对齐参考游戏 4 个剧情等级的阶梯）
// AI 上限只由段位决定，不乘玩家任何数值。
// light / strong 是该段位灯盏焰度的「淡 ~ 烈」整段范围（闭区间整数）：
// 段内再平分两档——淡档取范围下半段、烈档取范围上半段，各自在档位内随机取整数。
// 初酌 1~3 → 淡 1~2 / 烈 3；渐酣 2~8 → 淡 2~5 / 烈 6~8；
// 大醉 4~15 → 淡 4~9 / 烈 10~15；酩酊 7~36 → 淡 7~21 / 烈 22~36。
// 36 只是这段「基础发盏范围」的上限；萤火牌与变数对焰度的放大 / 追加不设上限。
export const SPARK_STAGES = [
  { id: 1, name: '初酌', minLevel: 1,  maxLevel: 5,  aiMax: 26,  light: 1, strong: 3 },
  { id: 2, name: '渐酣', minLevel: 6,  maxLevel: 10, aiMax: 56,  light: 2, strong: 8 },
  { id: 3, name: '大醉', minLevel: 11, maxLevel: 15, aiMax: 104, light: 4, strong: 15 },
  { id: 4, name: '酩酊', minLevel: 16, maxLevel: 20, aiMax: 168, light: 7, strong: 36 },
]

// 每轮三盏的组合权重（对齐参考 45/45/5/5）；组合只决定这一轮三盏里淡/烈各几盏，不产筹码
export const SPARK_COMBOS = [
  { id: 'l3',   label: '三淡',     weight: 5,  lights: 3, strongs: 0 },
  { id: '1s2l', label: '一烈两淡', weight: 45, lights: 2, strongs: 1 },
  { id: '2s1l', label: '两烈一淡', weight: 45, lights: 1, strongs: 2 },
  { id: 's3',   label: '三烈',     weight: 5,  lights: 0, strongs: 3 },
]

export const SPARK_REWARD = {
  win: 180,                // 胜利金币（走 addGold，自动计入「今天赚取金币」）
  draw: 80,                // 同熄（平局）金币
  lose: 40,                // 失败安慰奖
  overdrinkBonus: 60,      // 超燃胜利（把萤宝推到超上限 10+）额外金币
  roundBonus: 8,           // 长局加成：每 1 轮额外金币
  candleBonus: 40,         // 蜡烛补贴：每消耗 1 根蜡烛额外金币
  dailyWinBonus: 120,      // 每日前 N 场胜利额外金币
  dailyWinGames: 3,
  affWin: 8,               // 胜利好感度（走 takeDailyQuota('game')）
  affLose: 3,              // 失败好感度
}

// 10 张角色卡 = 10 个技能。art 对应 src/images/game/fireflySpark 下 card_<art>.*
// cost = 灼度要求（核心博弈：越醉越强、越强越险，灼度不够打不出高费牌）
// upgrades = 商店强化后的逐级效果（Lv.1 / Lv.2 / Lv.3）
// weight = 抽牌权重（越大越容易抽到）；总权重：Lv.11 前 98（静心不进入牌池），Lv.11 起 100
// unlockLevel = 等级解锁门槛：未达到等级前该牌不会进入抽牌池（静心 Lv.11 解锁）
//
// 卡牌强度按「概率表」分档（权重越高越常见 → 越偏辅助 / 数值越小；权重越低越稀有 → 效果越强）：
//   常见档（概率 ≥ 14%）：观火 18、换盏 16、掀盏 14
//   中频档（概率 8~12%）：移花接木 12、硬扛 12、压焰 10、火上浇油 8
//   稀有档（概率 ≤ 5%）：反客为主 5、有难同当 3、静心 2
// 同类型卡牌每轮限用 1 次（由 sparkGame 引擎校验，下一轮重置）。
export const SPARK_CARDS = [
  { id: 'walter',     art: 'card_walter',       char: '瓦尔特',      skill: '观火',     cost: 0,  weight: 18, targets: 0, hint: '查看三盏灯盏的焰度（仅自己可见）',
    upgrades: ['查看三盏焰度', '无视「灯火脑雾」看全部', '看全部并额外抽 1 张'] },
  { id: 'yinlang',    art: 'card_yinlang',      char: '银狼',        skill: '换盏',     cost: 0,  weight: 16, targets: 1, hint: '倒掉一盏灯盏，重新发一盏',
    upgrades: ['重发一盏（焰度重新随机）', '重发的一盏焰度 −4', '重发的一盏焰度 −8'] },
  { id: 'yinlang999', art: 'card_yinlang999',   char: '银狼LV.999',  skill: '移花接木', cost: 4,  weight: 12, targets: 2, hint: '交换两盏灯盏的焰度',
    upgrades: ['交换两盏焰度', '交换后较低一盏 −5', '交换后较低一盏 −10'] },
  { id: 'tuozheW',    art: 'card_tuozhe_woman', char: '开拓者·星',   skill: '掀盏',     cost: 2,  weight: 14, targets: 1, hint: '掀翻一盏灯盏作废，之后不再补发',
    upgrades: ['掀翻一盏作废', '掀翻并抽 1 张', '掀翻并抽 2 张'] },
  { id: 'tuozheM',    art: 'card_tuozhe_man',   char: '开拓者·穹',   skill: '硬扛',     cost: 4,  weight: 12, targets: 0, hint: '本回合自己喝下的灼度只算一半',
    upgrades: ['本回合灼度算 1/2', '本回合灼度算 1/3', '本回合灼度算 1/4'] },
  { id: 'ji',         art: 'card_ji',           char: '姬子',        skill: '压焰',     cost: 6,  weight: 10, targets: 1, hint: '选一盏灯盏压火，焰度 −7',
    upgrades: ['焰度 −7', '焰度 −11', '焰度 −16'] },
  { id: 'danheng',    art: 'card_danheng',      char: '丹恒',        skill: '静心',     cost: 30, weight: 2,  targets: 0, unlockLevel: 11, hint: 'Lv.11 解锁：自身灼度 −15，本局灼度上限永久 −5',
    upgrades: ['灼度 −15，上限 −5', '灼度 −22，上限 −3', '灼度 −30，上限 −2'] },
  { id: 'liuying',    art: 'card_liuying',      char: '流萤',        skill: '火上浇油', cost: 8,  weight: 8,  targets: 1, hint: '选一盏灯盏添火，焰度 ×2（不设上限，可超过 36）',
    upgrades: ['焰度 ×2（不设上限）', '焰度 ×3（不设上限）', '焰度 ×4（不设上限）'] },
  { id: 'kafuka',     art: 'card_kafuka',       char: '卡芙卡',      skill: '反客为主', cost: 10, weight: 5,  targets: 1, hint: '令萤宝立刻喝下这盏，且本回合不再选盏',
    upgrades: ['萤宝喝下并跳过选盏', '并额外抽 1 张', '并额外抽 2 张'] },
  { id: 'xilian',     art: 'card_xilian',       char: '昔涟',        skill: '有难同当', cost: 12, weight: 3,  targets: 0, hint: '本回合自己喝下的灼度 50% 转给萤宝',
    upgrades: ['50% 灼度转给萤宝', '65% 灼度转给萤宝', '80% 灼度转给萤宝'] },
]

export const SPARK_CARD_MAP = Object.fromEntries(SPARK_CARDS.map((c) => [c.id, c]))

// 局内商店（对饮间隙用「萤火筹码」消费，参考《酒鬼女神的酒诡》酒吧探索环节）
// price 为基础价，每买一次同商品按 step 递增；stock 为单局限购次数（Infinity 表示不限）
export const SPARK_SHOP_ITEMS = [
  { id: 'maxUp',        name: '炼火淬火', icon: 'fa-fire',        desc: '本局灼度上限 +5',          price: 18, step: 8,  stock: 3 },
  { id: 'cardUp',       name: '强化萤火牌', icon: 'fa-wand-magic-sparkles', desc: '选一张手牌升 1 级（最高 Lv.3）', price: 22, step: 10, stock: Infinity },
  { id: 'rerollLights', name: '换一批灯',  icon: 'fa-shuffle',    desc: '重新生成这一杯的三盏焰度',  price: 14, step: 6,  stock: Infinity },
  { id: 'clearVariant', name: '驱散诡计',  icon: 'fa-ban',        desc: '清除萤宝当前的诡计（含双重）', price: 26, step: 10, stock: Infinity },
  { id: 'candle',       name: '添一根蜡烛', icon: 'fa-diamond',   desc: '蜡烛 +1（默认 0 根，须商店购买；存放上限随等级提高，最多 2 根）', price: 16, step: 0,  stock: 2 },
]

// 萤火变数（萤宝的诡计）：萤宝每喝满 3 盏换一条，替换后立刻生效
export const SPARK_VARIANTS = [
  { id: 'reveal',   name: '亮灯明牌', desc: '所有灯盏的焰度全部公开' },
  { id: 'bias',     name: '萤宝偏心', desc: '同熄（平局）时判你获胜' },
  { id: 'raging',   name: '火势渐旺', desc: '新发灯盏的焰度 +25%（不设上限）' },
  { id: 'less',     name: '少一盏',   desc: '灯盘只补到 2 盏' },
  { id: 'wind',     name: '风助火势', desc: '低于本段位烈档下限的新盏，抬到烈档上限的 1.4~2 倍（不设上限）' },
  { id: 'backfire', name: '回火',     desc: '萤宝喝下灯盏时余火溅到你身上，你也承受该盏 30% 的灼度' },
  { id: 'triple',   name: '三叠火',   desc: '新发灯盏焰度 ×1.5，星火盏概率翻倍（不设上限）' },
  { id: 'sudden',   name: '一线熄',   desc: '双方灼度上限压到当前上限的 70%，更容易熄灭' },
  { id: 'fog',      name: '灯火脑雾', desc: '「观火」只能看清 1 盏灯盏' },
  { id: 'mash',     name: '烈酿',     desc: '本局新发三盏中随机一盏的焰度 = 萤宝当前灼度的一半（向下取整）' },
]

// 开场剧情（点击「好吧，开盏」后播放；纯文字 + 程序化光效 + 静态图 CSS 动效，零视频 / 零动画素材）
// scene：lanterns 暗场三盏灯 / cards 萤火牌展示 / devnote 开发者留言 / ignite 点火
// who：旁白 / 流萤 / 开发者留言；card: true 的句子显示在中央留言卡上（逐句累积）
// choice：该句打完后出现选项，选中先播 reply，再点一下进入下一句；选项带 exit: true 时读完 reply 即退出小游戏
// final: true 的最后一句打完后显示「点火 · 开始这一局 / 先看规则」
export const SPARK_STORY = [
  { scene: 'lanterns', who: '旁白', text: '夜深了，房间里的灯一盏盏暗下去，只剩萤火台还亮着微光。' },
  { scene: 'lanterns', who: '流萤', text: '老大，还没睡呀？正好……我最近弄到一个小玩意儿，想找你一起试试。' },
  { scene: 'lanterns', who: '流萤', text: '你看，三盏灯。每盏里面都藏着不一样的焰度——有的暖，有的冷，有的看一眼就烫手。不过亮出来之前，谁也说不准。' },
  { scene: 'lanterns', who: '流萤', text: '规则很简单：你点一盏自己喝下，剩下的由我凭自己的判断挑。谁先烧到自己的上限，谁就「熄灭」。放心，只是灯灭，不会真的烫到老大的。' },
  {
    scene: 'lanterns',
    who: '流萤',
    text: '听起来还行吗？愿意陪萤宝试一局？',
    choice: [
      { label: '听起来有点意思。', reply: '那就好。我还怕老大觉得太孩子气呢。' },
      { label: '我会手下留情的。', reply: '真的吗？那可别第一轮就自己烧到自己哦。' },
      { label: '输了可不许赖账。', reply: '才不会赖账。倒是老大，要说话算话。' },
    ],
  },
  { scene: 'cards', who: '流萤', text: '光靠猜太碰运气，所以我准备了一些萤火牌——观火、换盏、压焰、移花接木……用对了能翻局。' },
  { scene: 'cards', who: '流萤', text: '烧得越深，能用的牌越强，可离熄灭也越近；同一种牌每轮只能打出一张，记得算好。' },
  { scene: 'cards', who: '流萤', text: '还有「星火盏」：每盏灯有大约一成二的概率带着星火，喝下它能多抽一张牌。不用刻意等，顺手带走就好。' },
  { scene: 'cards', who: '流萤', text: '喝下的灯盏还会按焰度攒下萤火筹码，对饮间隙能在萤火商店提升上限、强化牌、换灯、添蜡烛。' },
  { scene: 'devnote', card: true, who: '开发者留言', text: '老大，这段是开发者托我转交的。' },
  { scene: 'devnote', card: true, who: '开发者留言', text: '各位，这是我托萤宝交给你的，当你看见这个的时候，说明开发者正在摸鱼中。。。，在此，我需要向大家坦白几件事' },
  { scene: 'devnote', card: true, who: '开发者留言', text: '1.玩法和数值都还在打磨：哪张牌太强、哪个段位不平衡、哪句话不对味，都欢迎直接告诉开发者，或者直接在群里面@开发者就好' },
  { scene: 'devnote', card: true, who: '开发者留言', text: '2.由于人数的缺少，所以就将列车组的大家和星核猎手的大部分成员请了过来助阵' },
  { scene: 'devnote', card: true, who: '开发者留言', text: '3.你说小三月和刃哪里去了? 抱歉，我也不知道' },
  { scene: 'devnote', card: true, who: '开发者留言', text: '4.由于我的技能不足，所以如果有会ai生成视频，动画的可以尝试联系@开发者 这也是该小游戏后面的改善计划中的重中之重' },
  { scene: 'devnote', card: true, who: '开发者留言', text: '好了，我不多说了，谢谢陪萤宝玩到这里的每一位开拓者。' },
  {
    scene: 'devnote',
    who: '流萤',
    text: '……念完了。老大，准备好了吗？',
    choice: [
      { label: '准备好了', reply: '那就好。萤宝也准备好啦——先挑一盏灯吧。' },
      { label: '还没有', reply: '不急。先看看规则、缓一缓都行，萤宝就在这儿等着老大。', exit: true },
    ],
  },
  { scene: 'ignite', who: '流萤', text: '那就开始点第一把火吧。', final: true },
]

// 流萤（萤宝）台词
export const SPARK_LINES = {
  greet: [
    '三盏灯盏都摆好啦，你先选吧～',
    '今晚的三盏灯盏，萤宝已经点着了哦。',
  ],
  refuse: [
    '诶…这就走啦？那萤宝先替你留着这盏灯～',
    '不要嘛…下次一定要陪萤宝喝到天亮哦。',
  ],
  self: [
    '这盏看起来不烫，萤宝先暖暖手～',
    '唔…火候刚好，那我就不客气啦。',
    '这盏应该还好…吧？',
  ],
  selfHigh: [
    '呜…这盏好烫…！',
    '唔…萤宝好像选错灯盏了…',
  ],
  variant: [
    '咦？灯火变了呢，规则也跟着变啦。',
    '灯盘上起了一阵风，新的诡计来了～',
  ],
  highBurn: [
    '哇，这一口有点猛呢～',
    '小心呀，灼度快满了哦。',
  ],
  candle: [
    '呼…还好留了一根蜡烛，这口不算数哦。',
    '蜡烛替你挡了一回，可要悠着点呀。',
  ],
  overdrinkWin: [
    '呜哇…萤宝被烧得冒出灵魂啦，超燃胜利！',
    '太烫了太烫了…这局被你赢了个彻底～',
  ],
  overdrinkLose: [
    '嘿嘿…你连蜡烛都烧穿了，这回真醉倒啦。',
    '烧过头咯…下次别逞强呀，萤宝等你再来～',
  ],
  playerWin: [
    '呜…萤宝先熄灭了，这局你赢啦。',
    '好烫…萤宝认输，金币归你啦～',
  ],
  playerLose: [
    '嘿嘿，你先熄灭了哦，下次再陪萤宝玩～',
    '这局萤宝赢啦，不过你也很厉害呢。',
  ],
  draw: [
    '咦…我们同时熄灭了，算平局吧～',
    '同熄啦，这局谁也没占到便宜呢。',
  ],
}

export function pickLine(list, rng = Math.random) {
  if (!Array.isArray(list) || !list.length) return ''
  return list[Math.floor(rng() * list.length)]
}
