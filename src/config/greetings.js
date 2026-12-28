// 人物问候语文案库
// 所有触发在 Home.vue 统一节流 6 秒（每条文字每隔 6s 才能重新触发）

import { AFFECTION_STAGES, getAffectionStageIndex } from './affectionStages'
import { getFestival } from './festivals'

//  每日登录时段问候（按现实时间，当天首次登录显示一次） 
const GREETINGS_BY_PERIOD = {
  morningEarly: ['早上好啊宝宝，今天你也起的很早呢'],   // 06:00 - 09:59
  morningLate:  ['早上好啊宝宝，吃饭了吗'],              // 10:00 - 10:59
  noon:         ['中午好啊，宝宝，吃中午饭了吗'],         // 11:00 - 13:59
  afternoon:    ['到中午了呢，今天你想要做什么呢'],        // 14:00 - 17:59
  evening:      ['这么晚才上线吗，宝宝你今天过的怎么样'],  // 18:00 - 05:59
}

//  特殊节日（key 为 festivals.js 返回的节日名，农历节日自动换算） 
const FESTIVAL_GREETINGS = {
  // 公历节日
  '元旦':       ['新年快乐！新的一年也要一起度过哦', '元旦快乐宝宝，今年第一句祝福留给你'],
  '情人节':     ['情人节快乐，今天可以只陪着我吗？', '今天街上都是花，可我只想看着你'],
  '白色情人节': ['白色情人节快乐～今天我准备了回礼', '该我回礼啦宝宝，收下吧'],
  '学雷锋日':   ['今天是学雷锋日呢，宝宝也去帮帮别人吧', '做好事的日子，我也想像你一样温柔'],
  '妇女节':     ['妇女节快乐，今天辛苦的女生都该被好好照顾', '今天要对自己好一点哦宝宝'],
  '植树节':     ['植树节快乐，我们也在心里种一棵树吧', '种一棵树，等它慢慢长大，像我们一样'],
  '劳动节':     ['劳动节快乐，今天先放下手里的事休息一下吧', '忙了这么久，今天陪我歇一歇好不好'],
  '青年节':     ['青年节快乐，宝宝永远都是最好的年纪', '年轻的你，眼里有光呢'],
  '520':        ['520快乐，有些话想对你说很久了…', '今天想说三个字，你猜是什么'],
  '儿童节':     ['儿童节快乐，今天你可以当一天小朋友', '宝宝过节啦，糖给你，我也给你'],
  '建党节':     ['今天是建党节，愿山河一直安宁', '这样的日子，也值得安静地记住'],
  '建军节':     ['建军节快乐，谢谢那些守护我们的人', '有人替我们挡着风雨，真好'],
  '教师节':     ['教师节快乐，记得谢谢教过你的人', '今天给老师发句问候吧宝宝'],
  '国庆节':     ['国庆快乐！举国同庆的日子，也想和你一起过', '放假啦宝宝，想去哪里看看吗'],
  '程序员节':   ['今天是程序员节，辛苦写代码的你啦', '今天不许再敲代码了，陪我一会儿'],
  '平安夜':     ['平安夜快乐，给你准备了苹果', '今晚要平平安安的，我陪你'],
  '圣诞节':     ['圣诞快乐！今晚一起过吗？', '圣诞快乐宝宝，礼物藏在你枕头下面'],
  '跨年夜':     ['跨年啦，今年最后一天也要在一起', '新的一年，我还想第一个见到你'],
  // 农历节日
  '除夕':       ['除夕快乐，今晚的灯火都为你亮着', '守岁啦宝宝，我们一起等到新年'],
  '春节':       ['春节快乐！新的一年也要牵着我的手', '过年啦宝宝，压岁钱我偷偷塞给你了'],
  '元宵节':     ['元宵节快乐，汤圆甜不甜？', '今天要吃汤圆哦，团团圆圆的'],
  '龙抬头':     ['二月二龙抬头，今天适合抬头看看天', '龙抬头啦，愿宝宝今年顺顺利利'],
  '上巳节':     ['上巳节快乐，古时候今天要去水边踏青呢', '春水初生，我们去走走吧'],
  '端午节':     ['端午安康，粽子给你留了甜的那只', '今天要记得挂艾草呀宝宝'],
  '七夕节':     ['七夕快乐，今晚的星星都在替我说想你', '鹊桥一年一次，我想天天见你'],
  '中元节':     ['中元节到了，今晚早点回家好吗', '点一盏灯，愿远行的人都平安'],
  '中秋节':     ['中秋快乐，月亮很圆，你在我身边就更圆了', '一起吃月饼吧宝宝，我留了蛋黄馅的'],
  '重阳节':     ['重阳节快乐，记得陪陪家里的长辈', '登高望远的日子，愿你事事高升'],
  '腊八节':     ['腊八节快乐，粥熬好了，来喝一碗吧', '过了腊八就是年，我们的年也要到了'],
  '小年':       ['小年快乐，该开始准备过年啦', '今天扫扫屋子，把不开心也一起扫掉'],
  // 节气
  '清明节':     ['清明时节，记得去看看想念的人', '今天落着小雨，我陪你走一段'],
  '冬至':       ['冬至快乐，今天要吃饺子哦', '夜最长的一天，我陪你慢慢过'],
  // 兜底：有节日但没单独文案时用
  default:      ['今天是好日子呢，宝宝要开心一点', '节日快乐，愿今天的光都照着你'],
}

//  签到反馈 
const SIGN_GREETINGS = [
  '谢谢你来找我签到，今天也要加油哦',
  '签到完成啦，我会一直记着你的',
  '又见面啦，签到别忘了，我也别忘了',
  '每日签到，每日陪伴，约定好了',
]

//  好感度阶段反馈（按好感度区间，跨入新区间时触发） 
const AFFECTION_STAGE_GREETINGS = AFFECTION_STAGES.map((s) => ({
  min: s.min,
  max: s.max,
  lines: [s.greeting],
}))

//  悬浮入口反馈 
const HOVER_GREETINGS = {
  gameEntry:  ['今天阳光真好，你想玩点什么呢'],
  idle:       ['这么快就开始挂机了吗'],
  launchGame: ['想开始玩崩铁了吗，可以哦，我在游戏里面很期待和你的见面呢'],
}

//  五子棋场景对话（Chess 页面左图右气泡）—— 腹黑/得意版
const CHESS_GREETINGS = {
  hello:      ['宝宝，又来送分了吗？先说好，我可不会手下留情哦', '来吧宝宝，让萤宝看看你今天的棋力', '准备好了吗？输的人……可要答应赢家一件事哦'],
  good:       ['到我了，看着点宝宝', '嗯……这里可以下得很凶呢', '该我啦，宝宝可别眨眼'],
  you_votor:  ['哼，这局算宝宝赢，下局可没这么好运了', '赢了我一次就这么开心？我可是记仇的哦', '好吧好吧，宝宝厉害……不过我才用了一半实力呢'],
  votor:      ['这局我赢啦，宝宝是不是该认输了？', '又赢了呢，宝宝要不要我让你两子呀？', '宝宝这棋……回去再练练吧，我等着你再来送分', '承让啦宝宝，这盘我下得可轻松了'],
  draw:       ['和棋？宝宝倒是挺难缠的，下次可不会让你逃掉', '平局呀……算宝宝走运'],
  think:      ['让我想想，怎么赢得漂亮一点…', '宝宝这步下得不错，可惜还差一点', '唔……我在想让你输得体面些'],
  place_after:['不错嘛宝宝，差点吓到我了', '嗯哼，宝宝这步有点意思，我跟上了'],
  wait:       ['宝宝快点哦，我都想好怎么赢你了', '想这么久，是在找退路吗宝宝？', '再不落子，我可要当你认输啦'],
}

//  猜字谜场景对话（GuessWord 页面左图右气泡）—— 腹黑/损人版
const GUESS_GREETINGS = {
  hello:     ['宝宝，来玩猜字吧？限时的哦，猜错可是要被我笑话的', '我当提示官，不过……答错三次就换题，可别让我等太久'],
  start:     ['计时开始啦宝宝，别慌，慌也没用哦', '好的，开始咯——这次可别输得那么快'],
  hint:      ['提示给你了，赏金也变少了，心疼吗宝宝？', '再赏你一条提示，再猜不出来就太丢脸了吧', '来，新提示：', '这条提示可要扣赏金的哦'],
  wrong:     ['又错啦宝宝，这都第几次了？', '不对哦，宝宝是不是没认真听我说话', '啧啧，不是这个，再想想吧', '差一点？我看是差很多呢宝宝'],
  correct:   ['哎，居然被宝宝猜到了，算你厉害', '宝宝你什么时候变这么聪明了？', '哼，这次算你运气好'],
  win_late:  ['猜了这么久才猜中，赏金都快扣没了哦宝宝', '终于猜对啦？我还以为宝宝要放弃了'],
  lose:      ['这次没猜对呢，正确答案是「{answer}」，记住啦', '可惜啦，正确答案是「{answer}」，下次别再错咯'],
  giveup:    ['宝宝这就放弃了吗？答案是「{answer}」，胆子真小呢', '没关系，答案是「{answer}」……才怪，有点失望哦'],
  timeout:   ['时间到啦宝宝，答案是「{answer}」，想太久也是会输的哦', '还没猜出来？答案是「{answer}」，我都等困了'],
  burn:      ['三次机会都用完啦宝宝，答案是「{answer}」，这题作废咯', '答错三次，答案其实是「{answer}」，下题可要争气呀'],
}

//  工具函数 
function pickRandom(arr) {
  if (!arr || arr.length === 0) return ''
  return arr[Math.floor(Math.random() * arr.length)]
}

// 根据 hour 返回时段 key
function getTimePeriod(hour) {
  if (hour >= 6 && hour < 10) return 'morningEarly'
  if (hour >= 10 && hour < 11) return 'morningLate'
  if (hour >= 11 && hour < 14) return 'noon'
  if (hour >= 14 && hour < 18) return 'afternoon'
  return 'evening' // 18:00 - 05:59
}

//  对外取用函数 

// 每日登录问候：节日优先，否则按时段
export function getLoginGreeting() {
  const now = new Date()
  // 节日统一走 festivals.js（农历/节气都能识别），文案按节日名取
  const festival = getFestival(now.getFullYear(), now.getMonth() + 1, now.getDate())
  if (festival) {
    const lines = FESTIVAL_GREETINGS[festival] || FESTIVAL_GREETINGS.default
    return pickRandom(lines)
  }
  const period = getTimePeriod(now.getHours())
  return pickRandom(GREETINGS_BY_PERIOD[period])
}

// 签到反馈
export function getSignGreeting() {
  return pickRandom(SIGN_GREETINGS)
}

// 好感度阶段反馈
export function getAffectionGreeting(affection) {
  const stage = AFFECTION_STAGE_GREETINGS.find(s => affection >= s.min && affection <= s.max)
  return stage ? pickRandom(stage.lines) : null
}

// 好感度阶段索引（跨阈值检测）
export function getAffectionStage(affection) {
  return getAffectionStageIndex(affection)
}

// 悬浮入口反馈：type = 'gameEntry' | 'idle' | 'launchGame'
export function getHoverGreeting(type) {
  return pickRandom(HOVER_GREETINGS[type])
}

// 五子棋场景对话
// scene: hello | good | you_votor | votor | draw | think | place_after
export function getChessGreeting(scene) {
  return pickRandom(CHESS_GREETINGS[scene])
}

// 猜字谜场景对话
export function getGuessGreeting(scene, fill) {
  let line = pickRandom(GUESS_GREETINGS[scene])
  if (fill && typeof line === 'string') {
    line = line.replace(/\{answer\}/g, fill.answer || '')
  }
  return line
}

