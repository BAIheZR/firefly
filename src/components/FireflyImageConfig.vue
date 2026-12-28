<template>
  <Teleport to="body">
    <div v-if="open" class="fic-mask" @click="close">
      <div class="fic-panel" @click.stop>
        <div class="fic-header">
          <span><i class="fa-solid fa-magnifying-glass"></i> 萤宝图片识别配置</span>
          <button class="fic-close" @click="close" title="关闭"><i class="fa-solid fa-xmark"></i></button>
        </div>

        <div class="fic-body">
          <p class="fic-intro">
            由 Java 全电脑扫描，或指定多个文件夹扫描；程序按「文件名关键词 / 参考图相似 / 流萤特征标签」三级找出相关图片，
            重复图只保留更清晰的那一张。再逐张确认或标错，确认后的图片路径会记入安装目录中的清单（纯路径文件，安装目录只读时自动存到用户数据目录），
            并作为后续识别的参考样本；日历每日故事也会按日期从这份清单里稳定挑图。
          </p>

          <!-- 并行识别配置：按本机硬件自动推荐，也可手动调整 -->
          <div class="fic-step fic-parallel">
            <div class="fic-step-title"><b>⚙</b> 并行识别配置（按本机硬件）</div>
            <div class="fic-row">
              <span class="fic-hw">
                {{ hw.cores }} 核 CPU · 内存 {{ hw.totalMb >= 1024 ? (hw.totalMb / 1024).toFixed(1) + ' GB' : hw.totalMb + ' MB' }}（可用 {{ hw.freeMb >= 1024 ? (hw.freeMb / 1024).toFixed(1) + ' GB' : hw.freeMb + ' MB' }}）
                · 自动推荐 <b>{{ hw.recommended }}</b> 路
              </span>
            </div>
            <div class="fic-row fic-parallel-row">
              <label class="fic-label" for="fic-workers">并行数量</label>
              <input id="fic-workers" class="fic-slider" type="range" :min="hw.min" :max="hw.max" v-model.number="workers" />
              <input class="fic-num" type="number" :min="hw.min" :max="hw.max" v-model.number="workers" />
              <button class="fic-btn small" :disabled="scanning" @click="useRecommended">使用推荐值</button>
              <button class="fic-btn small primary" :disabled="scanning" @click="saveWorkers">保存</button>
              <span class="fic-hint">{{ workersNote }}</span>
            </div>
          </div>

          <!-- 第一步：选择文件夹 -->
          <div class="fic-step">
            <div class="fic-step-title"><b>①</b> 选择要查找的文件夹</div>
            <div class="fic-row">
              <button class="fic-btn" :disabled="scanning" @click="pickFolders">
                <i class="fa-solid fa-folder-open"></i> 选择文件夹（可多选）
              </button>
              <button class="fic-btn primary" :disabled="scanning" @click="startScan(true)">
                <i class="fa-solid fa-hdd"></i> 全电脑查找
              </button>
              <span class="fic-hint">{{ roots.length ? `已选 ${roots.length} 个目录，点下方「开始查找」只扫这些目录` : '不选目录时点「全电脑查找」' }}</span>
            </div>
            <div v-if="roots.length" class="fic-roots">
              <div v-for="(r, i) in roots" :key="i" class="fic-root">
                <i class="fa-solid fa-folder"></i><span>{{ r }}</span>
                <button class="fic-root-del" :disabled="scanning" @click="roots.splice(i, 1)" title="移除"><i class="fa-solid fa-xmark"></i></button>
              </div>
            </div>
          </div>

          <!-- 第二步：开始查找 -->
          <div class="fic-step">
            <div class="fic-step-title"><b>②</b> 查找相关图片</div>
            <div class="fic-row">
              <button class="fic-btn" :disabled="scanning || !roots.length" @click="startScan(false)">
                <i class="fa-solid fa-magnifying-glass"></i> {{ scanning ? '查找中…' : '开始查找所选目录' }}
              </button>
              <button v-if="scanning" class="fic-btn ghost" @click="stopScan">
                <i class="fa-solid fa-stop"></i> 停止
              </button>
              <span class="fic-hint">{{ statusMessage }}</span>
            </div>
            <div v-if="scanning" class="fic-progress">
              <i class="fa-solid fa-spinner fa-spin"></i> 已识别 {{ processed }} 张 · 找到 {{ found.length }} 张相关图片 · 去重 {{ deduped }} 张
            </div>
          </div>

          <!-- 第三步：逐张确认 -->
          <div class="fic-step">
            <div class="fic-step-title">
              <b>③</b> 确认识别结果
              <span v-if="found.length" class="fic-count">共 {{ found.length }} 张</span>
            </div>
            <div v-if="found.length" class="fic-actions">
              <button class="fic-btn small" :disabled="scanning" @click="saveAll">
                <i class="fa-solid fa-check-double"></i> 一键保存全部未标错
              </button>
              <span class="fic-hint">✓ 确认是萤宝（写入路径 + 正样本） · ✗ 标错（移出路径 + 负样本）</span>
            </div>
            <div class="fic-grid">
              <div v-for="(it, idx) in found" :key="it.path" class="fic-card" :class="it.verdict || ''">
                <div class="fic-thumb">
                  <img v-if="thumbs[it.path]" :src="thumbs[it.path]" :alt="it.name" />
                  <i v-else class="fa-solid fa-image"></i>
                </div>
                <div class="fic-card-info">
                  <div class="fic-card-name" :title="it.path">{{ it.name }}</div>
                  <div class="fic-card-reason">{{ it.reason }}</div>
                </div>
                <div class="fic-card-btns">
                  <button class="fic-verdict yes" :class="{ active: it.verdict === 'yes' }" @click="confirm(it, true)" title="确认是萤宝"><i class="fa-solid fa-check"></i></button>
                  <button class="fic-verdict no" :class="{ active: it.verdict === 'no' }" @click="confirm(it, false)" title="标错"><i class="fa-solid fa-xmark"></i></button>
                </div>
              </div>
              <div v-if="!found.length && !scanning" class="fic-empty">
                <i class="fa-regular fa-folder-open"></i>
                <span>{{ statusMessage || '选好文件夹后点「开始查找」' }}</span>
              </div>
            </div>
          </div>

          <!-- 已确认路径清单 -->
          <div class="fic-step">
            <div class="fic-step-title">
              <b>④</b> 已确认图片路径
              <span class="fic-count">{{ confirmed.length }} 条</span>
            </div>
            <div class="fic-file" v-if="confirmedFile">{{ confirmedFile }}</div>
            <button class="fic-toggle" @click="showPaths = !showPaths">
              {{ showPaths ? '收起清单' : '展开清单' }}
            </button>
            <div v-if="showPaths" class="fic-paths">
              <div v-for="(p, i) in confirmed" :key="i" class="fic-path">{{ p }}</div>
              <div v-if="!confirmed.length" class="fic-hint">暂无已确认路径</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
  <JavaSetupModal v-model:show="javaModal" :reason="javaReason" @resolved="onJavaResolved" />
</template>

<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'
import JavaSetupModal from '@/components/JavaSetupModal.vue'

const props = defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['close'])
const api = typeof window !== 'undefined' ? window.electronAPI : null
const hasApi = !!(api && typeof api.scanStart === 'function')

const roots = ref([])
const scanning = ref(false)
const statusMessage = ref('')
const processed = ref(0)
const deduped = ref(0)
const found = ref([])
const thumbs = ref({})
const confirmed = ref([])
const confirmedFile = ref('')
const showPaths = ref(false)
const hw = ref({ cores: 0, totalMb: 0, freeMb: 0, recommended: 4, workers: 4, min: 1, max: 32 })
const workers = ref(4)
const workersNote = ref('')
const javaModal = ref(false)
const javaReason = ref('')
let pendingFullDisk = false
let offProgress = null

const loadSettings = async () => {
  if (!hasApi || !api.scanSettings) return
  try {
    const r = await api.scanSettings()
    if (r?.success) {
      hw.value = r
      workers.value = r.workers
    }
  } catch (e) {}
}
const useRecommended = () => { workers.value = hw.value.recommended }
const saveWorkers = async () => {
  if (!hasApi || !api.scanSetWorkers) return
  const r = await api.scanSetWorkers(workers.value)
  if (r?.success) {
    workers.value = r.workers
    hw.value = { ...hw.value, ...r }
    workersNote.value = `已保存：${r.workers} 路并行（下次查找生效）`
  } else {
    workersNote.value = r?.error || '保存失败'
  }
}
watch(() => props.open, (v) => { if (v) { loadSettings(); refreshConfirmed() } })

const close = () => {
  if (scanning.value) return
  emit('close')
}

const refreshConfirmed = async () => {
  if (!hasApi) return
  try {
    const res = await api.recognizedPaths()
    confirmed.value = res?.paths || []
    confirmedFile.value = res?.file || ''
  } catch (e) {}
}

const loadThumb = async (it) => {
  if (!hasApi || thumbs.value[it.path] || !api.imageThumb) return
  try {
    const r = await api.imageThumb(it.path)
    if (r?.success && r.data) thumbs.value = { ...thumbs.value, [it.path]: r.data }
  } catch (e) {}
}

const applyState = (s) => {
  if (!s) return
  scanning.value = !!s.running
  processed.value = Number(s.processed) || 0
  deduped.value = Number(s.deduped) || 0
  statusMessage.value = s.message || ''
  found.value = Array.isArray(s.found) ? s.found : []
  for (const it of found.value) loadThumb(it)
}

const pickFolders = async () => {
  if (!hasApi) return
  const r = await api.chooseFolders()
  if (r?.success && !r.canceled && r.paths?.length) {
    roots.value = [...new Set([...roots.value, ...r.paths])]
  } else if (r?.error) {
    statusMessage.value = r.error
  }
}

const startScan = async (fullDisk = false) => {
  if (!hasApi) return
  if (!fullDisk && !roots.value.length) return
  thumbs.value = {}
  found.value = []
  deduped.value = 0
  statusMessage.value = fullDisk ? 'Java 正在全盘扫描…' : '正在准备查找…'
  if (offProgress) offProgress()
  if (api.onScanProgress) offProgress = api.onScanProgress(applyState)
  const r = await api.scanStart(fullDisk ? [] : roots.value.slice())
  if (!r?.success) {
    if (r?.needJava) {
      // 扫描由 Java 执行：缺运行环境时弹出安装 / 选择 Java 的窗口，装好后自动重试
      pendingFullDisk = fullDisk
      javaReason.value = r.error || '图片识别需要 Java 17+ 运行环境'
      javaModal.value = true
      statusMessage.value = r.error || '未检测到 Java 17+ 运行环境'
      if (offProgress) { offProgress(); offProgress = null }
      return
    }
    statusMessage.value = r?.error || '启动查找失败'
    return
  }
  applyState(r)
}
const onJavaResolved = () => {
  javaModal.value = false
  startScan(pendingFullDisk)
}
const stopScan = async () => {
  if (!hasApi) return
  await api.scanStop()
}

const confirm = async (it, positive) => {
  if (!hasApi) return
  const r = await api.confirmImage(it.path, positive)
  if (r?.success) {
    it.verdict = positive ? 'yes' : 'no'
    await refreshConfirmed()
  }
}
const saveAll = async () => {
  if (!hasApi) return
  const r = await api.confirmAll()
  if (r?.success) {
    statusMessage.value = `已保存 ${r.added} 条新路径，当前共 ${r.confirmedCount} 条`
    await refreshConfirmed()
  }
}

defineExpose({ refresh: () => { loadSettings(); refreshConfirmed() } })
onBeforeUnmount(() => { if (offProgress) offProgress() })
</script>

<style scoped>
.fic-mask {
  position: fixed; inset: 0; z-index: 12000;
  background: rgba(44, 32, 18, 0.6);
  backdrop-filter: blur(5px);
  display: flex; align-items: center; justify-content: center;
}
.fic-panel {
  width: min(92vw, 860px);
  max-height: 88vh;
  display: flex; flex-direction: column;
  background: linear-gradient(180deg, #fffaf0 0%, #fbf4e4 55%, #f3e6ce 100%);
  border: 1px solid rgba(200, 152, 46, 0.42);
  border-radius: 16px;
  box-shadow: 0 18px 50px rgba(44, 32, 18, 0.35);
  color: #3a3126;
  overflow: hidden;
}
.fic-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 20px;
  font-size: 16px; font-weight: 700; color: #8a6a2e;
  border-bottom: 1px solid rgba(200, 152, 46, 0.3);
}
.fic-close {
  width: 28px; height: 28px; border: none; border-radius: 50%;
  background: rgba(200, 152, 46, 0.14); color: #8a6a2e; cursor: pointer;
}
.fic-body { flex: 1; overflow-y: auto; padding: 16px 20px 20px; }
.fic-intro { font-size: 12px; line-height: 1.7; color: #6b5a40; margin: 0 0 14px; }
.fic-step { margin-bottom: 16px; }
.fic-step-title {
  display: flex; align-items: center; gap: 8px;
  font-size: 13px; font-weight: 700; color: #6b5433; margin-bottom: 8px;
}
.fic-step-title b {
  display: inline-flex; align-items: center; justify-content: center;
  width: 20px; height: 20px; border-radius: 50%;
  background: linear-gradient(145deg, #f0bd62, #c98f3a); color: #38280e; font-size: 11px;
}
.fic-count { font-size: 11px; font-weight: 600; color: #8a6a2e; background: rgba(200,152,46,.14); padding: 2px 8px; border-radius: 999px; }
.fic-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.fic-btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 7px 14px; border: 1px solid rgba(176, 138, 74, 0.45); border-radius: 9px;
  background: #fffdf8; color: #6b5a40; font-size: 12px; font-weight: 600; cursor: pointer;
}
.fic-btn:hover:not(:disabled) { background: #f3ead8; }
.fic-btn.primary { background: linear-gradient(145deg, #f0bd62, #c98f3a); color: #38280e; border-color: transparent; }
.fic-btn.ghost { background: transparent; }
.fic-btn.small { padding: 5px 10px; font-size: 11px; }
.fic-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.fic-hint { font-size: 11px; color: #8a7a64; }
.fic-parallel {
  padding: 10px 12px;
  border: 1px solid rgba(200, 152, 46, 0.3);
  border-radius: 10px;
  background: rgba(255, 253, 248, 0.7);
}
.fic-hw { font-size: 11px; color: #6b5a40; }
.fic-hw b { color: #a5763c; }
.fic-parallel-row { margin-top: 8px; }
.fic-label { font-size: 12px; font-weight: 600; color: #6b5433; }
.fic-slider { width: 160px; accent-color: #c8982e; }
.fic-num {
  width: 56px; padding: 4px 6px; font-size: 12px;
  border: 1px solid rgba(176, 138, 74, 0.45); border-radius: 6px;
  background: #fffdf8; color: #3a3126;
}
.fic-roots { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; max-height: 100px; overflow-y: auto; }
.fic-root { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #6b5a40; background: rgba(255,255,255,.6); padding: 4px 8px; border-radius: 6px; }
.fic-root span { flex: 1; word-break: break-all; }
.fic-root-del { border: none; background: transparent; color: #a08a6a; cursor: pointer; }
.fic-progress { margin-top: 8px; font-size: 12px; color: #b08a4a; display: flex; align-items: center; gap: 6px; }
.fic-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
.fic-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; max-height: 320px; overflow-y: auto; }
.fic-card {
  display: flex; flex-direction: column; gap: 6px; padding: 8px;
  border: 1px solid rgba(200, 152, 46, 0.3); border-radius: 10px; background: #fffdf8;
}
.fic-card.yes { border-color: #2D7A5F; background: #f3fbf6; }
.fic-card.no { border-color: #c0563a; background: #fdf4f0; opacity: 0.7; }
.fic-thumb { height: 96px; border-radius: 6px; background: #f3ead8; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.fic-thumb img { width: 100%; height: 100%; object-fit: cover; }
.fic-thumb i { font-size: 26px; color: #c9b48f; }
.fic-card-info { min-width: 0; }
.fic-card-name { font-size: 11px; font-weight: 600; color: #3a3126; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fic-card-reason { font-size: 10px; color: #8a7a64; margin-top: 2px; line-height: 1.4; }
.fic-card-btns { display: flex; gap: 6px; }
.fic-verdict { flex: 1; padding: 5px 0; border: 1px solid rgba(176,138,74,.35); border-radius: 6px; background: #fff; cursor: pointer; font-size: 12px; }
.fic-verdict.yes { color: #2D7A5F; }
.fic-verdict.no { color: #b23a2a; }
.fic-verdict.yes.active { background: #2D7A5F; color: #fff; border-color: #2D7A5F; }
.fic-verdict.no.active { background: #b23a2a; color: #fff; border-color: #b23a2a; }
.fic-empty { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 30px; color: #a08a6a; font-size: 12px; }
.fic-empty i { font-size: 30px; }
.fic-file { font-size: 11px; color: #8a6a2e; word-break: break-all; margin-bottom: 6px; }
.fic-toggle { border: none; background: transparent; color: #b08a4a; font-size: 12px; cursor: pointer; padding: 0; }
.fic-paths { margin-top: 8px; max-height: 140px; overflow-y: auto; background: rgba(255,255,255,.6); border-radius: 8px; padding: 8px; }
.fic-path { font-size: 11px; color: #6b5a40; word-break: break-all; line-height: 1.6; }
</style>
