<template>
  <div class="home" :class="{ 'home-bg-active': homeBgVisible }">
    <!-- 首页专属背景层：启用时覆盖默认背景，仅作用于背景，不影响内容 -->
    <div v-if="homeBgVisible" class="home-bg-overlay" :style="homeBgStyle"></div>
    <NavBar @game-entry-hover="onHoverGameEntry" />

    <!-- 主页人物：默认形象为 3D PMX 模型；穿戴服装时显示对应 2D 立绘图片 -->
    <div
      ref="characterEl"
      class="home-character"
      :style="characterStyle"
    >
      <!-- ★ 模型常驻：加载过一次就不再卸载，换肤只切「显示 / 隐藏」。
           原先这里是 v-if 直接切换，于是每次「穿服装 → 换回默认」都要把模型整个重新加载一遍
           （1~3 秒空白 + 加载动画重播）。现在改成「v-if 懒挂载 + v-show 切显隐」：
           没用到的类型根本不创建，用过一次之后就常驻复用（2026-10-09）。
           :active 同时带上显示条件 —— 隐藏时暂停渲染循环，不然常驻会白烧 GPU。 -->
      <PMXCharacter
        v-if="pmxMounted && !pmxFailed"
        v-show="!isSpriteMode"
        ref="pmxRef"
        :active="pageActive && !isSpriteMode"
        :model="DEFAULT_MODEL_CFG.model"
        :basePath="DEFAULT_MODEL_CFG.basePath"
        :eyeTracking="DEFAULT_MODEL_CFG.eyeTracking"
        :defaultPose="DEFAULT_MODEL_CFG.defaultPose"
        :motion="modelMotionEnabled"
        :adjustMode="adjustMode"
        @transform-change="onTransformChange"
        @error="onPmxError"
        @ready="onPmxReady"
        @progress="onPmxProgress"
      />
      <!-- 穿了带 Live2D 模型的服装时优先用 Live2D；左下角可一键切回 2D 立绘 -->
      <Live2DViewer
        v-if="live2dMounted"
        v-show="isLive2DMode"
        ref="live2dRef"
        :src="live2dSrc"
        :active="pageActive && isLive2DMode"
        :scale="live2dTransform.scale"
        :offsetX="live2dTransform.x"
        :offsetY="live2dTransform.y"
        :maxFps="isTouchDevice ? 30 : 60"
        @error="onLive2DError"
        @ready="onLive2DReady"
      />
      <!-- 2D 立绘：穿的是图片服装，或者 3D 模型挂了时的兜底 -->
      <img
        v-show="showImage"
        ref="characterImgRef"
        class="home-character-img"
        :src="displayImage"
        :alt="equippedClothing?.name || '默认形象'"
        :style="characterImgStyle"
        draggable="false"
        @load="onImgLoaded"
        @error="onImgError"
      />
      <!-- 问候气泡（打字机效果，模拟角色正在说话） -->
      <Transition name="bubble">
        <div v-if="bubbleVisible" class="character-bubble" :style="bubbleStyle">
          {{ bubbleDisplayText }}<span v-if="typing" class="typing-cursor">|</span>
        </div>
      </Transition>
      <!-- 好感度与行动点：常驻左下角纸感状态卡；右键/长按时轻微抬起高亮 -->
      <Transition name="stats-pop">
        <div class="character-stats" :class="{ 'is-active': statsVisible }">
          <div class="stats-title">今日</div>
          <div class="stats-row">
            <span class="stats-label">好感度</span>
            <div class="stats-bar">
              <div class="stats-bar-fill" :style="{ width: affectionPercent + '%' }"></div>
            </div>
            <span class="stats-value">{{ affection }}/{{ AFFECTION_MAX }}</span>
          </div>
          <div class="stats-row">
            <span class="stats-label">行动点</span>
            <div class="stats-bar">
              <div class="stats-bar-fill stats-bar-ap" :style="{ width: apPercent + '%' }"></div>
            </div>
            <span class="stats-value">{{ actionPoint }}/{{ actionPointMax }}</span>
          </div>
        </div>
      </Transition>
    </div>

    <!-- 右侧竖排操作：挂机 / 聊天 / 调整（Live2D 切换已收进调整面板） -->
    <div class="home-fab-group">
      <button type="button" class="idle-fab" title="挂机时间" @click="goIdle" @mouseenter="onHoverIdle">
        <i class="fa-solid fa-clock"></i>
        <span>挂机时间</span>
      </button>
      <button type="button" class="chat-fab" title="和流萤聊天" @click="goChat">
        <i class="fa-solid fa-comment-dots"></i>
        <span>聊天</span>
      </button>
      <button type="button" class="adjust-fab" :class="{ active: adjustMode }" title="调整人物大小与位置" @click="toggleAdjust">
        <i class="fa-solid fa-up-down-left-right"></i>
        <span>调整</span>
      </button>
    </div>

    <!-- 人物调整面板（3D 模型 / 2D 立绘通用，调整模式下显示） -->
    <Transition name="adjust-panel">
      <div v-if="adjustMode" class="model-adjust-panel">
        <div class="adjust-tip">{{ adjustTip }}</div>
        <div class="adjust-row">
          <span class="adjust-label">大小</span>
          <el-slider v-model="modelScale" :min="0.4" :max="2.5" :step="0.05" class="adjust-slider" @input="onSliderInput" />
          <span class="adjust-value">{{ modelScale.toFixed(2) }}x</span>
        </div>
    <div v-if="!isSpriteMode" class="adjust-row">
      <span class="adjust-label">左右转</span>
      <el-slider v-model="modelRy" :min="-180" :max="180" :step="1" class="adjust-slider" @input="onRyInput" />
      <span class="adjust-value">{{ modelRy }}°</span>
    </div>
        <div v-if="canUseLive2D" class="adjust-row">
          <span class="adjust-label">形象</span>
          <button type="button" class="adjust-btn" @click="toggleRenderMode">
            {{ isLive2DMode ? '切换到立绘' : '切换到 Live2D' }}
          </button>
        </div>
        <div class="adjust-actions">
          <button type="button" class="adjust-btn" @click="resetAdjust">重置</button>
          <button type="button" class="adjust-btn primary" @click="finishAdjust">完成</button>
        </div>
      </div>
    </Transition>

    <!-- 悬浮启动官方游戏按钮 -->
    <button
      class="launch-fab"
      :class="{ configured: hasGamePath }"
      @click="handleLaunchGame"
      @mouseenter="onHoverLaunchGame"
      title="启动星穹铁道"
    >
      <img :src="iconImg" alt="启动星穹铁道" class="fab-img" />
      <span class="fab-tooltip">{{ hasGamePath ? '启动星穹铁道' : '未配置路径，点击跳转官网' }}</span>
    </button>

    <!-- 长按模型 1 秒：投喂进度提示 -->
    <div v-if="longPress.active" class="feed-press" :style="{ left: longPress.x + 'px', top: longPress.y + 'px' }">
      <i class="fa-solid fa-hand-holding-heart"></i>
      <span>继续按住，打开投喂…</span>
      <div class="feed-press-bar"><div class="feed-press-fill"></div></div>
    </div>

    <!-- 投喂层：单行物品栏（可左右拖动）+ 拖拽投喂 -->
    <Transition name="feed-panel">
      <div v-if="feedOpen" class="feed-layer">
        <div class="feed-backdrop" @click="closeFeed"></div>

        <div class="feed-hint">
          <i class="fa-solid fa-hand-holding-heart"></i>
          <span>{{ feedHintText }}</span>
        </div>

        <!-- 拖零食饮品：头部附近可投喂范围 -->
        <div
          v-if="feedDrag && feedDrag.rule === 'mouth' && feedLayout && feedLayout.head"
          class="feed-drop-head"
          :class="{ near: feedNear }"
          :style="{
            left: (feedLayout.head.x - feedLayout.head.r) + 'px',
            top: (feedLayout.head.y - feedLayout.head.r) + 'px',
            width: feedLayout.head.r * 2 + 'px',
            height: feedLayout.head.r * 2 + 'px',
          }"
        >
          <span class="feed-drop-head-label">{{ feedNear ? '松手投喂' : '把零食递到流萤头边' }}</span>
        </div>

        <!-- 拖周边 / 整活杂货：模型范围提示 -->
        <div
          v-if="feedDrag && feedDrag.rule === 'model' && feedLayout && feedLayout.bounds"
          class="feed-drop-model"
          :class="{ near: feedNear }"
          :style="{
            left: feedLayout.bounds.left + 'px',
            top: feedLayout.bounds.top + 'px',
            width: feedLayout.bounds.width + 'px',
            height: feedLayout.bounds.height + 'px',
          }"
        >
          <span class="feed-drop-model-label">{{ feedNear ? '松手投喂' : '把东西放到流萤身边' }}</span>
        </div>

        <div class="feed-tray-wrap">
          <div class="feed-tray-head">
            <div class="feed-tray-title">
              <i class="fa-solid fa-bowl-food"></i>
              <span>投喂流萤</span>
              <span class="feed-tray-sub">左右拖动挑东西 · 把物品拖出去</span>
            </div>
            <button type="button" class="feed-close" @click="closeFeed">
              <i class="fa-solid fa-xmark"></i>
              <span>关闭</span>
            </button>
          </div>

          <div v-if="feedItems.length" ref="trayEl" class="feed-tray" @pointerdown="onTrayPointerDown" @wheel="onTrayWheel">
            <div
              v-for="it in feedItems"
              :key="it.id"
              class="feed-chip"
              :class="{ 'is-dragging': feedDrag && feedDrag.item.id === it.id }"
              @pointerdown.stop="onChipPointerDown($event, it)"
            >
              <div class="feed-chip-icon">
                <img v-if="isImgIcon(itemDisplayIcon(it))" :src="itemDisplayIcon(it)" :alt="it.name" draggable="false" />
                <i v-else :class="itemDisplayIcon(it) || 'fa-solid fa-box'"></i>
              </div>
              <div class="feed-chip-info">
                <div class="feed-chip-name" :title="it.name">{{ it.name }}</div>
                <span class="feed-chip-rule" :class="feedRuleOf(it)">{{ feedRuleOf(it) === 'mouth' ? '拖到头边' : '拖到身边' }}</span>
              </div>
              <span class="feed-chip-count">剩 {{ it.count }}</span>
            </div>
          </div>
          <div v-else class="feed-empty">
            <i class="fa-solid fa-bowl-food"></i>
            <span>仓库里还没有能投喂的东西</span>
            <button type="button" class="feed-empty-btn" @click="goShopFromFeed">去商店买点</button>
          </div>
        </div>

        <!-- 拖动中的物品：左右晃动 -->
        <div v-if="feedDrag" class="feed-ghost" :class="{ near: feedNear }" :style="feedGhostStyle">
          <div class="feed-ghost-inner">
            <img v-if="isImgIcon(itemDisplayIcon(feedDrag.item))" :src="itemDisplayIcon(feedDrag.item)" :alt="feedDrag.item.name" draggable="false" />
            <i v-else :class="itemDisplayIcon(feedDrag.item) || 'fa-solid fa-box'"></i>
          </div>
        </div>
      </div>
    </Transition>

  </div>
</template>

<script setup>
defineOptions({ name: 'Home' })
import NavBar from '@/components/NavBar.vue'
import PMXCharacter from '@/components/PMXCharacter.vue'
import Live2DViewer from '@/components/Live2DViewer.vue'
import { useRouter } from 'vue-router'
import { ref, reactive, computed, onMounted, onBeforeUnmount, onActivated, onDeactivated, watch, nextTick } from 'vue'
// 默认形象立绘：3D 模型挂掉时的兜底（跟签到页「默认形象」用的是同一张）
import fireflyYuan from '@/images/game/firefly_yuan.png'
import { useInventoryStore, BASE_ACTION_POINT, ACTION_POINT_PER_LEVEL, ALL_ITEMS } from '@/config/inventory'
import { ElMessage } from 'element-plus'
import { feedRuleOf, itemDisplayIcon, isImgIcon } from '@/components/shop/shopItem'
import { AFFECTION_MAX } from '@/config/affectionStages'
import { useBackgroundStore } from '@/config/background'
import { getLoginGreeting, getSignGreeting, getAffectionStage, getAffectionGreeting, getHoverGreeting } from '@/config/greetings'
import { isTouchDevice } from '@/utils/device'
import { bootReady, bootProgress } from '@/utils/bootGate'
import iconImg from '@/images/item/icon.png'

const router = useRouter()
const inventoryStore = useInventoryStore()
const bgStore = useBackgroundStore()

// 首页专属背景：启用时覆盖默认背景图，支持独立透明度
const homeBgVisible = computed(() => !!bgStore.homeBackgroundImage)
const homeBgStyle = computed(() => {
  const img = bgStore.homeBackgroundImage
  if (!img) return {}
  return {
    backgroundImage: `url(${img})`,
    opacity: bgStore.homeBgOpacity,
  }
})

// keep-alive 激活状态：控制 PMXCharacter 是否渲染/追踪鼠标
const pageActive = ref(true)

// 是否播放模型动作（设置页可开关，默认开启）
const modelMotionEnabled = ref(localStorage.getItem('model_motion_enabled') !== 'false')

// = 主页形象展示 =
// 默认形象（未穿戴任何服装）使用 3D PMX 模型；穿戴服装时改显对应 2D 立绘图片
const DEFAULT_MODEL_CFG = { model: '猫耳流萤.pmx', basePath: '/models/1/', eyeTracking: true, defaultPose: true }
// 当前穿戴的服装（未穿戴或已失去返回 null）
const equippedClothing = computed(() => inventoryStore.equippedClothing)
// 是否为图片立绘模式：穿戴了带主页立绘的服装
const isImageMode = computed(() => !!equippedClothing.value?.gameImg)

// 3D 模型是否已经挂了（WebGL context 创建失败）。挂了就改走 2D 立绘，
// 否则首页会一片空白 —— 用户看到的「换肤后人物渲染不出来」就是这种情况（2026-10-06）
const pmxFailed = ref(false)
const onPmxError = (e) => {
  console.warn('[Home] 3D 模型初始化失败，改用 2D 立绘兜底：', e)
  pmxFailed.value = true
  // 启动加载门：3D 挂了要让 2D 立绘接管放行（图片可能早已在缓存里，不会再触发 load）
  settleImageBoot()
}
const onPmxReady = () => {
  // 启动加载门：只有当前真的在显示 3D 时才放行（Live2D / 立绘模式下 PMX 是隐藏的）
  if (!isSpriteMode.value) bootReady()
}
const onPmxProgress = (pct) => {
  if (!isSpriteMode.value) bootProgress(pct)
}
// <img> 分支实际显示的图：穿了带立绘的服装就用它，否则用默认形象立绘。
// ★ 必须带 ?. —— 默认形象时 equippedClothing 是 null，直接取 .gameImg 会让模板报错
const displayImage = computed(() => equippedClothing.value?.gameImg || fireflyYuan)

//  Live2D：服装 id → public/live2d 下的模型目录 
// 该目录必须与 src/images/game 下的立绘 png 同名成对，模型入口固定为 <name>.model3.json
const LIVE2D_MAP = {
  101: 'firefly_spring', // 流萤&春日手信
  102: 'small_loli',     // 流萤&小不点
  103: 'firefly_zx',     // 流萤&仲夏萤火之约
  104: 'firefly_war',    // 流萤&战斗服
}
// 当前服装对应的 Live2D 入口路径（没有则空串 → 只能走立绘/3D）
const live2dSrc = computed(() => {
  const name = LIVE2D_MAP[equippedClothing.value?.id]
  return name ? `/live2d/${name}/${name}.model3.json` : ''
})
const canUseLive2D = computed(() => !!live2dSrc.value)

// 展示方式偏好：'live2d'（默认）| 'image'（2D 立绘）。
// 这是「设备级」的显示偏好，不进 SAVE_KEYS，切换存档槽时保持用户习惯。
const RENDER_MODE_KEY = 'home_render_mode'
const renderMode = ref('live2d')
const isLive2DMode = computed(() => canUseLive2D.value && renderMode.value === 'live2d')
// 立绘类展示（Live2D / 2D 图片）统称：它们共用一套拖动/缩放调整逻辑，3D PMX 走另一套
const isSpriteMode = computed(() => isImageMode.value || isLive2DMode.value)
const live2dRef = ref(null)

//  模型常驻开关（避免换肤时重新加载模型） 
// 第一次真的需要某种模型时才挂载（懒挂载），之后**再不卸载**，换肤只切显示/隐藏。
// 目的：以前每次「穿服装 → 换回默认」都会把模型整个重载一遍（1~3 秒空白 + 加载动画重播）。
// 注意 PMX 进来就需要（默认形象就是 3D），所以初值直接给 true（2026-10-09）
const pmxMounted = ref(!isSpriteMode.value)
const live2dMounted = ref(isLive2DMode.value)
watch(isSpriteMode, (sprite) => {
  if (!sprite) pmxMounted.value = true // 回到 3D 形象 → 确保 PMX 已在
})
watch(
  isLive2DMode,
  (v) => {
    if (v) live2dMounted.value = true // 第一次切到 Live2D 才挂载，之后一直留着
  },
  { immediate: true }
)
// 2D 立绘何时显示：穿的是图片服装（isImageMode），或 3D 模型挂了且当前不是 Live2D 模式
const showImage = computed(() => isImageMode.value || (pmxFailed.value && !isLive2DMode.value))

// 启动加载门（见 utils/bootGate.js）：三种形象谁在显示就等谁就绪再放行首页
const onLive2DReady = () => {
  if (isLive2DMode.value) bootReady()
}
const onImgLoaded = () => {
  if (showImage.value) bootReady()
}
const onImgError = () => {
  // 立绘都加载不出来也必须放行，否则会卡在加载层（总比一直转圈强）
  if (showImage.value) bootReady()
}
// 3D / Live2D 挂掉回退立绘时：图片若早已在缓存里（complete=true）不会再触发 load，这里直接放行
const settleImageBoot = () => {
  nextTick(() => {
    if (!showImage.value) return
    const img = characterImgRef.value
    if (img && img.complete) bootReady()
  })
}

const saveRenderMode = () => {
  try { localStorage.setItem(RENDER_MODE_KEY, renderMode.value) } catch (e) { /* 隐私模式忽略 */ }
}
const loadRenderMode = () => {
  const saved = localStorage.getItem(RENDER_MODE_KEY)
  if (saved === 'live2d' || saved === 'image') renderMode.value = saved
}
const toggleRenderMode = () => {
  renderMode.value = isLive2DMode.value ? 'image' : 'live2d'
  saveRenderMode()
}
const onLive2DError = (e) => {
  // 模型加载失败（缺 Cubism Core / 文件缺失 / 显存不足）→ 自动退回 2D 立绘，别让首页空着
  console.warn('[Home] Live2D 加载失败，已回退到 2D 立绘：', e)
  renderMode.value = 'image'
  saveRenderMode()
  settleImageBoot() // 启动加载门：回退到立绘后由立绘接管放行
}

const goIdle = () => {
  router.push({ path: '/idle', query: { autoStart: '1' } })
}

const goChat = () => {
  router.push('/chat')
}

// 主页人物（调整模式下可拖拽移动/缩放；3D 模型与 2D 立绘各存一份到 localStorage）
const characterEl = ref(null)

//  人物大小/位置调整（模型 / 立绘通用） 
const pmxRef = ref(null)
const adjustMode = ref(false)
const modelScale = ref(1)
const modelRy = ref(0)
const SCALE_MIN = 0.4
const SCALE_MAX = 2.5
const clampScale = (s) => Math.min(SCALE_MAX, Math.max(SCALE_MIN, s))

//  立绘类变换（Live2D / 2D 图片各存一份持久化；x/y 为相对屏幕中心的像素偏移） 
const IMAGE_TRANSFORM_KEY = 'home_image_transform'
const LIVE2D_TRANSFORM_KEY = 'home_live2d_transform'
const imageTransform = reactive({ scale: 1, x: 0, y: 0 })
const live2dTransform = reactive({ scale: 1, x: 0, y: 0 })

// 当前生效的那一份：拖动 / 捏合 / 滚轮 / 滑杆全部作用于它，两套各存各的互不干扰
const activeTransform = () => (isLive2DMode.value ? live2dTransform : imageTransform)

const characterImgStyle = computed(() => ({
  // translate 写在 scale 外层，保证位移像素不被缩放放大
  transform: `translate(calc(-50% + ${imageTransform.x}px), calc(-50% + ${imageTransform.y}px)) scale(${imageTransform.scale})`,
}))

const readTransform = (key, target) => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    if (saved) {
      target.scale = clampScale(Number(saved.scale) || 1)
      target.x = Number(saved.x) || 0
      target.y = Number(saved.y) || 0
    }
  } catch (e) { /* 数据损坏则忽略 */ }
}
const saveSpriteTransform = (isL2D = isLive2DMode.value) => {
  const tf = isL2D ? live2dTransform : imageTransform
  const key = isL2D ? LIVE2D_TRANSFORM_KEY : IMAGE_TRANSFORM_KEY
  localStorage.setItem(key, JSON.stringify({ ...tf }))
}
const loadSpriteTransforms = () => {
  readTransform(IMAGE_TRANSFORM_KEY, imageTransform)
  readTransform(LIVE2D_TRANSFORM_KEY, live2dTransform)
}
const resetSpriteTransform = () => {
  const tf = activeTransform()
  tf.scale = 1
  tf.x = 0
  tf.y = 0
  saveSpriteTransform()
  modelScale.value = 1
}
const setSpriteScale = (s) => {
  const tf = activeTransform()
  tf.scale = clampScale(s)
  modelScale.value = tf.scale
}

// 进入调整时把当前形象的大小/方向同步到滑杆
const syncAdjustSliders = () => {
  if (isSpriteMode.value) {
    modelScale.value = activeTransform().scale
    modelRy.value = 0
  } else {
    const t = pmxRef.value?.getTransform?.()
    if (t) { modelScale.value = t.scale; modelRy.value = Math.round(t.ry) }
  }
}
// 退出/完成调整时按当前模式保存
const saveCurrentTransform = () => {
  if (isSpriteMode.value) saveSpriteTransform()
  else pmxRef.value?.saveTransform()
}
const toggleAdjust = () => {
  adjustMode.value = !adjustMode.value
  if (adjustMode.value) syncAdjustSliders()
  else saveCurrentTransform()
}
const onTransformChange = (t) => { modelScale.value = t.scale; modelRy.value = Math.round(t.ry) }
const onSliderInput = (v) => {
  if (isSpriteMode.value) setSpriteScale(v)
  else pmxRef.value?.setScale(v)
}
const onRyInput = (v) => { pmxRef.value?.setRy(v) }
const finishAdjust = () => {
  saveCurrentTransform()
  adjustMode.value = false
}
const resetAdjust = () => {
  if (isSpriteMode.value) resetSpriteTransform()
  else pmxRef.value?.resetTransform()
}

//  立绘类（2D 图片 / Live2D）：调整模式下的拖拽移动 + 滚轮/双指缩放 
// 统一挂 window 监听（Live2D 的 canvas 是 pointer-events:none 拿不到自身事件），仅调整模式下生效
let imgDragging = false
let imgDragStart = { px: 0, py: 0, x: 0, y: 0 }
// 双指捏合状态（移动端没有滚轮，缩放只能靠手势）
const imgPointers = new Map() // pointerId -> { x, y }
let imgPinchStartDist = 0
let imgPinchStartScale = 1

function imgPointerDistance() {
  const pts = [...imgPointers.values()]
  if (pts.length < 2) return 0
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
}

const onImgPointerDown = (e) => {
  if (!adjustMode.value || !isSpriteMode.value) return
  if (e.target && e.target.closest && e.target.closest('.model-adjust-panel')) return
  imgPointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (imgPointers.size >= 2) {
    // 第二指落下 → 切到捏合，放弃拖动，避免两指位移同时改位置导致立绘乱跳
    imgDragging = false
    imgPinchStartDist = imgPointerDistance()
    imgPinchStartScale = activeTransform().scale
    return
  }
  if (e.button !== 0) return // 立绘仅左键移动
  imgDragging = true
  {
    const tf = activeTransform()
    imgDragStart = { px: e.clientX, py: e.clientY, x: tf.x, y: tf.y }
  }
}
const onImgPointerMove = (e) => {
  if (!adjustMode.value || !isSpriteMode.value) return
  if (imgPointers.has(e.pointerId)) imgPointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (imgPointers.size >= 2) {
    const dist = imgPointerDistance()
    if (imgPinchStartDist > 0 && dist > 0) {
      // 以捏合起点为基准换算，避免逐帧累乘造成漂移
      setSpriteScale(imgPinchStartScale * (dist / imgPinchStartDist))
    }
    return
  }
  if (!imgDragging) return
  const tf = activeTransform()
  tf.x = imgDragStart.x + (e.clientX - imgDragStart.px)
  tf.y = imgDragStart.y + (e.clientY - imgDragStart.py)
}
const endImgDrag = (e) => {
  if (e && e.pointerId != null) imgPointers.delete(e.pointerId)
  if (imgPointers.size < 2) {
    imgPinchStartDist = 0
    imgDragging = false
  }
}
const onImgWheel = (e) => {
  if (!adjustMode.value || !isSpriteMode.value) return
  e.preventDefault()
  setSpriteScale(activeTransform().scale * (e.deltaY < 0 ? 1.05 : 0.95))
}
watch([adjustMode, isSpriteMode], ([adjust, spriteMode]) => {
  const active = adjust && spriteMode
  if (active) {
    window.addEventListener('pointerdown', onImgPointerDown)
    window.addEventListener('pointermove', onImgPointerMove)
    window.addEventListener('pointerup', endImgDrag)
    window.addEventListener('pointercancel', endImgDrag)
    window.addEventListener('wheel', onImgWheel, { passive: false })
  } else {
    window.removeEventListener('pointerdown', onImgPointerDown)
    window.removeEventListener('pointermove', onImgPointerMove)
    window.removeEventListener('pointerup', endImgDrag)
    window.removeEventListener('pointercancel', endImgDrag)
    window.removeEventListener('wheel', onImgWheel)
    if (imgDragging) imgDragging = false
    imgPointers.clear()
    imgPinchStartDist = 0
  }
})

// 调整模式期间锁死页面手势，否则单指拖动会被浏览器当成滚动/下拉刷新吃掉（样式见 main.css 的 .gesture-lock）
watch(adjustMode, (on) => {
  document.documentElement.classList.toggle('gesture-lock', on)
})

// 展示方式切换时：先把「旧的那一份」变换存好，再决定调整模式怎么走。
// 用 prev 而不是当前状态来存，因为切换那一刻 activeTransform() 已经指向新的一份了。
const displayKey = computed(() => (isLive2DMode.value ? 'live2d' : (isImageMode.value ? 'image' : '3d')))
watch(displayKey, (now, prev) => {
  if (!adjustMode.value) return
  if (prev === 'live2d') saveSpriteTransform(true)
  else if (prev === 'image') saveSpriteTransform(false)
  else pmxRef.value?.saveTransform()
  // 3D 与立绘类的调整面板内容不一样（方向滑杆只对 3D 有意义），跨类切换直接退出调整
  if (prev === '3d' || now === '3d') adjustMode.value = false
  else syncAdjustSliders()
})

// 玩家状态：好感度 / 行动点
const LEVEL_KEY = 'player_level_data'
// BASE_ACTION_POINT / ACTION_POINT_PER_LEVEL 统一从 @/config/inventory 导入
// （原先 App / Chess / GuessWord / Home 各定义一份，改数值时容易漏改 —— 2026-10-09 收敛）

const level = ref(0)
// 好感度 / 行动点加成走 store 响应式 state，使用物品 / 签到 / 上线更新时自动响应
const affection = computed(() => inventoryStore.affection)
const actionBonus = computed(() => inventoryStore.actionBonus)
const actionRecover = computed(() => inventoryStore.actionRecover)
// 行动点 = 基础(50 + 等级 * 10) + 物品累计加成 + 恢复累计
const actionPoint = computed(() => BASE_ACTION_POINT + level.value * ACTION_POINT_PER_LEVEL + actionBonus.value + actionRecover.value)
// 行动点上限 = 基础(50 + 等级 * 10) + 物品永久加成（消耗后待恢复的余额不计入上限）
const actionPointMax = computed(() => BASE_ACTION_POINT + level.value * ACTION_POINT_PER_LEVEL + actionBonus.value)
// 进度条百分比（0~100，负数/超上限一律夹紧）
const clampPercent = (v) => Math.max(0, Math.min(100, Math.round(v)))
const affectionPercent = computed(() => clampPercent((affection.value / AFFECTION_MAX) * 100))
const apPercent = computed(() => clampPercent((actionPoint.value / (actionPointMax.value || 1)) * 100))

// 好感度/行动点面板：桌面端按住鼠标右键显示，松开隐藏
const statsVisible = ref(false)
const onStatsMouseDown = (e) => {
  if (e.button === 2) statsVisible.value = true // 右键按下
}
const onStatsMouseUp = (e) => {
  if (e.button === 2) statsVisible.value = false // 右键松开
}
const onStatsBlur = () => { statsVisible.value = false } // 窗口失焦兜底

//  移动端：长按显示好感度/行动点（触屏没有右键，长按保留「按住才显示」语义；避开调整模式）
const STATS_LONG_PRESS_MS = 400
let statsPressTimer = null
const cancelStatsPress = () => {
  if (statsPressTimer) {
    clearTimeout(statsPressTimer)
    statsPressTimer = null
  }
}
const onStatsTouchStart = (e) => {
  if (adjustMode.value) return
  if (e.touches.length !== 1) { cancelStatsPress(); return }
  cancelStatsPress()
  statsPressTimer = setTimeout(() => {
    statsPressTimer = null
    statsVisible.value = true
  }, STATS_LONG_PRESS_MS)
}
const onStatsTouchEnd = () => {
  cancelStatsPress()
  statsVisible.value = false
}
// 长按计时的过程中手指动了，说明用户其实是在滚动/拖拽，不是要长按 —— 取消计时，
// 否则面板会在滚动途中突然弹出并一直粘在屏幕上（touchend 前不会消失）
const onStatsTouchMove = () => { cancelStatsPress() }

// 调整面板的操作提示：触屏没有右键/滚轮，文案要跟着换，否则用户按提示操作无反应
const adjustTip = computed(() => {
  if (isTouchDevice) {
    return isSpriteMode.value
      ? '拖动移动 · 双指捏合或滑杆调大小'
      : '拖动移动 · 双指捏合或滑杆调大小 · 左右转用滑杆'
  }
  return isSpriteMode.value
    ? '左键拖动移动 · 滚轮或滑杆调大小'
    : '左键拖动移动 · 右键拖动转向 · 滚轮或滑杆调大小 · 左右转用滑杆'
})

// 问候气泡（打字机效果，每条文字每隔 6s 才能重新触发一次）
const bubbleVisible = ref(false)
const bubbleText = ref('')        // 完整文本
const bubbleDisplayText = ref('') // 当前显示的打字机文本
const typing = ref(false)         // 是否正在打字
// 气泡跟随角色头部位置：3D 模式由 showBubble 一次性赋值；2D 模式由 computed 实时跟随图片变换
const bubbleX = ref(typeof window !== 'undefined' ? window.innerWidth / 2 : 0)
const bubbleY = ref(typeof window !== 'undefined' ? window.innerHeight * 0.14 : 0)
const characterImgRef = ref(null)
const bubbleStyle = computed(() => {
  if (isLive2DMode.value) {
    // Live2D：坐标由组件根据「内容外框」实时算出（跟随缩放/位移/窗口 resize）
    const pos = live2dRef.value?.headScreenPos
    if (pos) return { left: pos.x + 'px', top: (pos.y - 110) + 'px' }
    return { left: bubbleX.value + 'px', top: bubbleY.value + 'px' }
  }
  if (isImageMode.value && characterImgRef.value) {
    // 2D 图片：读真实渲染矩形，自适应拖拽 / 缩放 / 窗口 resize
    const rect = characterImgRef.value.getBoundingClientRect()
    const headX = rect.left + rect.width * 0.5
    const headY = rect.top + rect.height * 0.15
    return { left: headX + 'px', top: (headY - 110) + 'px' }
  }
  // 3D 模型 / 默认：用 showBubble 时一次性写入的坐标
  return { left: bubbleX.value + 'px', top: bubbleY.value + 'px' }
})
let bubbleTimer = null
let typeTimer = null
let homeNightTimer = null
let lastBubbleAt = 0
const BUBBLE_THROTTLE_MS = 6000
const TYPE_SPEED_MS = 60 // 每个字的间隔（毫秒）

function showBubble(text, duration = 6000) {
  if (!text) return
  const now = Date.now()
  if (now - lastBubbleAt < BUBBLE_THROTTLE_MS) return
  lastBubbleAt = now
  bubbleText.value = text
  bubbleDisplayText.value = ''
  typing.value = true
  // 3D 模型模式：取头部屏幕坐标（2D 图片模式由 bubbleStyle computed 自动跟随）
  if (!isImageMode.value) {
    const pos = pmxRef.value?.getHeadScreenPos?.()
    if (pos) {
      bubbleX.value = pos.x
      bubbleY.value = pos.y - 110 // 气泡在头部上方 110px
    }
  }
  bubbleVisible.value = true

  // 打字机：逐字显示
  let i = 0
  if (typeTimer) clearInterval(typeTimer)
  typeTimer = setInterval(() => {
    if (i < text.length) {
      bubbleDisplayText.value += text[i]
      i++
    } else {
      clearInterval(typeTimer)
      typeTimer = null
      typing.value = false
      // 打完后停留剩余时间再消失
      const remain = Math.max(2000, duration - text.length * TYPE_SPEED_MS)
      if (bubbleTimer) clearTimeout(bubbleTimer)
      bubbleTimer = setTimeout(() => { bubbleVisible.value = false }, remain)
    }
  }, TYPE_SPEED_MS)
}
// ===== 首页投喂（长按模型 1 秒开启） =====
// 规则：零食饮品要放到「头部可投喂范围」内；周边好物 / 整活杂货放到模型范围内即可给予。
const FEED_LONG_PRESS_MS = 1000
const feedOpen = ref(false)
const feedLayout = ref(null)
const feedDrag = ref(null) // { pointerId, item, rule, x, y }
const feedNear = ref(false)
const trayEl = ref(null)
const longPress = reactive({ active: false, x: 0, y: 0 })
let lpTimer = null
let lpPointerId = null
let lpStart = { x: 0, y: 0 }
let pendingChip = null
let trayScroll = null

// 可投喂物品 = 仓库里已拥有且规则不为 null 的（服装、纪念装饰不参与）
const feedItems = computed(() => {
  const inv = inventoryStore.inventory || {}
  return ALL_ITEMS
    .filter((it) => feedRuleOf(it))
    .map((it) => ({ ...it, count: inv[it.id] || 0 }))
    .filter((it) => it.count > 0)
})

const feedHintText = computed(() => {
  if (feedDrag.value) {
    return feedDrag.value.rule === 'mouth' ? '把零食放到流萤头边再松手' : '拖到流萤身边松手就好'
  }
  return '零食送到流萤头边 · 周边好物放到身边就行'
})

const feedGhostStyle = computed(() => {
  const d = feedDrag.value
  return d ? { left: `${d.x}px`, top: `${d.y}px` } : {}
})

const pointInRect = (p, r) => !!r && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom

// 当前形象（3D / Live2D / 2D 立绘）的屏幕范围 + 头部可投喂范围（圆心 + 半径）
const getModelLayout = () => {
  let layout = null
  if (isLive2DMode.value && live2dRef.value) {
    const b = live2dRef.value.modelBounds
    const m = live2dRef.value.mouthScreenPos
    if (b) {
      layout = {
        bounds: b,
        head: { x: b.left + b.width * 0.5, y: m ? m.y : b.top + b.height * 0.16, r: Math.max(56, b.height * 0.14) },
      }
    }
  }
  if (!layout && showImage.value && characterImgRef.value) {
    const r = characterImgRef.value.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) {
      layout = {
        bounds: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        // 立绘为全身像，头部大约在整图高度 16% 处
        head: { x: r.left + r.width * 0.5, y: r.top + r.height * 0.16, r: Math.max(52, r.height * 0.11) },
      }
    }
  }
  if (!layout && pmxRef.value?.getFeedLayout) {
    layout = pmxRef.value.getFeedLayout()
  }
  if (!layout) {
    const w = window.innerWidth
    const h = window.innerHeight
    layout = {
      bounds: { left: w * 0.22, top: h * 0.04, right: w * 0.78, bottom: h * 0.96, width: w * 0.56, height: h * 0.92 },
      head: { x: w / 2, y: h * 0.3, r: Math.max(60, h * 0.12) },
    }
  }
  return layout
}

const isDropHit = (drag, layout) => {
  if (!drag || !layout) return false
  if (drag.rule === 'mouth') {
    const hd = layout.head
    return !!hd && Math.hypot(drag.x - hd.x, drag.y - hd.y) <= hd.r
  }
  return pointInRect({ x: drag.x, y: drag.y }, layout.bounds)
}

const cancelLongPress = () => {
  if (lpTimer) {
    clearTimeout(lpTimer)
    lpTimer = null
  }
  lpPointerId = null
  longPress.active = false
}

const openFeed = () => {
  cancelLongPress()
  pendingChip = null
  trayScroll = null
  feedDrag.value = null
  feedNear.value = false
  statsVisible.value = false
  feedLayout.value = getModelLayout()
  feedOpen.value = true
}

const closeFeed = () => {
  feedOpen.value = false
  feedDrag.value = null
  feedNear.value = false
  pendingChip = null
  trayScroll = null
  cancelLongPress()
}

const goShopFromFeed = () => {
  closeFeed()
  router.push('/bag/shop')
}

const pickFeedReaction = (item) => {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
  if (feedRuleOf(item) === 'mouth') {
    return pick(['谢谢开拓者，很好吃…', '唔…好吃，我还想再要一点', '这个味道，我会记住的。谢谢你，开拓者'])
  }
  if ([2, 13, 23, 33, 34, 35].includes(item.id)) {
    return pick(['……开拓者，你确定这是礼物吗？', '我、我会好好收着的……大概。', '谢谢你？……吧。'])
  }
  return pick(['这个我会好好收着的，谢谢你，开拓者', '是给我的吗？谢谢…我很喜欢', '开拓者挑的东西，我都喜欢'])
}

const consumeFeed = (item) => {
  // 走 store.useItem：扣库存 + 结算好感 / 行动点 + 任务统计，与仓库「使用」同一条逻辑
  const ok = inventoryStore.useItem(item.id)
  if (!ok) return
  const eff = item.decs2 ? `：${item.decs2}` : ''
  ElMessage.success(`投喂了「${item.name}」${eff}`)
  showBubble(pickFeedReaction(item), 5000)
}

// —— 长按模型 2 秒 ——
const onFeedPointerDown = (e) => {
  if (feedOpen.value || adjustMode.value) return
  if (e.pointerType === 'mouse' && e.button !== 0) return
  if (e.target?.closest?.('button, a, input, select, textarea, .model-adjust-panel, .home-fab-group, .launch-fab, .character-stats, .nav-bar, .feed-layer')) return
  const layout = getModelLayout()
  if (!pointInRect({ x: e.clientX, y: e.clientY }, layout.bounds)) return
  cancelLongPress()
  lpPointerId = e.pointerId
  lpStart = { x: e.clientX, y: e.clientY }
  longPress.active = true
  longPress.x = e.clientX
  longPress.y = e.clientY
  lpTimer = setTimeout(() => {
    lpTimer = null
    lpPointerId = null
    longPress.active = false
    openFeed()
  }, FEED_LONG_PRESS_MS)
}

// —— 从托盘中拖出物品 ——
const beginFeedDrag = (e, pending) => {
  pendingChip = null
  feedLayout.value = getModelLayout()
  feedDrag.value = {
    pointerId: pending.pointerId,
    item: pending.item,
    rule: pending.rule,
    x: e.clientX,
    y: e.clientY,
  }
  feedNear.value = isDropHit(feedDrag.value, feedLayout.value)
}

// 托盘空白处（或未落在 chip 上）拖动：横向滚动
const onTrayPointerDown = (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  trayScroll = {
    pointerId: e.pointerId,
    startX: e.clientX,
    startScroll: trayEl.value?.scrollLeft || 0,
  }
  if (e.pointerType === 'mouse') e.preventDefault()
}

const onChipPointerDown = (e, item) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  pendingChip = {
    pointerId: e.pointerId,
    pointerType: e.pointerType || 'mouse',
    item,
    rule: feedRuleOf(item) || 'model',
    startX: e.clientX,
    startY: e.clientY,
  }
}

const onTrayWheel = (e) => {
  const el = trayEl.value
  if (!el) return
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
  el.scrollLeft += e.deltaY
  e.preventDefault()
}

const onFeedPointerMove = (e) => {
  // 长按中挪动超过阈值 → 取消
  if (lpPointerId != null && e.pointerId === lpPointerId) {
    if (Math.hypot(e.clientX - lpStart.x, e.clientY - lpStart.y) > 12) cancelLongPress()
  }

  if (pendingChip && e.pointerId === pendingChip.pointerId) {
    const dx = e.clientX - pendingChip.startX
    const dy = e.clientY - pendingChip.startY
    if (pendingChip.pointerType === 'mouse') {
      if (Math.hypot(dx, dy) < 10) return
      // 鼠标横拖 → 当滚动条用；其余方向拖出 → 开始拖物品
      if (dy > -4 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        trayScroll = {
          pointerId: e.pointerId,
          startX: pendingChip.startX,
          startScroll: trayEl.value?.scrollLeft || 0,
        }
        pendingChip = null
        return
      }
      beginFeedDrag(e, pendingChip)
    } else {
      // 触屏：横向交给浏览器原生 pan-x 滚动，向上拖出才拿起物品
      if (dy < -14) beginFeedDrag(e, pendingChip)
      else if (dy > 14) pendingChip = null
    }
    return
  }

  if (trayScroll && e.pointerId === trayScroll.pointerId) {
    const el = trayEl.value
    if (el) el.scrollLeft = trayScroll.startScroll - (e.clientX - trayScroll.startX)
    return
  }

  if (feedDrag.value && e.pointerId === feedDrag.value.pointerId) {
    feedDrag.value.x = e.clientX
    feedDrag.value.y = e.clientY
    // 拖拽期间模型不动，用拿起时算好的布局判定，避免每帧重算包围盒
    feedNear.value = isDropHit(feedDrag.value, feedLayout.value)
  }
}

const finishFeedDrag = (e) => {
  const drag = feedDrag.value
  if (!drag) return
  if (typeof e?.clientX === 'number') {
    drag.x = e.clientX
    drag.y = e.clientY
  }
  const layout = getModelLayout()
  feedLayout.value = layout
  const hit = isDropHit(drag, layout)
  feedDrag.value = null
  feedNear.value = false
  if (!hit) {
    if (drag.rule === 'mouth') ElMessage.warning(`「${drag.item.name}」要放到流萤头边才算投喂哦`)
    else ElMessage.warning(`把「${drag.item.name}」拖到流萤身边再松手`)
    return
  }
  consumeFeed(drag.item)
}

const onFeedPointerUp = (e) => {
  if (lpPointerId != null && e.pointerId === lpPointerId) cancelLongPress()
  if (pendingChip && e.pointerId === pendingChip.pointerId) pendingChip = null
  if (trayScroll && e.pointerId === trayScroll.pointerId) trayScroll = null
  if (feedDrag.value && e.pointerId === feedDrag.value.pointerId) finishFeedDrag(e)
}

const onFeedPointerCancel = (e) => {
  if (lpPointerId != null && e.pointerId === lpPointerId) cancelLongPress()
  if (pendingChip && e.pointerId === pendingChip.pointerId) pendingChip = null
  if (trayScroll && e.pointerId === trayScroll.pointerId) trayScroll = null
  if (feedDrag.value && e.pointerId === feedDrag.value.pointerId) {
    feedDrag.value = null
    feedNear.value = false
  }
}

const onFeedViewportResize = () => {
  if (feedOpen.value) feedLayout.value = getModelLayout()
}

// 好感度阶段：跨入新区间时显示台词
let lastAffectionStage = -1
watch(affection, (v) => {
  const newStage = getAffectionStage(v)
  if (lastAffectionStage >= 0 && newStage !== lastAffectionStage) {
    const g = getAffectionGreeting(v)
    if (g) showBubble(g, 6000)
  }
  lastAffectionStage = newStage
})

// 悬浮入口反馈
const onHoverGameEntry = () => showBubble(getHoverGreeting('gameEntry'))
const onHoverIdle = () => showBubble(getHoverGreeting('idle'))
const onHoverLaunchGame = () => showBubble(getHoverGreeting('launchGame'))

const loadPlayerStats = () => {
  // 等级（与 notify 页面共享 localStorage，升级后回首页刷新）
  const savedLevel = localStorage.getItem(LEVEL_KEY)
  if (savedLevel) {
    try {
      const p = JSON.parse(savedLevel)
      level.value = p.level ?? 0
    } catch (e) {
      console.warn('读取等级数据失败')
    }
  }
}

const characterStyle = computed(() => ({
  transform: `translate(-50%, -50%)`,
}))

//  官方游戏启动 
const GAME_PATH_KEY = 'official_game_path'
const gamePath = ref('')
const hasGamePath = computed(() => !!gamePath.value)

const showTip = (message, type = 'info') => {
  const div = document.createElement('div')
  div.className = `custom-alert custom-alert-${type}`
  div.textContent = message
  Object.assign(div.style, {
    position: 'fixed',
    top: '20px',
    left: '50%',
    transform: 'translateX(-50%)',
    padding: '12px 28px',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '500',
    zIndex: '10001',
    color: '#fff',
    background: type === 'success' ? '#52c41a' : type === 'error' ? '#e74c3c' : '#1677ff',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    transition: 'opacity 0.3s ease'
  })
  document.body.appendChild(div)
  setTimeout(() => {
    div.style.opacity = '0'
    setTimeout(() => div.remove(), 300)
  }, 2000)
}

const handleLaunchGame = async () => {
  if (!window.electronAPI?.isElectron) {
    showTip('请在桌面端使用此功能', 'error')
    return
  }
  try {
    const result = await window.electronAPI.launchGame(gamePath.value)
    showTip(result.msg, result.success ? 'success' : 'error')
  } catch (err) {
    showTip('启动失败: ' + err.message, 'error')
  }
}

onMounted(() => {
  inventoryStore.loadData()
  loadPlayerStats()
  loadRenderMode()
  loadSpriteTransforms()
  // 好感度/行动点面板：桌面端按住右键显示，松开/失焦隐藏；移动端长按显示
  window.addEventListener('mousedown', onStatsMouseDown)
  window.addEventListener('mouseup', onStatsMouseUp)
  window.addEventListener('blur', onStatsBlur)
  window.addEventListener('touchstart', onStatsTouchStart, { passive: true })
  window.addEventListener('touchmove', onStatsTouchMove, { passive: true })
  window.addEventListener('touchend', onStatsTouchEnd, { passive: true })
  window.addEventListener('touchcancel', onStatsTouchEnd, { passive: true })
  // 投喂交互：长按模型 2 秒 / 托盘拖动 / 拖拽投喂
  window.addEventListener('pointerdown', onFeedPointerDown)
  window.addEventListener('pointermove', onFeedPointerMove)
  window.addEventListener('pointerup', onFeedPointerUp)
  window.addEventListener('pointercancel', onFeedPointerCancel)
  window.addEventListener('resize', onFeedViewportResize)
  const saved = localStorage.getItem(GAME_PATH_KEY)
  if (saved) gamePath.value = saved
  // 问候气泡触发：优先签到反馈，其次每日登录问候
  const pending = localStorage.getItem('pending_greeting')
  if (pending === 'sign') {
    localStorage.removeItem('pending_greeting')
    showBubble(getSignGreeting())
  } else {
    const today = new Date().toDateString()
    const last = localStorage.getItem('last_login_greeting_date')
    if (last !== today) {
      localStorage.setItem('last_login_greeting_date', today)
      showBubble(getLoginGreeting())
    }
  }
  // 初始化好感度阶段基线（避免首次进入就触发阶段台词）
  lastAffectionStage = getAffectionStage(affection.value)

  // 首页背景昼夜自动切换：进入即判定一次，之后每 60s 再判定
  // 19:00 ~ 次日 06:00 切到 bg_new2.jpg（夜间背景），白天恢复原配置
  bgStore.applyHomeDayNight()
  homeNightTimer = setInterval(() => bgStore.applyHomeDayNight(), 60000)
})

// keep-alive 缓存：控制 PMXCharacter 渲染/追踪
onActivated(() => {
  pageActive.value = true
  // 每次从别的页面回来都重读一次玩家数据。
  // ★ 以前只在 onMounted 读，而 Home 在 keep-alive 里不会重新挂载 ——
  //   于是在个人页升级后回到主页，行动点上限还是旧的，要手动刷新才生效（2026-10-09 修）
  loadPlayerStats()
  inventoryStore.loadData()
  // 设置页可能改过「使用模型动作」，回到首页时同步
  modelMotionEnabled.value = localStorage.getItem('model_motion_enabled') !== 'false'
})

onDeactivated(() => {
  pageActive.value = false
  closeFeed()
})

onBeforeUnmount(() => {
  if (bubbleTimer) clearTimeout(bubbleTimer)
  if (typeTimer) clearInterval(typeTimer)
  if (homeNightTimer) clearInterval(homeNightTimer)
  window.removeEventListener('mousedown', onStatsMouseDown)
  window.removeEventListener('mouseup', onStatsMouseUp)
  window.removeEventListener('blur', onStatsBlur)
  window.removeEventListener('touchstart', onStatsTouchStart)
  window.removeEventListener('touchmove', onStatsTouchMove)
  window.removeEventListener('touchend', onStatsTouchEnd)
  window.removeEventListener('touchcancel', onStatsTouchEnd)
  window.removeEventListener('pointerdown', onFeedPointerDown)
  window.removeEventListener('pointermove', onFeedPointerMove)
  window.removeEventListener('pointerup', onFeedPointerUp)
  window.removeEventListener('pointercancel', onFeedPointerCancel)
  window.removeEventListener('resize', onFeedViewportResize)
  closeFeed()
  cancelStatsPress()
  window.removeEventListener('pointerdown', onImgPointerDown)
  window.removeEventListener('pointermove', onImgPointerMove)
  window.removeEventListener('pointerup', endImgDrag)
  window.removeEventListener('wheel', onImgWheel)
})
</script>

<style scoped src="@/assets/styles/Home.css"></style>