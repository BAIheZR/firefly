<template>
  <div class="md-panel">
    

        <div class="md-actions">
          <button type="button" class="md-btn primary" :disabled="loading" @click="loadAdvise(false)">
            <i class="fa-solid fa-microchip"></i>
            <span>{{ loading ? '检测中…' : '检测电脑配置并推荐' }}</span>
          </button>
          <button type="button" class="md-btn ghost" :disabled="cleaning || downloadActive" @click="cleanResiduals">
            <i class="fa-solid fa-broom"></i>
            <span>{{ cleaning ? '清理中…' : '清理下载残留' }}</span>
          </button>
          <button type="button" class="md-btn ghost" @click="openImageConfig">
            <i class="fa-solid fa-image"></i>
            <span>萤宝图片识别配置</span>
          </button>
          <button type="button" class="md-btn ghost" :class="{ 'is-on': prefetchOn }" @click="togglePrefetch">
            <i :class="prefetchOn ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle'"></i>
            <span>预写今日故事：{{ prefetchOn ? '开' : '关' }}</span>
          </button>
          <span class="md-status" :class="{ error: statusError }">{{ statusText }}</span>
        </div>

        <div v-if="notReady" class="md-banner">
          <i class="fa-solid fa-circle-info"></i>
          <span>{{ notReadyMsg }}。以下仅展示模型清单（共 3 类 {{ catalog.models.length }} 个），分值 / 推荐 / 下载需等待接口接入后可用。</span>
        </div>

        <div v-else-if="javaMissing" class="md-banner">
          <i class="fa-solid fa-mug-hot"></i>
          <span>
            未检测到 Java 17+ 运行环境，电脑配置检测与模型下载暂不可用。
            <button type="button" class="md-link" @click="openJavaSetup('', 'advise')">安装 / 选择 Java</button>
          </span>
        </div>

        <div v-if="hardware" class="md-hw">
          <div class="md-hw-item">
            <span class="md-hw-label">CPU</span>
            <b>{{ hardware.cpu || '未知' }}</b>
            <small>{{ hardware.cores }} 核 / {{ hardware.logical }} 线程 · {{ hardware.os || '' }}</small>
          </div>
          <div class="md-hw-item">
            <span class="md-hw-label">内存</span>
            <b>{{ fmtMem(hardware.memTotalMb) }}</b>
            <small v-if="hardware.memFreeMb">当前可用 {{ fmtMem(hardware.memFreeMb) }}</small>
          </div>
          <div class="md-hw-item">
            <span class="md-hw-label">显卡 / 显存</span>
            <b>{{ gpuText }}</b>
            <small>{{ gpus.length ? '按显存挑生成模型档位' : '未检测到独立显卡，将按内存推荐' }}</small>
          </div>
          <div class="md-hw-item">
            <span class="md-hw-label">下载目录所在盘</span>
            <b class="md-hw-path">{{ hardware.basePath || '—' }}</b>
            <small>{{ fmtMem(hardware.baseFreeMb) }} 可用</small>
          </div>
        </div>

        <!-- 模型目录：下载落点 + 支持手动放入模型 -->
        <div v-if="modelsRoot" class="md-dir">
          <div class="md-dir-head">
            <span class="md-dir-label"><i class="fa-solid fa-folder-tree"></i> 模型目录</span>
            <code class="md-dir-path" :title="modelsRoot">{{ modelsRoot }}</code>
            <button type="button" class="md-btn small ghost" @click="openModelsDir">
              <i class="fa-solid fa-folder-open"></i>
              <span>打开目录</span>
            </button>
          </div>
          <div class="md-dir-tip">
            可在线下载，也可手动放入：直接在模型目录里建 <code>WD14-ViT-v2</code> / <code>CLIP-ViT-B32</code> / <code>Qwen2.5-0.5B-Instruct</code> 等目录
            （或放到 <code>models/&lt;下载目录名&gt;</code>，如 <code>models/wd14-vit-v2</code>），里面放齐该模型必需文件即算「已安装」。
            每个模型需要的文件见下方模型说明。
          </div>
          <div v-if="rootFallback" class="md-dir-warn">
            <i class="fa-solid fa-triangle-exclamation"></i>
            <span>软件安装目录不可写（{{ installModelsPath }}），模型目录已自动改用上面的路径；把模型放到软件安装目录旁不会被检测到。</span>
          </div>
          <div v-if="unknownModels.length" class="md-extra">
            <div class="md-extra-title">
              <i class="fa-solid fa-box-open"></i>
              模型目录里还发现 {{ unknownModels.length }} 个不在支持列表中的模型文件夹（仅列出，暂不能用于检测 / 推理）：
            </div>
            <div class="md-extra-list">
              <span v-for="u in unknownModels" :key="u.path" class="md-extra-item" :title="u.path">
                {{ u.type === 'root' ? '' : 'models/' }}{{ u.name }}
              </span>
            </div>
          </div>
        </div>

        <div class="md-tabs">
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            class="md-tab"
            :class="{ active: cat.id === activeTab }"
            @click="activeTab = cat.id"
          >
            <span>{{ cat.name }}</span>
            <em>{{ countOf(cat.id) }}</em>
          </button>
        </div>

        <div v-if="currentCat" class="md-cat-head">
          <span class="md-cat-desc">{{ currentCat.desc }}</span>
          <span v-if="currentCat.bestName" class="md-cat-best">
            <i class="fa-solid fa-star"></i>
            本机推荐：{{ currentCat.bestName }}（{{ currentCat.bestScore }} 分）
          </span>
        </div>

        <div class="md-list">
          <div v-for="m in currentModels" :key="m.id" class="md-row" :class="{ installed: !!m.installed }">
            <div class="md-main">
              <div class="md-name">
                <span>{{ m.name }}</span>
                <span v-if="m.installed" class="md-tag ok">已安装</span>
                <span v-if="m.recommend" class="md-tag best"><b>推荐</b></span>
                <span v-if="m.runLevel" class="md-tag" :class="'lv-' + m.runLevel">{{ RUN_LEVEL_ZH[m.runLevel] || m.runLevel }}</span>
              </div>
              <div class="md-meta">
                {{ m.params }} · {{ fmtSizeMb(m.sizeMb) }} · 质量 {{ m.quality }}
                <template v-if="m.note"> · {{ m.note }}</template>
              </div>
              <div v-if="m.installedPath || (m.reasons && m.reasons.length)" class="md-reason">
                <span v-if="m.installedPath">位置：{{ m.installedPath }}</span>
                <span v-if="m.installedPath && m.reasons && m.reasons.length"> · </span>
                <span>{{ (m.reasons || []).join(' · ') }}</span>
              </div>
              <div v-if="showProgress(m)" class="md-progress">
                <div class="md-progress-bar"><i :style="{ width: (job?.percent || 0) + '%' }"></i></div>
                <div class="md-progress-text">
                  <template v-if="job?.status === 'done'">{{ job.message || '下载完成' }}</template>
                  <template v-else>
                    {{ job?.file ? job.file + ' · ' : '' }}{{ fmtBytes(job?.doneBytes) }} / {{ fmtBytes(job?.totalBytes) }}
                    （{{ job?.percent || 0 }}%）
                  </template>
                </div>
              </div>
            </div>

            <div class="md-score" :class="{ none: m.score == null }">
              <b>{{ m.score != null ? m.score : '—' }}</b>
              <span>综合评分</span>
            </div>

            <div class="md-act">
              <button v-if="m.installed" type="button" class="md-btn small ghost" disabled>已安装</button>
              <button
                v-else-if="isThisDownloading(m)"
                type="button"
                class="md-btn small ghost"
                :disabled="job?.status === 'cancelling' || !interactive"
                @click="cancelDownload"
              >
                {{ job?.status === 'cancelling' ? '取消中…' : '取消下载' }}
              </button>
              <button
                v-else-if="m.canDownload"
                type="button"
                class="md-btn small"
                :disabled="!interactive || downloadActive || loading"
                :title="!interactive ? (notReady ? 'Java 模型检测接口尚未接入' : '需要 Java 17+ 运行环境，或先检测电脑配置') : ''"
                @click="startDownload(m)"
              >
                {{ downloadActive ? '下载中…' : '下载' }}
              </button>
              <button v-else type="button" class="md-btn small ghost" disabled>
                {{ interactive ? '不可下载' : '待接入' }}
              </button>
            </div>
          </div>
          <div v-if="!currentModels.length" class="md-empty">该类别下暂无模型</div>
        </div>

        <FireflyImageConfig :open="showImageConfig" @close="showImageConfig = false" />
    <JavaSetupModal v-model:show="javaModal" :reason="javaReason" @resolved="onJavaResolved" />
  </div>
</template>

<script setup>
defineOptions({ name: 'ModelDownloadPanel' })
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import catalog from '@/config/modelCatalog.js'
import FireflyImageConfig from '@/components/FireflyImageConfig.vue'
import JavaSetupModal from '@/components/JavaSetupModal.vue'
import { isStoryPrefetchEnabled, setStoryPrefetchEnabled } from '@/services/storyPrefetch'

const RUN_LEVEL_ZH = { smooth: '流畅', tight: '够用', slow: '偏慢', risky: '吃力', unsupported: '不可用' }
const api = typeof window !== 'undefined' ? window.electronAPI : null
const hasApi = !!(api && typeof api.modelAdvisorAdvise === 'function')

const loading = ref(false)
const cleaning = ref(false)
const advise = ref(null)
const notReady = ref(!hasApi)
const notReadyMsg = ref(hasApi ? '' : '当前环境不支持模型检测（仅桌面端可用）')
const statusText = ref('')
const statusError = ref(false)
const activeTab = ref('vision_tag')
const job = ref(null)
const showImageConfig = ref(false)
const openImageConfig = () => { showImageConfig.value = true }
// Java 运行环境弹窗：缺 Java 时由它引导安装 / 选择本机 java.exe
const javaModal = ref(false)
const javaReason = ref('')
const javaMissing = ref(false)
let pendingAction = null // 'advise' | 'download' | 'clean'
let pendingModelId = ''
function openJavaSetup(reason, action = 'advise') {
  javaReason.value = reason || ''
  pendingAction = action
  javaModal.value = true
}
function onJavaResolved() {
  javaModal.value = false
  javaMissing.value = false
  const act = pendingAction
  const mid = pendingModelId
  pendingAction = null
  pendingModelId = ''
  if (act === 'download' && mid) {
    const go = () => {
      const m = allModels.value.find((x) => x.id === mid)
      if (m) startDownload(m)
    }
    if (advise.value) go()
    else loadAdvise(false, false).then(go)
  } else if (act === 'clean') {
    cleanResiduals()
  } else {
    loadAdvise(false)
  }
}
const prefetchOn = ref(isStoryPrefetchEnabled())
const togglePrefetch = () => {
  prefetchOn.value = !prefetchOn.value
  setStoryPrefetchEnabled(prefetchOn.value)
}
let pollTimer = null

const hardware = computed(() => advise.value?.hardware || null)
const gpus = computed(() => (Array.isArray(hardware.value?.gpus) ? hardware.value.gpus : []))
const gpuText = computed(() => {
  if (!gpus.value.length) return '未检测到显卡'
  return gpus.value.map((g) => {
    const v = g.vramMb >= 1024 ? (g.vramMb / 1024).toFixed(1) + ' GB 显存' : (g.vramMb ? g.vramMb + ' MB 显存' : '共享显存')
    return `${g.name}（${v}）`
  }).join(' / ')
})
const interactive = computed(() => !notReady.value && !!advise.value)
// 模型目录信息（advise 返回）：实际路径 / 是否回退到用户目录 / 未在列表中的自备模型目录
const modelsRoot = computed(() => advise.value?.modelsRoot || '')
const rootFallback = computed(() => !!advise.value?.rootFallback)
const installModelsPath = computed(() => advise.value?.installModelsPath || '')
const unknownModels = computed(() => (Array.isArray(advise.value?.unknownModels) ? advise.value.unknownModels : []))
const categories = computed(() => {
  const list = advise.value?.categories || catalog.categories || []
  return list
})
const allModels = computed(() => advise.value?.models || catalog.models || [])
const currentCat = computed(() => categories.value.find((c) => c.id === activeTab.value) || categories.value[0] || null)
const currentModels = computed(() => {
  const cid = currentCat.value?.id
  if (!cid) return []
  return allModels.value
    .filter((m) => m.category === cid)
    .slice()
    .sort((a, b) => ((b.score ?? -1) - (a.score ?? -1)) || (b.quality - a.quality) || String(a.name).localeCompare(String(b.name)))
})
const downloadActive = computed(() => {
  const s = job.value?.status
  return s === 'running' || s === 'cancelling'
})

function countOf(catId) {
  return allModels.value.filter((m) => m.category === catId).length
}

function fmtBytes(n) {
  n = Number(n) || 0
  if (n >= 1024 * 1024 * 1024) return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB'
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(0) + ' MB'
  if (n >= 1024) return (n / 1024).toFixed(0) + ' KB'
  return n + ' B'
}

function fmtMem(mb) {
  mb = Number(mb) || 0
  if (!mb) return '—'
  return mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : mb + ' MB'
}

function fmtSizeMb(sizeMb) {
  const n = Number(sizeMb) || 0
  return n >= 1024 ? (n / 1024).toFixed(2) + ' GB' : n + ' MB'
}

function isThisDownloading(m) {
  return downloadActive.value && job.value?.modelId === m.id
}

function showProgress(m) {
  const j = job.value
  if (!j || j.modelId !== m.id) return false
  return j.status === 'running' || j.status === 'cancelling' || j.status === 'done'
}

function setStatus(text, isError = false) {
  statusText.value = text
  statusError.value = isError
}

function stopPoll() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
}

function startPoll() {
  stopPoll()
  pollTimer = setInterval(pollStatus, 500)
  pollStatus()
}

async function loadAdvise(silent, autoPrompt = true) {
  if (!hasApi) { notReady.value = true; return }
  if (!silent) { loading.value = true; setStatus('正在检测本机配置（Java）…') }
  try {
    const res = await api.modelAdvisorAdvise()
    if (res?.needJava) {
      notReady.value = false
      javaMissing.value = true
      if (!silent) setStatus(res.error || '未检测到 Java 17+ 运行环境', true)
      if (autoPrompt) openJavaSetup(res.error || '', 'advise')
      return
    }
    if (res?.notReady) {
      notReady.value = true
      notReadyMsg.value = res.error || 'Java 模型检测接口尚未接入'
      if (!silent) setStatus('', false)
      return
    }
    if (!res?.ok) throw new Error(res?.error || '检测失败')
    notReady.value = false
    javaMissing.value = false
    advise.value = res
    if (!categories.value.some((c) => c.id === activeTab.value) && categories.value.length) {
      activeTab.value = categories.value[0].id
    }
    if (!silent) setStatus('检测完成，按综合评分标注了每类推荐')
  } catch (e) {
    notReady.value = true
    notReadyMsg.value = (e && e.message) || String(e)
    setStatus('检测失败：' + notReadyMsg.value, true)
  } finally {
    loading.value = false
  }
}

function applyJob(nextJob) {
  job.value = nextJob || null
}

async function pollStatus() {
  try {
    const res = await api.modelAdvisorStatus()
    const j = res?.job
    if (!j) { stopPoll(); return }
    applyJob(j)
    if (j.status === 'running' || j.status === 'cancelling') {
      if (j.status === 'cancelling') setStatus('正在取消并清理残留…')
      else setStatus(`${j.message || '下载中'} ${j.percent || 0}%${j.file ? ' · ' + j.file : ''}`)
    } else {
      stopPoll()
      if (j.status === 'done') {
        setStatus(j.message || '下载完成')
        await loadAdvise(true)
      } else if (j.status === 'cancelled') {
        setStatus(j.message || '已取消，残留已清理')
        await loadAdvise(true)
      } else {
        setStatus('下载失败：' + (j.message || '未知错误'), true)
      }
    }
  } catch {
    // 轮询偶发抖动忽略，下个周期重试
  }
}

async function startDownload(m) {
  if (!interactive.value || downloadActive.value || loading.value) return
  setStatus('正在启动下载…')
  try {
    const res = await api.modelAdvisorDownload(m.id)
    if (res?.needJava) { pendingModelId = m.id; openJavaSetup(res.error || '', 'download'); return }
    if (res?.notReady) { notReady.value = true; notReadyMsg.value = res.error || '接口尚未接入'; return }
    if (!res?.ok) throw new Error(res?.error || '启动下载失败')
    applyJob(res.job)
    startPoll()
  } catch (e) {
    setStatus('启动下载失败：' + ((e && e.message) || e), true)
  }
}

async function cancelDownload() {
  if (!job.value) return
  setStatus('正在取消下载并清理残留…')
  try {
    const res = await api.modelAdvisorCancel()
    if (!res?.ok) throw new Error(res?.error || '取消失败')
    applyJob(res.job)
  } catch (e) {
    setStatus('取消失败：' + ((e && e.message) || e), true)
  }
}

async function cleanResiduals() {
  if (!hasApi || cleaning.value || downloadActive.value) return
  cleaning.value = true
  setStatus('正在清理下载残留…')
  try {
    const res = await api.modelAdvisorClean()
    if (res?.needJava) { openJavaSetup(res.error || '', 'clean'); return }
    if (res?.notReady) { notReady.value = true; notReadyMsg.value = res.error || '接口尚未接入'; return }
    if (!res?.ok) throw new Error(res?.error || '清理失败')
    const removed = Array.isArray(res.removed) ? res.removed : []
    setStatus(removed.length ? `已清理 ${removed.length} 项残留：${removed.join('、')}` : '没有发现下载残留')
    await loadAdvise(true)
  } catch (e) {
    setStatus('清理失败：' + ((e && e.message) || e), true)
  } finally {
    cleaning.value = false
  }
}

async function openModelsDir() {
  if (!hasApi || !api.modelAdvisorOpenDir) return
  try {
    const res = await api.modelAdvisorOpenDir()
    if (!res?.ok) setStatus('打开模型目录失败：' + (res?.error || '未知错误'), true)
  } catch (e) {
    setStatus('打开模型目录失败：' + ((e && e.message) || e), true)
  }
}

onMounted(async () => {
  if (!hasApi) return
  // 打开面板先静默检测：没 Java 时只在面板内提示，不自动弹窗打断
  await loadAdvise(false, false)
  // 面板打开时若已有下载在跑，接着轮询进度
  try {
    const res = await api.modelAdvisorStatus()
    const j = res?.job
    if (j && (j.status === 'running' || j.status === 'cancelling')) {
      applyJob(j)
      startPoll()
    }
  } catch {}
})

onBeforeUnmount(() => stopPoll())
</script>

<style scoped>
.md-panel {
  padding: 14px 16px 16px;
  border-radius: 12px;
  background: #fbf7ee;
  color: #3a3126;
  border: 1px solid rgba(176, 138, 74, 0.3);
}

.md-hint {
  font-size: 12px;
  line-height: 1.6;
  color: #6b5a40;
  margin-bottom: 10px;
}

.md-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.md-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(145deg, #c79a55, #a5763c);
  cursor: pointer;
  transition: filter 0.2s ease, background 0.2s ease, opacity 0.2s ease;
}

.md-btn:hover:not(:disabled) { background: linear-gradient(145deg, #b08a4a, #8a6a2e); }
.md-btn:disabled { opacity: 0.55; cursor: not-allowed; }

.md-btn.ghost {
  background: #fffdf8;
  color: #6b5a40;
  border-color: rgba(176, 138, 74, 0.45);
}

.md-btn.ghost:hover:not(:disabled) { background: #f3ead8; }
.md-btn.ghost.is-on {
  background: #eef8f2;
  color: #2D7A5F;
  border-color: rgba(45, 122, 95, 0.45);
}

.md-btn.small { padding: 6px 12px; font-size: 12px; }

.md-status {
  font-size: 12px;
  color: #6b5a40;
  word-break: break-all;
}

.md-status.error { color: #b5462f; }

.md-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 12px;
  margin-bottom: 10px;
  border-radius: 9px;
  background: #fff4dc;
  border: 1px solid rgba(176, 138, 74, 0.45);
  color: #7a5a1e;
  font-size: 12px;
  line-height: 1.55;
}

.md-banner i { margin-top: 2px; }

.md-link {
  border: none;
  background: transparent;
  padding: 0;
  margin-left: 2px;
  color: #8a5f22;
  font-size: 12px;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

.md-dir {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #fffdf8;
  border: 1px solid rgba(176, 138, 74, 0.3);
  font-size: 12px;
  color: #6b5a40;
  line-height: 1.55;
}
.md-dir-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.md-dir-label { font-weight: 700; color: #8a5f22; }
.md-dir-path {
  flex: 1;
  min-width: 160px;
  padding: 2px 6px;
  border-radius: 6px;
  background: #f4ead6;
  color: #5e4a2a;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 11.5px;
  word-break: break-all;
}
.md-dir-tip { margin-top: 6px; font-size: 11.5px; color: #7a6a52; }
.md-dir-tip code {
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(176, 138, 74, 0.14);
  font-family: ui-monospace, Consolas, monospace;
  font-size: 11px;
  color: #6b4a1e;
}
.md-dir-warn {
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 7px;
  background: #fff4dc;
  border: 1px solid rgba(176, 138, 74, 0.45);
  color: #7a5a1e;
  font-size: 11.5px;
}
.md-dir-warn i { margin-right: 4px; }
.md-extra { margin-top: 8px; }
.md-extra-title {
  margin-bottom: 4px;
  font-size: 11.5px;
  font-weight: 600;
  color: #8a6a2e;
}
.md-extra-list { display: flex; flex-wrap: wrap; gap: 5px; }
.md-extra-item {
  display: inline-block;
  max-width: 100%;
  padding: 1px 7px;
  border-radius: 999px;
  background: #f1e7d3;
  color: #6b5a40;
  font-size: 11px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.md-hw {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}

.md-hw-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 9px 11px;
  border-radius: 10px;
  background: #fffdf8;
  border: 1px solid rgba(176, 138, 74, 0.3);
}

.md-hw-label { font-size: 11px; color: #8a7757; }
.md-hw-item b { font-size: 13px; font-weight: 700; }
.md-hw-item small { font-size: 11px; color: #6b5a40; }
.md-hw-path { word-break: break-all; }

.md-tabs {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
  margin-bottom: 10px;
  border-bottom: 1px solid rgba(176, 138, 74, 0.28);
}

.md-tab {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 8px 8px 0 0;
  background: transparent;
  color: #6b5a40;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.md-tab em {
  font-style: normal;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(176, 138, 74, 0.18);
  color: #7a5a1e;
}

.md-tab:hover { background: rgba(176, 138, 74, 0.12); }

.md-tab.active {
  color: #8a5f22;
  border-bottom-color: #b08a4a;
  background: rgba(176, 138, 74, 0.1);
}

.md-cat-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 12px;
  color: #6b5a40;
  line-height: 1.5;
}

.md-cat-desc { flex: 1; min-width: 200px; }

.md-cat-best {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(199, 154, 85, 0.18);
  color: #8a5f22;
  font-weight: 600;
  white-space: nowrap;
}

.md-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 560px;
  overflow-y: auto;
  padding-right: 2px;
}

.md-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #fffdf8;
  border: 1px solid rgba(176, 138, 74, 0.28);
}

.md-row.installed { border-color: rgba(63, 169, 138, 0.5); background: #f7fbf6; }

.md-main { flex: 1; min-width: 0; }

.md-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: #3a3126;
}

.md-tag {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: #f1e7d3;
  color: #6b5a40;
}

.md-tag.ok { background: #dff3e9; color: #2e8b6f; }
.md-tag.best { background: linear-gradient(145deg, #c79a55, #a5763c); color: #fff; }
.md-tag.lv-smooth { background: #dff3e9; color: #2e8b6f; }
.md-tag.lv-tight { background: #e8f1df; color: #5c7a2e; }
.md-tag.lv-slow { background: #fdf0d6; color: #a5761c; }
.md-tag.lv-risky { background: #fbe3d8; color: #b5562f; }
.md-tag.lv-unsupported { background: #f1dede; color: #9c3b3b; }

.md-meta {
  margin-top: 3px;
  font-size: 12px;
  color: #6b5a40;
  line-height: 1.5;
  word-break: break-word;
}

.md-reason {
  margin-top: 2px;
  font-size: 11px;
  color: #8a7757;
  line-height: 1.5;
  word-break: break-word;
}

.md-progress { margin-top: 6px; }

.md-progress-bar {
  height: 6px;
  border-radius: 4px;
  background: rgba(176, 138, 74, 0.2);
  overflow: hidden;
}

.md-progress-bar i {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: linear-gradient(90deg, #c79a55, #a5763c);
  transition: width 0.3s ease;
}

.md-progress-text {
  margin-top: 3px;
  font-size: 11px;
  color: #6b5a40;
  word-break: break-all;
}

.md-score {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 58px;
  line-height: 1.2;
}

.md-score b { font-size: 17px; color: #a5763c; }
.md-score span { font-size: 10px; color: #8a7757; }
.md-score.none b { color: #c2b6a1; }

.md-act { flex-shrink: 0; width: 88px; display: flex; justify-content: flex-end; }
.md-act .md-btn { width: 100%; justify-content: center; }

.md-empty {
  padding: 24px;
  text-align: center;
  font-size: 12px;
  color: #8a7757;
}

@media (max-width: 640px) {
  .md-panel { padding: 12px 12px 14px; }
  .md-hw { grid-template-columns: 1fr; }
  .md-row { flex-wrap: wrap; }
  .md-score { width: auto; flex-direction: row; gap: 4px; }
  .md-act { width: 100%; }
  .md-act .md-btn { width: auto; padding: 6px 16px; }
}
</style>
