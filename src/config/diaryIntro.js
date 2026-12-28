// 「萤养日记」开场剧情配置（首次进入主界面时播放，可跳过 / 设置页可重看）
// 5 个节拍：星海与日记翻开 → 流萤出现 → 日常说明 → 玩家三选一回应 → 关心与约定
// 顺带把核心循环讲完：陪伴 → 吃饭 / 装饰 → 小游戏 → 关心老大 → 每日小故事
//
// 图片素材：src/images/chat/（全部本地静态导入，打包后带 hash）
//  - 第一句话（旁白）依次轮播 1.jpg → 2.jpeg → 3.jpeg 三张「日记书页」
//  - 第二句话起只显示一张
//  - 10 个表情节点各配一张不同表情图（10 张各不相同，每个节点只出现一次）
import img1 from '@/images/chat/1.jpg'
import img2 from '@/images/chat/2.jpeg'
import img3 from '@/images/chat/3.jpeg'
import img11 from '@/images/chat/11.gif'
import img12 from '@/images/chat/12.png'
import img13 from '@/images/chat/13.jpg'
import img14 from '@/images/chat/14.jpeg'
import img15 from '@/images/chat/15.jpeg'
import img16 from '@/images/chat/16.gif'
import img17 from '@/images/chat/17.png'
import img18 from '@/images/chat/18.jpeg'

// 本地标记：整个安装只播一次（首次打开、含更新后首次打开）；不随存档槽走，见 saveSlots.js 注释
export const DIARY_INTRO_SEEN_KEY = 'diary_intro_seen'

// 节奏参数（毫秒）：自动播放全程约 65~80 秒，任意时刻可点击加速 / 跳过
export const DIARY_INTRO_TIMING = {
  type: 42,            // 打字机每字间隔
  hold: 2900,          // 普通句打完后的停留
  triptychHold: 5200,  // 三连轮播句的停留（保证三张都看清）
  triptychStep: 1600,  // 三连轮播每张停留
  replyHold: 3200,     // 玩家选项回应句的停留
  finalHold: 4600,     // 终句停留后自动进入主页
  revealHold: 620,     // 收尾暖光淡出时长
}

export const DIARY_INTRO_BEATS = [
  {
    key: 'open',
    label: '日记翻开',
    lines: [
      {
        who: '旁白',
        text: '第一次翻开这本日记时，星海还很安静——直到一点微光，从纸页间轻轻亮起。',
        // 第一句话：依次显示三张图 1.jpg → 2.jpeg → 3.jpeg
        images: [img1, img2, img3],
        hold: DIARY_INTRO_TIMING.triptychHold,
      },
    ],
  },
  {
    key: 'appear',
    label: '流萤出现',
    lines: [
      // 1 好奇探头：从微光里探出头
      { who: '流萤', node: 1, emotion: '好奇探头', image: img13, text: '……唔？这里……有人吗？' },
      // 2 开心：认出老大
      { who: '流萤', node: 2, emotion: '开心', image: img11, text: '——是老大呀！是老大来看我了！' },
    ],
  },
  {
    key: 'daily',
    label: '日常说明',
    lines: [
      // 3 期待：好吃的 + 装饰
      {
        who: '流萤', node: 3, emotion: '期待', image: img12,
        text: '嘿嘿……以后要是每天都有热腾腾的好吃的，再摆上软乎乎的小装饰，这里一定会变成最暖的家！',
      },
      // 4 小委屈：房间还空空的
      { who: '流萤', node: 4, emotion: '小委屈', image: img16, text: '……可是你看，房间现在还空空的，萤宝一个人有点冷清呢。' },
      // 5 认真思考：介绍小游戏
      {
        who: '流萤', node: 5, emotion: '认真思考', image: img3,
        text: '唔……对了！还可以和老大一起玩小游戏呀，萤火火花、五子棋……玩什么好呢？',
      },
      // 6 干劲满满：一起玩一局
      { who: '流萤', node: 6, emotion: '干劲满满', image: img15, text: '好，就决定啦！待会儿一起玩一局吧——我可不会放水哦！' },
    ],
  },
  {
    key: 'answer',
    label: '你的回答',
    lines: [
      // 玩家三选一：影响一句回应台词 + 少量好感（仅首次观看发放）
      {
        who: '流萤',
        keepPhoto: true,
        text: '那……老大以后最想先和我一起做什么呢？',
        choice: [
          { label: '先好好吃一顿！', reply: '好耶！那我要把最好吃的都留给老大——说好了，不许反悔！', affection: 3 },
          { label: '把房间布置得暖暖的', reply: '嗯！挂上小灯，再摆满软乎乎的东西……光是想想就很开心！', affection: 3 },
          { label: '先陪你聊聊天', reply: '……诶！老大突然这么说，我、我会不好意思的啦。', affection: 3 },
        ],
      },
    ],
  },
  {
    key: 'promise',
    label: '关心与约定',
    lines: [
      // 7 担心：关心老大吃饭睡觉
      { who: '流萤', node: 7, emotion: '担心', image: img14, text: '对了老大，最近是不是又忙到很晚？答应萤宝，要好好吃饭、好好睡觉呀。' },
      // 8 温柔笑：我在这里等你
      { who: '流萤', node: 8, emotion: '温柔笑', image: img18, text: '不管什么时候，只要老大回来，我都在这里等你。' },
      // 9 害羞：被夸 / 被拍照
      { who: '流萤', node: 9, emotion: '害羞', image: img17, text: '……诶？老大怎么一直盯着我看！不、不许把刚才的样子拍下来啦！' },
      // 10 鼓脸 / 小傲娇：不许熬夜哦
      { who: '流萤', node: 10, emotion: '小傲娇', image: img2, text: '哼，那这些表情可不许乱存……还有！今晚不许熬夜哦！' },
      // 每日小故事约定
      { who: '流萤', diary: true, text: '每天回来，萤宝都会给老大讲一个小故事——这是我们之间的约定。' },
      // 终句 → 进入主界面
      { who: '旁白', diary: true, text: '微光落在了日记的第一页。属于老大和流萤的日子，现在才刚刚开始。' },
    ],
  },
]
