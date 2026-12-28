<template>
  <Teleport to="body">
    <div v-if="show" class="jm-overlay" @click.self="close" @wheel.prevent.stop="noop">
      <div class="jm-modal" role="dialog" aria-modal="true" aria-label="Java 运行环境">
        <div class="jm-header">
          <span><i class="fa-solid fa-mug-hot"></i> Java 运行环境</span>
          <button type="button" class="jm-close" :disabled="downloading" title="关闭" @click="close">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div class="jm-body" @wheel.stop @touchmove.stop>
          <p class="jm-intro">
            「电脑配置检测 / 模型下载 / 萤宝图片识别」由 Java 程序执行，需要
            <b>Java {{ minMajor }} 或更高版本</b>。<br />
            电脑上已有 Java 可直接使用；没有的话，点「一键下载」安装精简版运行环境（约 45 MB），
            只解压到本软件数据目录，不改系统环境变量，也不影响电脑里其它 Java。
          </p>
          <div v-if="reason" class="jm-reason"><i class="fa-solid fa-circle-info"></i> {{ reason }}</div>

          <!-- 下载 / 解压中 -->
          <template v-if="downloading">
            <div class="jm-progress">
              <div class="jm-progress-bar"><i :style="{ width: (dl.percent || 0) + '%' }"></i></div>
              <div class="jm-progress-text">
                <span>{{ dl.message || '正在下载…' }}</span>
                <span v-if="dl.stage === 'download' && dl.totalBytes">
                  · {{ fmtBytes(dl.doneBytes) }} / {{ fmtBytes(dl.totalBytes) }}（{{ dl.percent || 0 }}%）
                </span>
              </div>
            </div>
            <div class="jm-actions">
              <button type="button" class="jm-btn ghost" @click="cancelDownload">
                <i class="fa-solid fa-ban"></i> 取消下载
              </button>
            </div>
          </template>

          <!-- 检测中 -->
          <div v-else-if="phase === 'checking'" class="jm-state">
            <i class="fa-solid fa-spinner fa-spin"></i> 正在检测本机 Java…
          </div>

          <!-- 已找到可用 Java -->
          <template v-else-if="phase === 'ready' && java">
            <div class="jm-state ok">
              <div class="jm-ok-title"><i class="fa-solid fa-circle-check"></i> 已找到可用的 Java</div>
              <div class="jm-kv"><span>版本</span><b>Java {{ java.version }}</b></div>
              <div class="jm-kv"><span>来源</span><b>{{ sourceLabel(java.source) }}</b></div>
              <div class="jm-kv"><span>路径</span><b class="jm-path">{{ java.path }}</b></div>
            </div>
            <div class="jm-actions">
              <button type="button" class="jm-btn primary" @click="confirmReady">
                <i class="fa-solid fa-check"></i> 继续
              </button>
              <button type="button" class="jm-btn ghost" @click="detect(true)">
                <i class="fa-solid fa-rotate"></i> 重新检测
              </button>
              <button type="button" class="jm-btn ghost" @click="choosePath">
                <i class="fa-solid fa-folder-open"></i> 换个 java.exe
              </button>
            </div>
          </template>

          <!-- 未找到 / 出错 -->
          <template v-else>
            <div v-if="phase === 'error'" class="jm-state error">
              <i class="fa-solid fa-circle-exclamation"></i>
              <div>{{ errorMsg || '检测失败' }}</div>
            </div>
            <div v-else class="jm-state warn">
              <i class="fa-solid fa-triangle-exclamation"></i>
              <div>
                <div>未检测到 Java {{ minMajor }} 或更高版本</div>
                <div v-if="tooOld.length" class="jm-sub">
                  已检测到旧版本：{{ tooOld.map((t) => `Java ${t.version}`).join('、') }}（版本过低，需要升级）
                </div>
              </div>
            </div>

            <div class="jm-actions">
              <button type="button" class="jm-btn primary" :disabled="detecting" @click="startDownload">
                <i class="fa-solid fa-cloud-arrow-down"></i> 一键下载 Java 运行环境
              </button>
              <button type="button" class="jm-btn ghost" :disabled="detecting" @click="choosePath">
                <i class="fa-solid fa-folder-open"></i> 选择本机 java.exe
              </button>
              <button type="button" class="jm-btn ghost" :disabled="detecting" @click="detect(true)">
                <i class="fa-solid fa-rotate"></i> 我已安装，重新检测
              </button>
              <button type="button" class="jm-btn ghost" @click="openSite">
                <i class="fa-solid fa-globe"></i> 去官网下载
              </button>
              <button type="button" class="jm-btn text" @click="close">暂不安装</button>
            </div>
            <div v-if="note" class="jm-note">{{ note }}</div>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  show: { type: Boolean, default: false },
  reason: { type: String, default: '' },
})
const emit = defineEmits(['update:show', 'resolved'])

const api = typeof window !== 'undefined' ? window.electronAPI : null
const hasApi = !!(api && typeof api.javaDetect === 'function')

const minMajor = ref(17)
const phase = ref('checking') // checking | ready | missing | error
const java = ref(null) // { path, version, major, source }
const tooOld = ref([])
const errorMsg = ref('')
const note = ref('')
const dl = ref({ status: '', stage: '', percent: 0, doneBytes: 0, totalBytes: 0, message: '' })
const officialPage = ref('https://adoptium.net/temurin/releases/?version=17&os=windows&arch=x64&package_type=jre')
const detecting = ref(false)

const downloading = computed(() => dl.value?.status === 'running')

const SOURCE_LABEL = {
  saved: '上次使用的 Java',
  bundled: '软件下载的运行环境',
  JAVA_HOME: 'JAVA_HOME 环境变量',
  PATH: '系统 PATH',
  common: '常见安装目录',
  registry: '系统注册表',
  manual: '手动选择',
}
function sourceLabel(s) {
  return SOURCE_LABEL[s] || s || '—'
}
function fmtBytes(n) {
  n = Number(n) || 0
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB'
  if (n >= 1024) return (n / 1024).toFixed(0) + ' KB'
  return n + ' B'
}

// ===== 滚动锁（弹窗打开时背景不可滚；弹窗内部正常滚） =====
const lockState = { locked: false, body: '', html: '' }
function onWheelCapture(e) {
  const path = e.composedPath?.() || []
  const inside = path.some((el) => el instanceof HTMLElement && el.closest('.jm-modal'))
  if (!inside) {
    e.preventDefault()
    e.stopPropagation()
  }
}
function lockScroll() {
  if (lockState.locked) return
  lockState.locked = true
  lockState.body = document.body.style.overflow
  lockState.html = document.documentElement.style.overflow
  document.body.style.overflow = 'hidden'
  document.documentElement.style.overflow = 'hidden'
  window.addEventListener('wheel', onWheelCapture, { capture: true, passive: false })
  window.addEventListener('touchmove', onWheelCapture, { capture: true, passive: false })
}
function unlockScroll() {
  if (!lockState.locked) return
  lockState.locked = false
  document.body.style.overflow = lockState.body
  document.documentElement.style.overflow = lockState.html
  window.removeEventListener('wheel', onWheelCapture, true)
  window.removeEventListener('touchmove', onWheelCapture, true)
}
const noop = () => {}

// ===== 检测 / 下载 / 选择 =====
async function detect(force = false) {
  if (!hasApi) {
    phase.value = 'error'
    errorMsg.value = '当前环境不支持 Java 检测（仅桌面端可用）'
    return
  }
  detecting.value = true
  if (force) {
    phase.value = 'checking'
    errorMsg.value = ''
    note.value = ''
  }
  try {
    const res = await api.javaDetect({ force: !!force })
    if (res?.minMajor) minMajor.value = res.minMajor
    if (res?.found) {
      java.value = { path: res.path, version: res.version, major: res.major, source: res.source }
      tooOld.value = res.tooOld || []
      phase.value = 'ready'
    } else if (res?.ok) {
      java.value = null
      tooOld.value = res.tooOld || []
      phase.value = 'missing'
    } else {
      phase.value = 'error'
      errorMsg.value = res?.error || '检测失败'
    }
  } catch (e) {
    phase.value = 'error'
    errorMsg.value = (e && e.message) || String(e)
  } finally {
    detecting.value = false
  }
}

async function onOpen() {
  note.value = ''
  errorMsg.value = ''
  java.value = null
  tooOld.value = []
  phase.value = 'checking'
  lockScroll()
  if (!hasApi) {
    phase.value = 'error'
    errorMsg.value = '当前环境不支持 Java 检测（仅桌面端可用）'
    return
  }
  try {
    const info = await api.javaInfo?.()
    if (info?.officialPage) officialPage.value = info.officialPage
    if (info?.minMajor) minMajor.value = info.minMajor
  } catch (_) { /* 常量信息缺失不影响流程 */ }
  // 上次打开的下载若仍在进行，直接接上进度（进度事件仍在推送）
  try {
    const st = await api.javaDownloadStatus?.()
    if (st?.job?.status === 'running') {
      dl.value = st.job
      return
    }
  } catch (_) {}
  await detect(true)
}

async function startDownload() {
  if (!hasApi || downloading.value) return
  errorMsg.value = ''
  note.value = ''
  dl.value = { status: 'running', stage: 'prepare', percent: 0, doneBytes: 0, totalBytes: 0, message: '正在准备下载…' }
  try {
    const r = await api.javaDownload()
    if (r?.ok) {
      java.value = { path: r.path, version: r.version, major: r.major, source: 'bundled' }
      phase.value = 'ready'
      dl.value = { ...dl.value, status: 'done', percent: 100, message: `已安装 Java ${r.version}` }
      return
    }
    if (r?.cancelled) {
      dl.value = { ...dl.value, status: '', percent: 0 }
      phase.value = 'missing'
      note.value = '已取消下载，未安装任何文件'
      return
    }
    phase.value = 'error'
    errorMsg.value = r?.error || dl.value.error || '下载失败'
    dl.value = { ...dl.value, status: '' }
  } catch (e) {
    phase.value = 'error'
    errorMsg.value = (e && e.message) || String(e)
    dl.value = { ...dl.value, status: '' }
  }
}

async function cancelDownload() {
  if (!hasApi) return
  try {
    const r = await api.javaCancelDownload()
    if (!r?.ok) note.value = r?.error || '取消失败'
  } catch (e) {
    note.value = (e && e.message) || '取消失败'
  }
}

async function choosePath() {
  if (!hasApi) return
  try {
    const r = await api.javaChoosePath()
    if (r?.canceled) return
    if (!r?.ok) {
      phase.value = 'error'
      errorMsg.value = r?.error || '该 Java 不可用'
      return
    }
    java.value = { path: r.path, version: r.version, major: r.major, source: r.source || 'manual' }
    tooOld.value = []
    phase.value = 'ready'
    note.value = ''
  } catch (e) {
    phase.value = 'error'
    errorMsg.value = (e && e.message) || String(e)
  }
}

function openSite() {
  try { api?.openExternal?.(officialPage.value) } catch (_) {}
}

function confirmReady() {
  if (!java.value) return
  emit('resolved', { ...java.value })
  emit('update:show', false)
}

function close() {
  if (downloading.value) {
    note.value = '正在下载 Java 运行环境，请等待完成或先取消下载'
    return
  }
  emit('update:show', false)
}

let offProgress = null
watch(() => props.show, (v) => {
  if (v) onOpen()
  else unlockScroll()
})
onMounted(() => {
  if (hasApi && api.onJavaDownloadProgress) {
    offProgress = api.onJavaDownloadProgress((job) => {
      if (job) dl.value = job
    })
  }
  if (props.show) onOpen()
})
onBeforeUnmount(() => {
  unlockScroll()
  if (offProgress) { try { offProgress() } catch (_) {} }
})
</script>

<style scoped>
.jm-overlay {
  position: fixed;
  inset: 0;
  z-index: 13000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(44, 32, 18, 0.58);
  backdrop-filter: blur(5px);
  overscroll-behavior: contain;
}
.jm-modal {
  width: min(94vw, 580px);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #fffaf0 0%, #fbf4e4 55%, #f3e6ce 100%);
  border: 1px solid rgba(200, 152, 46, 0.42);
  border-radius: 16px;
  box-shadow: 0 18px 50px rgba(44, 32, 18, 0.35);
  color: #3a3126;
  overflow: hidden;
}
.jm-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 18px;
  font-size: 15px;
  font-weight: 700;
  color: #8a6a2e;
  border-bottom: 1px solid rgba(200, 152, 46, 0.3);
}
.jm-header i { margin-right: 6px; }
.jm-close {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: rgba(200, 152, 46, 0.14);
  color: #8a6a2e;
  cursor: pointer;
}
.jm-close:disabled { opacity: 0.45; cursor: not-allowed; }
.jm-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px 18px 18px;
  font-size: 13px;
  line-height: 1.65;
}
.jm-intro { margin: 0 0 12px; font-size: 12.5px; color: #6b5a40; }
.jm-intro b { color: #8a5f22; }
.jm-reason {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  padding: 8px 11px;
  margin-bottom: 12px;
  border-radius: 9px;
  background: #fff4dc;
  border: 1px solid rgba(176, 138, 74, 0.45);
  color: #7a5a1e;
  font-size: 12px;
  line-height: 1.55;
}
.jm-state {
  display: flex;
  gap: 9px;
  align-items: flex-start;
  padding: 12px 14px;
  border-radius: 10px;
  background: #fffdf8;
  border: 1px solid rgba(176, 138, 74, 0.3);
  font-size: 13px;
}
.jm-state > i { margin-top: 3px; color: #a5763c; }
.jm-state.ok { border-color: rgba(45, 122, 95, 0.45); background: #f3fbf6; }
.jm-state.ok > i { color: #2d7a5f; }
.jm-state.warn { border-color: rgba(176, 138, 74, 0.55); background: #fff7e4; }
.jm-state.warn > i { color: #b07a1e; }
.jm-state.error { border-color: rgba(181, 70, 47, 0.45); background: #fdf2ee; color: #9c3b2b; }
.jm-state.error > i { color: #b5462f; }
.jm-ok-title { font-weight: 700; color: #2d7a5f; margin-bottom: 6px; }
.jm-kv { display: flex; gap: 8px; font-size: 12px; color: #6b5a40; margin-top: 3px; }
.jm-kv > span { flex-shrink: 0; width: 34px; color: #8a7757; }
.jm-kv > b { font-weight: 600; word-break: break-all; }
.jm-path { font-weight: 500 !important; font-size: 11.5px; }
.jm-sub { margin-top: 4px; font-size: 11.5px; color: #8a6a2e; }
.jm-progress { margin-top: 2px; }
.jm-progress-bar {
  height: 8px;
  border-radius: 5px;
  background: rgba(176, 138, 74, 0.22);
  overflow: hidden;
}
.jm-progress-bar i {
  display: block;
  height: 100%;
  border-radius: 5px;
  background: linear-gradient(90deg, #c79a55, #a5763c);
  transition: width 0.25s ease;
}
.jm-progress-text {
  margin-top: 6px;
  font-size: 12px;
  color: #6b5a40;
  word-break: break-all;
}
.jm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 14px;
}
.jm-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border: 1px solid rgba(176, 138, 74, 0.45);
  border-radius: 9px;
  background: #fffdf8;
  color: #6b5a40;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease, opacity 0.2s ease;
}
.jm-btn:hover:not(:disabled) { background: #f3ead8; }
.jm-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.jm-btn.primary {
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  color: #38280e;
  border-color: transparent;
}
.jm-btn.primary:hover:not(:disabled) { background: linear-gradient(145deg, #e8af4c, #b97e2c); }
.jm-btn.ghost { background: #fffdf8; }
.jm-btn.text {
  background: transparent;
  border-color: transparent;
  color: #8a7757;
  padding-left: 6px;
  padding-right: 6px;
}
.jm-btn.text:hover:not(:disabled) { background: transparent; color: #6b5a40; text-decoration: underline; }
.jm-note { margin-top: 10px; font-size: 12px; color: #8a6a2e; }
@media (max-width: 640px) {
  .jm-modal { width: 96vw; }
  .jm-body { padding: 12px 14px 14px; }
}
</style>
