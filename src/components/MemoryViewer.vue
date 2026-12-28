<template>
  <Teleport to="body">
    <div v-if="modelValue" class="memory-mask" @click.self="close">
      <div class="memory-panel">
        <header class="memory-header">
          <div class="memory-title">
            <i class="fa-solid fa-book-open"></i>
            <span>萤宝日记</span>
          </div>
          <div class="memory-header-right">
            <span class="memory-total">{{ diaryList.length }} 篇日记 · {{ totalActive }} 条记忆</span>
            <button class="memory-close" title="关闭" @click="close">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </header>

        <div class="memory-body">
          <!-- 与开拓者的关系（读取实时好感度） -->
          <section class="relation-card">
            <div class="relation-top">
              <div class="relation-stage">
                <i class="fa-solid fa-heart" :style="{ color: relInfo.color }"></i>
                <span class="relation-title">{{ relInfo.title }}</span>
              </div>
              <span class="relation-aff">好感度 {{ affection }}</span>
            </div>
            <div class="relation-bar">
              <div
                class="relation-bar-fill"
                :style="{ width: (relProgress.ratio * 100) + '%', background: relInfo.color }"
              ></div>
            </div>
            <div class="relation-sub">
              <span>称呼：{{ relInfo.call }}</span>
              <span>称号：{{ relUnlock.title }}</span>
              <span v-if="discountLabel">{{ discountLabel }}</span>
              <span v-if="relProgress.next">距「{{ relProgress.next.title }}」还差 {{ relProgress.remain }}</span>
              <span v-else>已达最高阶段</span>
            </div>
            <div v-if="milestones.length > 1" class="relation-journey">
              <i class="fa-solid fa-route"></i>
              <span v-for="(m, i) in milestones" :key="m.key" class="journey-item">
                {{ m.title }}<em v-if="i < milestones.length - 1" class="journey-arrow">→</em>
              </span>
            </div>
          </section>

          <!-- 日记工具条 -->
          <section class="diary-toolbar">
            <div class="diary-today">
              <i class="fa-solid fa-pen-nib"></i>
              <span>今天 · {{ todayLabel }}</span>
            </div>
            <div class="diary-toolbar-actions">
              <button type="button" class="d-btn ghost" @click="startNewEntry">
                <i class="fa-solid fa-plus"></i>
                <span>写日记</span>
              </button>
              <button
                type="button"
                class="d-btn primary"
                :disabled="generating"
                :title="todayLogCount ? (todayHasEntry ? '按今天的聊天记录重新生成' : '按今天的聊天记录生成一篇日记') : '今天还没有聊天记录，先去和流萤聊聊天，或直接手写一篇'"
                @click="generateToday"
              >
                <i class="fa-solid fa-wand-magic-sparkles"></i>
                <span>{{ generating ? '流萤正在写…' : (todayHasEntry ? '重新生成今天的日记' : '生成今天的日记') }}</span>
              </button>
            </div>
          </section>
          <div v-if="diaryStatus" class="diary-status" :class="{ error: diaryStatusError }">{{ diaryStatus }}</div>

          <!-- 手写 / 补写日记 -->
          <section v-if="creating" class="diary-editor-card">
            <div class="diary-editor-head">
              <span>写日记</span>
              <label class="diary-date-label">
                <i class="fa-solid fa-calendar-day"></i>
                <input v-model="newDate" type="date" class="diary-date-input" :max="todayStr" />
              </label>
            </div>
            <textarea
              v-model="newContent"
              class="diary-textarea"
              rows="5"
              placeholder="今天想记下点什么…"
            ></textarea>
            <div class="diary-editor-actions">
              <button type="button" class="d-btn small ghost" @click="cancelNew">取消</button>
              <button type="button" class="d-btn small primary" :disabled="!newContent.trim() || !newDate" @click="saveNew">保存日记</button>
            </div>
          </section>

          <!-- 日记本 -->
          <section class="diary-section">
            <h4 class="memory-group-title">
              <i class="fa-solid fa-feather"></i>
              <span>日记本</span>
              <em class="memory-count">{{ diaryList.length }}</em>
            </h4>

            <div v-if="!diaryList.length" class="memory-empty">
              <i class="fa-solid fa-feather-pointed"></i>
              <p>还没有日记呢</p>
              <p class="memory-empty-sub">和流萤聊聊天后点「生成今天的日记」，或者自己写一篇</p>
            </div>

            <div v-else class="diary-list">
              <article v-for="e in diaryList" :key="e.date" class="diary-entry">
                <div class="diary-date-badge">
                  <b>{{ e.ymd.day }}</b>
                  <span>{{ e.ymd.month }} {{ e.ymd.weekday }}</span>
                  <small>{{ e.ymd.year }}</small>
                </div>
                <div class="diary-entry-main">
                  <template v-if="editingDate === e.date">
                    <textarea v-model="editText" class="diary-textarea" rows="5" @keydown.esc="cancelEdit"></textarea>
                    <div class="diary-entry-actions">
                      <button type="button" class="d-btn small primary" :disabled="!editText.trim()" @click="saveEdit(e)">保存</button>
                      <button type="button" class="d-btn small ghost" @click="cancelEdit">取消</button>
                    </div>
                  </template>
                  <template v-else>
                    <div class="diary-entry-meta">
                      <span class="diary-source" :class="e.source">{{ e.source === 'ai' ? '流萤写的' : '手写' }}</span>
                      <span v-if="logCountOf(e.date)" class="diary-log-hint">当天 {{ logCountOf(e.date) }} 条聊天记录</span>
                    </div>
                    <p class="diary-entry-text">{{ e.content }}</p>
                    <div class="diary-entry-actions">
                      <button type="button" class="d-act" title="编辑" @click="startEdit(e)">
                        <i class="fa-solid fa-pen"></i>
                      </button>
                      <button
                        v-if="confirmDelDate !== e.date"
                        type="button"
                        class="d-act danger"
                        title="删除"
                        @click="askDel(e)"
                      >
                        <i class="fa-solid fa-trash"></i>
                      </button>
                      <button v-else type="button" class="d-act danger confirm" @click="doDel(e)">确认删除</button>
                    </div>
                  </template>
                </div>
              </article>
            </div>
          </section>

          <!-- 记事本（原「流萤的记事本」的记忆内容合并在这里） -->
          <section class="notebook-section">
            <h4 class="memory-group-title">
              <i class="fa-solid fa-book"></i>
              <span>记事本 · 流萤记住的事</span>
              <em class="memory-count">{{ totalActive }}</em>
            </h4>

            <!-- 搜索 -->
            <div class="memory-search">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input v-model="search" type="text" placeholder="搜索流萤记住的事…" />
              <button v-if="search" class="memory-search-clear" title="清空" @click="search = ''">
                <i class="fa-solid fa-circle-xmark"></i>
              </button>
            </div>

            <div v-if="!hasNotebookContent && !search.trim()" class="memory-empty memory-empty-small">
              <i class="fa-solid fa-feather"></i>
              <p>还没有留下任何记忆呢</p>
              <p class="memory-empty-sub">多和流萤聊聊天，她会把你们的故事一一记住</p>
            </div>

            <template v-else>
              <section v-for="group in groups" :key="group.tag" class="memory-group">
                <h5 class="memory-sub-title">
                  <i :class="group.icon"></i>
                  <span>{{ group.label }}</span>
                  <em class="memory-count">{{ group.items.length }}</em>
                </h5>
                <div class="memory-cards">
                  <div
                    v-for="f in group.items"
                    :key="f.id"
                    class="memory-card"
                    :class="{ 'is-editing': editingId === f.id }"
                  >
                    <template v-if="editingId === f.id">
                      <textarea
                        v-model="editText"
                        class="memory-edit-input"
                        rows="2"
                        @keydown.esc="cancelEditFact"
                      ></textarea>
                      <div class="memory-card-actions">
                        <button class="m-act m-act-save" :disabled="!editText.trim()" @click="saveEditFact(f)">保存</button>
                        <button class="m-act" @click="cancelEditFact">取消</button>
                      </div>
                    </template>
                    <template v-else>
                      <div class="memory-card-main">
                        <span class="memory-card-text">{{ f.text }}</span>
                        <span class="memory-card-date">{{ formatDate(f.at) }}</span>
                      </div>
                      <div class="memory-card-actions">
                        <button class="m-act" title="编辑" @click="startEditFact(f)">
                          <i class="fa-solid fa-pen"></i>
                        </button>
                        <button class="m-act" title="归档" @click="archive(f)">
                          <i class="fa-solid fa-box-archive"></i>
                        </button>
                        <button
                          v-if="confirmId !== f.id"
                          class="m-act m-act-del"
                          title="删除"
                          @click="askDelete(f)"
                        >
                          <i class="fa-solid fa-trash"></i>
                        </button>
                        <button v-else class="m-act m-act-del is-confirm" @click="doDelete(f)">确认删除</button>
                      </div>
                    </template>
                  </div>
                </div>
              </section>

              <p v-if="noResult" class="memory-nohit">没有找到包含「{{ search }}」的记忆</p>

              <template v-if="!search.trim()">
                <section v-if="memory.chronicle" class="memory-group">
                  <h5 class="memory-sub-title">
                    <i class="fa-solid fa-scroll"></i>
                    <span>往事纪要</span>
                  </h5>
                  <p class="memory-text-block">{{ memory.chronicle }}</p>
                </section>

                <section v-if="memory.summary" class="memory-group">
                  <h5 class="memory-sub-title">
                    <i class="fa-solid fa-feather-pointed"></i>
                    <span>最近的相处</span>
                  </h5>
                  <p class="memory-text-block">{{ memory.summary }}</p>
                </section>

                <section v-if="archivedFacts.length" class="memory-group">
                  <h5 class="memory-sub-title memory-archived-title" @click="showArchived = !showArchived">
                    <i class="fa-solid fa-box-archive"></i>
                    <span>已归档</span>
                    <em class="memory-count">{{ archivedFacts.length }}</em>
                    <i class="fa-solid memory-archived-caret" :class="showArchived ? 'fa-chevron-up' : 'fa-chevron-down'"></i>
                  </h5>
                  <div v-show="showArchived" class="memory-cards">
                    <div v-for="f in archivedFacts" :key="f.id" class="memory-card is-archived">
                      <div class="memory-card-main">
                        <span class="memory-card-text">{{ f.text }}</span>
                        <span class="memory-card-date">{{ formatDate(f.at) }}</span>
                      </div>
                      <div class="memory-card-actions">
                        <button class="m-act" title="恢复" @click="unarchive(f)">
                          <i class="fa-solid fa-rotate-left"></i>
                        </button>
                        <button
                          v-if="confirmId !== f.id"
                          class="m-act m-act-del"
                          title="删除"
                          @click="askDelete(f)"
                        >
                          <i class="fa-solid fa-trash"></i>
                        </button>
                        <button v-else class="m-act m-act-del is-confirm" @click="doDelete(f)">确认删除</button>
                      </div>
                    </div>
                  </div>
                </section>
              </template>
            </template>
          </section>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import {
  loadMemory,
  saveMemory,
  updateFactText,
  removeFact,
  toggleFactArchived,
} from '@/services/chatHistory'
import {
  todayKey,
  formatDiaryDate,
  loadDiaryEntries,
  upsertDiaryEntry,
  removeDiaryEntry,
  getDayLog,
} from '@/services/diary'
import { generateDiary } from '@/services/ai'
import { getCurrentAffection } from '@/config/inventory'
import { getAffectionStageInfo, getAffectionProgress } from '@/config/affectionStages'
import { getAffectionUnlocks } from '@/config/affectionUnlocks'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

const memory = ref(loadMemory())
const affection = ref(100)
const search = ref('')
const editingId = ref(null)
const editText = ref('')
const confirmId = ref(null)
const showArchived = ref(false)

// ===== 萤宝日记状态 =====
const entries = ref([])
const generating = ref(false)
const diaryStatus = ref('')
const diaryStatusError = ref(false)
const creating = ref(false)
const newDate = ref(todayKey())
const newContent = ref('')
const editingDate = ref(null)
const confirmDelDate = ref(null)
const logCounts = ref({})

const todayStr = computed(() => todayKey())
const todayLabel = computed(() => {
  const y = formatDiaryDate(todayStr.value)
  return `${y.year}年${y.month}${Number(y.day)}日 ${y.weekday}`
})
const diaryList = computed(() => entries.value.map((e) => ({ ...e, ymd: formatDiaryDate(e.date) })))
const todayHasEntry = computed(() => entries.value.some((e) => e.date === todayStr.value))
const todayLogCount = computed(() => logCounts.value[todayStr.value] || 0)

function logCountOf(date) {
  return logCounts.value[date] || 0
}

function refreshLogCounts() {
  const map = {}
  const keys = new Set([todayStr.value, ...entries.value.map((e) => e.date)])
  keys.forEach((k) => { map[k] = getDayLog(k).length })
  logCounts.value = map
}

function setDiaryStatus(text, isError = false) {
  diaryStatus.value = text
  diaryStatusError.value = isError
}

// 每次打开刷新：记忆、日记、实时好感度、以及重置临时编辑态
function refresh() {
  memory.value = loadMemory()
  entries.value = loadDiaryEntries()
  try {
    affection.value = getCurrentAffection()
  } catch (e) {
    const raw = Number(localStorage.getItem('player_affection'))
    affection.value = Number.isFinite(raw) ? raw : 100
  }
  refreshLogCounts()
  editingId.value = null
  editText.value = ''
  confirmId.value = null
  editingDate.value = null
  confirmDelDate.value = null
  creating.value = false
  newDate.value = todayKey()
  newContent.value = ''
  generating.value = false
  diaryStatus.value = ''
  diaryStatusError.value = false
}

watch(
  () => props.modelValue,
  (v) => {
    if (v) refresh()
  }
)

function close() {
  emit('update:modelValue', false)
}

// ===== 日记操作 =====
async function generateToday() {
  if (generating.value) return
  const date = todayKey()
  const log = getDayLog(date)
  if (!log.length) {
    setDiaryStatus('今天还没有聊天记录，先去和流萤聊聊天，或者直接手写一篇', true)
    return
  }
  generating.value = true
  editingDate.value = null
  setDiaryStatus('流萤正在回忆今天，写下日记…')
  try {
    const text = await generateDiary(date, log)
    if (!text) throw new Error('日记内容为空')
    upsertDiaryEntry(date, text, 'ai')
    entries.value = loadDiaryEntries()
    refreshLogCounts()
    setDiaryStatus('今天的日记写好了')
  } catch (e) {
    if (e?.code === 'NO_CONFIG') {
      setDiaryStatus('还没有配置 AI 服务：请先到「设置 → AI 服务」填写，或者直接手写一篇日记', true)
    } else if (e?.code === 'LOCAL_NOT_READY') {
      setDiaryStatus(e.message, true)
    } else {
      setDiaryStatus('生成失败：' + ((e && e.message) || e), true)
    }
  } finally {
    generating.value = false
  }
}

function startNewEntry() {
  creating.value = true
  newDate.value = todayKey()
  newContent.value = ''
  diaryStatus.value = ''
  editingDate.value = null
}

function cancelNew() {
  creating.value = false
  newContent.value = ''
}

function saveNew() {
  const date = String(newDate.value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    setDiaryStatus('请选择正确的日期', true)
    return
  }
  const text = newContent.value.trim()
  if (!text) return
  const existing = entries.value.find((e) => e.date === date)
  if (existing && existing.content !== text) {
    if (!window.confirm(`${date} 已经有一篇日记了，要覆盖它吗？`)) return
  }
  upsertDiaryEntry(date, text, existing?.source === 'ai' ? 'ai' : 'manual')
  entries.value = loadDiaryEntries()
  refreshLogCounts()
  creating.value = false
  newContent.value = ''
  setDiaryStatus(existing ? `已更新 ${date} 的日记` : `已写下 ${date} 的日记`)
}

function startEdit(e) {
  editingDate.value = e.date
  editText.value = e.content
  confirmDelDate.value = null
}

function cancelEdit() {
  editingDate.value = null
  editText.value = ''
}

function saveEdit(e) {
  if (!editText.value.trim()) return
  upsertDiaryEntry(e.date, editText.value, e.source)
  entries.value = loadDiaryEntries()
  refreshLogCounts()
  cancelEdit()
}

function askDel(e) {
  confirmDelDate.value = e.date
  editingDate.value = null
}

function doDel(e) {
  removeDiaryEntry(e.date)
  entries.value = loadDiaryEntries()
  refreshLogCounts()
  confirmDelDate.value = null
}

// ===== 关系信息（实时派生，不落库） =====
const relInfo = computed(() => getAffectionStageInfo(affection.value))
const relProgress = computed(() => getAffectionProgress(affection.value))
// 当前阶段的「解锁信息」（称号 / 商店折扣 / 话题数）—— 让玩家看得见涨好感能换来什么
const relUnlock = computed(() => getAffectionUnlocks(affection.value).unlock)
const discountLabel = computed(() => {
  const d = relUnlock.value?.discount ?? 1
  if (d >= 1) return ''
  // 0.95 → 9.5 折 / 0.9 → 9 折 / 0.85 → 8.5 折
  return `商店 ${Math.round(d * 1000) / 100} 折`
})
const milestones = computed(() => memory.value.milestones || [])

// ===== 记忆卡分组（含 other；归档单独区） =====
const FACT_DEFS = [
  { tag: 'profile', label: '关于开拓者', icon: 'fa-solid fa-id-card' },
  { tag: 'preference', label: '喜好', icon: 'fa-solid fa-heart' },
  { tag: 'promise', label: '约定', icon: 'fa-solid fa-handshake' },
  { tag: 'event', label: '一起经历的事', icon: 'fa-solid fa-star' },
  { tag: 'other', label: '其他', icon: 'fa-solid fa-bookmark' },
]

const activeFacts = computed(() => memory.value.facts.filter((f) => !f.archived))
const archivedFacts = computed(() => memory.value.facts.filter((f) => f.archived))
const totalActive = computed(() => activeFacts.value.length)

const groups = computed(() => {
  const kw = search.value.trim().toLowerCase()
  const hit = (f) => !kw || f.text.toLowerCase().includes(kw)
  return FACT_DEFS.map((d) => ({
    ...d,
    items: activeFacts.value
      .filter((f) => f.tag === d.tag && hit(f))
      .sort((a, b) => (d.tag === 'event' ? b.at - a.at : a.at - b.at)),
  })).filter((g) => g.items.length)
})

const hasNotebookContent = computed(
  () => !!totalActive.value || !!memory.value.chronicle || !!memory.value.summary || !!archivedFacts.value.length
)
const noResult = computed(
  () => !!search.value.trim() && !groups.value.length && totalActive.value > 0
)

// ===== 编辑记忆卡（纯函数改数组 → 整体写回，触发响应式） =====
function commitFacts(facts) {
  memory.value = { ...memory.value, facts }
  saveMemory(memory.value)
}

function startEditFact(f) {
  editingId.value = f.id
  editText.value = f.text
  confirmId.value = null
}
function cancelEditFact() {
  editingId.value = null
  editText.value = ''
}
function saveEditFact(f) {
  if (!editText.value.trim()) return
  commitFacts(updateFactText(memory.value.facts, f.id, editText.value))
  cancelEditFact()
}
function archive(f) {
  commitFacts(toggleFactArchived(memory.value.facts, f.id))
  confirmId.value = null
}
function unarchive(f) {
  commitFacts(toggleFactArchived(memory.value.facts, f.id))
  confirmId.value = null
}
function askDelete(f) {
  confirmId.value = f.id
  editingId.value = null
}
function doDelete(f) {
  commitFacts(removeFact(memory.value.facts, f.id))
  confirmId.value = null
}

function formatDate(ts) {
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`
}
</script>

<style scoped>
/* ===== 与主界面统一的棕金纸感配色 ===== */
.memory-mask {
  position: fixed;
  inset: 0;
  background: rgba(58, 49, 38, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3000;
  padding: 24px;
}

.memory-panel {
  width: 640px;
  max-width: 100%;
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  background: #fbf7ee;
  color: #3a3126;
  border: 1px solid rgba(176, 138, 74, 0.4);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 16px 48px rgba(58, 49, 38, 0.3);
}

/*  头部  */
.memory-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  flex-shrink: 0;
}
.memory-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
}
.memory-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.memory-total {
  font-size: 12px;
  opacity: 0.92;
  background: rgba(255, 255, 255, 0.18);
  border-radius: 999px;
  padding: 2px 10px;
}
.memory-close {
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}
.memory-close:hover {
  background: rgba(255, 255, 255, 0.2);
  transform: translateY(-1px);
}

/*  主体滚动区  */
.memory-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/*  关系卡  */
.relation-card {
  padding: 13px 15px;
  border-radius: 13px;
  background: linear-gradient(135deg, rgba(199, 154, 85, 0.14), rgba(199, 154, 85, 0.04));
  border: 1px solid rgba(176, 138, 74, 0.32);
  flex-shrink: 0;
}
.relation-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.relation-stage {
  display: flex;
  align-items: center;
  gap: 7px;
}
.relation-title {
  font-size: 16px;
  font-weight: 800;
  color: #7a5320;
  letter-spacing: 1px;
}
.relation-aff {
  font-size: 12px;
  font-weight: 700;
  color: #8a5f22;
  background: rgba(176, 138, 74, 0.16);
  border-radius: 999px;
  padding: 2px 10px;
  font-variant-numeric: tabular-nums;
}
.relation-bar {
  height: 7px;
  margin: 11px 0 7px;
  border-radius: 999px;
  background: rgba(176, 138, 74, 0.2);
  overflow: hidden;
}
.relation-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.5s ease;
}
.relation-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 10px;
  font-size: 12px;
  color: #6b5a40;
}
.relation-journey {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px dashed rgba(176, 138, 74, 0.35);
  font-size: 12px;
  color: #8a5f22;
}
.relation-journey > i {
  margin-right: 4px;
  opacity: 0.8;
}
.journey-item {
  font-weight: 600;
}
.journey-arrow {
  font-style: normal;
  margin: 0 3px;
  opacity: 0.55;
}

/*  日记工具条  */
.diary-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.diary-today {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #6b5a40;
}
.diary-today i { color: #b08a4a; }
.diary-toolbar-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.d-btn {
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
  transition: background 0.2s ease, opacity 0.2s ease;
}
.d-btn:hover:not(:disabled) { background: linear-gradient(145deg, #b08a4a, #8a6a2e); }
.d-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.d-btn.ghost {
  background: #fffdf8;
  color: #6b5a40;
  border-color: rgba(176, 138, 74, 0.45);
}
.d-btn.ghost:hover:not(:disabled) { background: #f3ead8; }
.d-btn.small { padding: 6px 12px; font-size: 12px; }

.diary-status {
  font-size: 12px;
  line-height: 1.5;
  color: #6b5a40;
  word-break: break-word;
}
.diary-status.error { color: #b5462f; }

/*  手写日记卡片  */
.diary-editor-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 12px;
  background: #fffdf8;
  border: 1px solid rgba(176, 138, 74, 0.35);
}
.diary-editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: #6b5a40;
}
.diary-date-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 400;
  color: #8a7757;
}
.diary-date-input {
  padding: 4px 8px;
  border: 1px solid rgba(176, 138, 74, 0.4);
  border-radius: 7px;
  background: #fbf7ee;
  color: #3a3126;
  font-size: 12px;
  font-family: inherit;
  outline: none;
}
.diary-editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.diary-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 9px 11px;
  border: 1px solid rgba(176, 138, 74, 0.45);
  border-radius: 9px;
  background: #fbf7ee;
  color: #3a3126;
  font-size: 14px;
  line-height: 1.65;
  font-family: inherit;
  resize: vertical;
  outline: none;
}
.diary-textarea:focus {
  border-color: #b08a4a;
  box-shadow: 0 0 0 3px rgba(176, 138, 74, 0.14);
}

/*  分组标题  */
.memory-group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: #8a5f22;
}
.memory-group-title > i {
  color: #b08a4a;
  width: 18px;
  text-align: center;
}
.memory-sub-title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 700;
  color: #7a5320;
}
.memory-sub-title > i {
  color: #b08a4a;
  width: 16px;
  text-align: center;
}
.memory-count {
  font-style: normal;
  font-size: 12px;
  font-weight: 600;
  color: #8a5f22;
  background: rgba(176, 138, 74, 0.16);
  border-radius: 999px;
  padding: 1px 8px;
}

/*  日记时间线  */
.diary-section {
  display: flex;
  flex-direction: column;
}
.diary-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.diary-entry {
  display: flex;
  gap: 12px;
  padding: 12px;
  border-radius: 12px;
  background: #fffdf8;
  border: 1px solid rgba(176, 138, 74, 0.28);
}
.diary-date-badge {
  flex-shrink: 0;
  width: 58px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 8px 4px;
  border-radius: 10px;
  background: rgba(199, 154, 85, 0.14);
  border: 1px solid rgba(176, 138, 74, 0.28);
  color: #7a5320;
  line-height: 1.2;
}
.diary-date-badge b { font-size: 20px; font-weight: 800; }
.diary-date-badge span { font-size: 11px; font-weight: 600; }
.diary-date-badge small { font-size: 10px; color: #8a7757; }
.diary-entry-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.diary-entry-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.diary-source {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(176, 138, 74, 0.16);
  color: #8a5f22;
}
.diary-source.ai {
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
}
.diary-log-hint { font-size: 11px; color: #8a7757; }
.diary-entry-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.75;
  color: #3a3126;
  white-space: pre-wrap;
  word-break: break-word;
}
.diary-entry-actions {
  display: flex;
  gap: 5px;
  justify-content: flex-end;
}
.d-act {
  height: 26px;
  min-width: 26px;
  padding: 0 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(176, 138, 74, 0.35);
  border-radius: 7px;
  background: #fffdf8;
  color: #8a5f22;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.18s ease;
}
.d-act:hover { background: #f3ead8; }
.d-act.danger {
  border-color: rgba(181, 70, 47, 0.3);
  color: #b5462f;
}
.d-act.danger:hover { background: rgba(181, 70, 47, 0.08); }
.d-act.danger.confirm {
  background: #b5462f;
  border-color: #b5462f;
  color: #fff;
  font-weight: 600;
  padding: 0 10px;
}

/*  空态  */
.memory-empty {
  padding: 28px 16px;
  text-align: center;
  color: #6b5a40;
  border-radius: 12px;
  background: rgba(255, 253, 248, 0.7);
  border: 1px dashed rgba(176, 138, 74, 0.35);
}
.memory-empty-small { padding: 20px 16px; }
.memory-empty i {
  font-size: 34px;
  color: #b08a4a;
}
.memory-empty p {
  margin: 10px 0 0;
  font-size: 14px;
  font-weight: 600;
}
.memory-empty-sub {
  font-size: 12.5px !important;
  font-weight: 400 !important;
  opacity: 0.85;
}
.memory-nohit {
  text-align: center;
  font-size: 13px;
  color: #8a7757;
  padding: 10px 0;
  margin: 0;
}

/*  记事本  */
.notebook-section {
  display: flex;
  flex-direction: column;
  padding-top: 12px;
  border-top: 1px dashed rgba(176, 138, 74, 0.35);
}
.memory-search {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  padding: 0 12px;
  height: 36px;
  border: 1px solid rgba(176, 138, 74, 0.35);
  border-radius: 999px;
  background: #fffdf8;
  flex-shrink: 0;
}
.memory-search > i {
  font-size: 13px;
  color: #9c8b6d;
}
.memory-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 13px;
  color: #3a3126;
}
.memory-search-clear {
  border: none;
  background: transparent;
  color: #9c8b6d;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
}
.memory-search-clear:hover { color: #6b5a40; }

.memory-group {
  margin-bottom: 14px;
}
.memory-group:last-child { margin-bottom: 0; }
.memory-archived-title {
  cursor: pointer;
  user-select: none;
}
.memory-archived-caret {
  margin-left: auto;
  font-size: 12px;
  opacity: 0.7;
}

.memory-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.memory-card {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  background: #fffdf8;
  border: 1px solid rgba(176, 138, 74, 0.28);
  border-radius: 10px;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.memory-card:hover {
  border-color: rgba(176, 138, 74, 0.55);
  box-shadow: 0 2px 8px rgba(176, 138, 74, 0.14);
}
.memory-card.is-editing {
  flex-direction: column;
  align-items: stretch;
  border-color: #b08a4a;
}
.memory-card.is-archived {
  background: #f4efe4;
  border-color: rgba(176, 138, 74, 0.25);
}
.memory-card-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex: 1;
  min-width: 0;
}
.memory-card-text {
  font-size: 14px;
  line-height: 1.55;
  color: #3a3126;
  word-break: break-word;
}
.memory-card.is-archived .memory-card-text {
  color: #8a7757;
}
.memory-card-date {
  flex-shrink: 0;
  font-size: 12px;
  color: #9c8b6d;
  font-variant-numeric: tabular-nums;
  padding-top: 2px;
}

/* 卡片操作按钮 */
.memory-card-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.memory-card.is-editing .memory-card-actions {
  justify-content: flex-end;
  margin-top: 8px;
}
.m-act {
  height: 26px;
  min-width: 26px;
  padding: 0 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(176, 138, 74, 0.35);
  border-radius: 7px;
  background: #fffdf8;
  color: #8a5f22;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.18s ease;
}
.m-act:hover { background: #f3ead8; }
.m-act-del {
  border-color: rgba(181, 70, 47, 0.3);
  color: #b5462f;
}
.m-act-del:hover { background: rgba(181, 70, 47, 0.08); }
.m-act-del.is-confirm {
  background: #b5462f;
  border-color: #b5462f;
  color: #fff;
  font-weight: 600;
  padding: 0 10px;
}
.m-act-del.is-confirm:hover { background: #973a26; }
.m-act-save {
  background: linear-gradient(145deg, #c79a55, #a5763c);
  border-color: #a5763c;
  color: #fff;
  font-weight: 600;
  padding: 0 12px;
}
.m-act-save:hover { background: linear-gradient(145deg, #b08a4a, #8a6a2e); }
.m-act-save:disabled {
  background: #cfc6b4;
  border-color: #cfc6b4;
  cursor: not-allowed;
}

.memory-edit-input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid rgba(176, 138, 74, 0.45);
  border-radius: 8px;
  font-size: 14px;
  line-height: 1.5;
  font-family: inherit;
  color: #3a3126;
  background: #fbf7ee;
  resize: vertical;
  outline: none;
}
.memory-edit-input:focus {
  border-color: #b08a4a;
  box-shadow: 0 0 0 3px rgba(176, 138, 74, 0.14);
}

.memory-text-block {
  margin: 0;
  padding: 12px 14px;
  background: #fffdf8;
  border-left: 3px solid #b08a4a;
  border-radius: 0 10px 10px 0;
  font-size: 14px;
  line-height: 1.7;
  color: #3a3126;
  white-space: pre-wrap;
  word-break: break-word;
}

/*  移动端  */
@media (max-width: 768px) {
  .memory-mask {
    padding: 0;
    align-items: flex-end;
  }
  .memory-panel {
    width: 100%;
    max-height: 92vh;
    border-radius: 16px 16px 0 0;
  }
  .memory-body {
    padding: 12px 12px max(16px, env(safe-area-inset-bottom));
  }
  /* iOS 聚焦输入框小于 16px 会强制放大页面 */
  .memory-search input,
  .memory-edit-input,
  .diary-textarea,
  .diary-date-input {
    font-size: 16px;
  }
  .diary-entry {
    flex-direction: column;
    gap: 8px;
  }
  .diary-date-badge {
    width: auto;
    flex-direction: row;
    align-items: baseline;
    gap: 6px;
    padding: 5px 10px;
    align-self: flex-start;
  }
  .diary-date-badge b { font-size: 15px; }
}
/* 纸感暖色是游戏主体的固定风格，不跟随全局深色模式反转 */
</style>
