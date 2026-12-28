<template>
  <div class="chat-dialog" @click.stop>
    <div class="chat-panel">
      <!-- 在线 / 本地切换：关闭即走本地模型，不再消耗 API Key -->
      <div class="chat-mode-bar">
        <span class="chat-mode-name">
          <i class="fa-solid fa-key"></i>
          <span>使用 API Key</span>
        </span>
        <button
          type="button"
          class="chat-switch"
          :class="{ on: useApiKey }"
          role="switch"
          :aria-checked="useApiKey"
          :title="useApiKey ? '当前使用在线 API Key，点击切换到本地模型' : '当前使用本地模型，点击切换到在线 API Key'"
          @click="toggleUseApiKey"
        >
          <span class="chat-switch-dot"></span>
        </button>
        <span class="chat-mode-state" :class="{ local: !useApiKey }">
          {{ useApiKey ? '在线模型' : '本地模型' }}
        </span>
      </div>
      <div v-if="!useApiKey" class="chat-local-tip">
        <i class="fa-solid fa-computer"></i>
        <span>当前为本地离线模式，直接和流萤聊天，无需 API Key</span>
      </div>

      <!-- 未配置 AI：这就是玩家唯一能看到引导的地方（没配置时下面整块对话区都不渲染），
           所以「怎么弄 Key」必须写在这里，光说"前往设置"玩家到了设置页还是不知道该填什么 -->
      <div v-if="!configured" class="chat-empty">
        <i class="fa-solid fa-robot"></i>
        <p>尚未配置 AI，无法与流萤对话</p>
        <div class="chat-setup-steps">
          <span>① 去服务商官网申请 API Key（DeepSeek / 智谱等都有免费额度）</span>
          <span>② 在「设置 → AI 服务」里填入 Key</span>
        </div>
        <button class="chat-go-set" @click="goSettings">
          <i class="fa-solid fa-gear"></i>
          前往设置配置 AI
        </button>
      </div>

      <!-- 对话区 -->
      <template v-else>
        <div ref="messagesEl" class="chat-messages">
          <div v-for="(m, i) in messages" :key="i" :class="['chat-msg', m.role]">
            <div class="chat-bubble">{{ m.content }}</div>
          </div>
          <div v-if="loading" class="chat-msg assistant">
            <div class="chat-bubble chat-typing">…</div>
          </div>
        </div>
        <div class="chat-input-row">
          <input
            v-model="inputText"
            type="text"
            class="chat-input"
            placeholder="和流萤说点什么…"
            :disabled="loading"
            @keyup.enter="send"
          />
          <button class="chat-send" :disabled="loading || !inputText.trim()" title="发送" @click="send">
            <i class="fa-solid fa-paper-plane"></i>
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  chatWithAI, extractMemories, condenseChronicle, hasAIConfig, missingAIConfig, INPUT_MAX_LEN, setBreachLogger,
  isUsingApiKey, setUseApiKey,
} from '@/services/ai'
import { ElMessage } from 'element-plus'
import {
  loadCurrentChat,
  saveCurrentChat,
  loadMemory,
  saveMemory,
  mergeFacts,
  pickEventsToArchive,
  buildMemoryText,
  CONTEXT_WINDOW,
  SUMMARY_TRIGGER,
} from '@/services/chatHistory'
import { getCurrentAffection, changeAffection } from '@/config/inventory'
import { takeDailyQuota, DAILY_CAPS } from '@/utils/affectionDaily'
import { getAffectionStageInfo } from '@/config/affectionStages'
import { getAffectionUnlocks } from '@/config/affectionUnlocks'
import { stripEmotionTag } from '@/config/emotion'
import { appendDayMessage } from '@/services/diary'

const router = useRouter()

// 出戏留痕：模型说出「我是人工智能」这类越界话时记一笔，
// 人设词是软约束、兜底是硬闸，出戏次数多了说明 system prompt 有漏洞要补
let breachCount = 0
setBreachLogger((hit) => {
  breachCount += 1
  console.warn(`[流萤] 第 ${breachCount} 次出戏被兜住，命中规则 #${hit}`)
})

// 在线 / 本地模型开关：关闭后不要求 API 配置，直接进入对话区走本地模型
const useApiKey = ref(isUsingApiKey())
const configured = ref(useApiKey.value ? hasAIConfig() : true)

function toggleUseApiKey() {
  useApiKey.value = !useApiKey.value
  setUseApiKey(useApiKey.value)
  configured.value = useApiKey.value ? hasAIConfig() : true
  if (!useApiKey.value) {
    ElMessage.info('已切换到本地模型（不再使用 API Key）')
  } else if (!hasAIConfig()) {
    ElMessage.warning('已切换到 API Key 模式，但还没有配置 API，请先到「设置 → AI 服务」填写')
  } else {
    ElMessage.success('已切换到 API Key 模式')
  }
}
const messages = ref([])
const inputText = ref('')
const loading = ref(false)
const messagesEl = ref(null)
// 长期记忆：{ summary, chronicle, facts[] }（记忆卡全量永久保存，不设上限）
const memory = ref(loadMemory())
// 已整理水位线：summarizedCount 之前的消息已沉淀为长期记忆卡（跨会话持久）
const summarizedCount = ref(0)
// 记忆整理进行中标志，防止重入
let summarizing = false

onMounted(() => {
  // 恢复当前会话与长期记忆；新会话给一条问候语
  const saved = loadCurrentChat()
  if (saved.messages.length) {
    messages.value = saved.messages
    summarizedCount.value = saved.summarizedCount || 0
  } else if (configured.value) {
    // 「开拓者，你来了呀」只在【首次】打开聊天时出现一次，之后打开不再显示
    const greeted = localStorage.getItem('ai_chat_greeted')
    if (!greeted) {
      messages.value.push({ role: 'assistant', content: '开拓者，你来了呀。' })
      localStorage.setItem('ai_chat_greeted', '1')
    }
  }
  memory.value = loadMemory()
})

// 消息变化时暂存为「当前会话」（必须带上水位线，否则整理进度会被清零）
watch(
  messages,
  (val) => saveCurrentChat(val, summarizedCount.value),
  { deep: true }
)

function scrollToBottom() {
  nextTick(() => {
    if (messagesEl.value) {
      messagesEl.value.scrollTop = messagesEl.value.scrollHeight
    }
  })
}

// 长期记忆整理（异步非阻塞、失败静默跳过）：水位线外的新消息交给 AI 提取记忆卡与近期摘要，
// 超过注入上限的事件卡压缩进「往事纪要」并归档，最后推进水位线（消息原文始终完整保留）
async function maybeSummarize(force = false) {
  if (summarizing) return
  // force：关闭抽屉时把所有未整理的消息（含仍在窗口内的）立即录入记忆
  const pendingEnd = force ? messages.value.length : messages.value.length - CONTEXT_WINDOW
  const pending = pendingEnd - summarizedCount.value
  if (pending <= 0) return
  // 常规模式：每累积（SUMMARY_TRIGGER - CONTEXT_WINDOW）条窗口外消息整理一次
  if (!force && pending < SUMMARY_TRIGGER - CONTEXT_WINDOW) return
  summarizing = true
  const oldMessages = messages.value.slice(summarizedCount.value, pendingEnd)
  try {
    const mem = memory.value
    const result = await extractMemories(mem, oldMessages)
    mem.facts = mergeFacts(mem.facts, result.facts, result.obsolete)
    mem.summary = result.summary || mem.summary

    // 事件卡过多：把最老的事件并入往事纪要后归档
    const toArchive = pickEventsToArchive(mem.facts)
    if (toArchive.length) {
      try {
        mem.chronicle = await condenseChronicle(mem.chronicle, toArchive)
        const archiveIds = new Set(toArchive.map((f) => f.id))
        mem.facts = mem.facts.map((f) => (archiveIds.has(f.id) ? { ...f, archived: true } : f))
      } catch (e) {
        console.warn('往事纪要整理失败，将在下次对话后重试', e)
      }
    }

    saveMemory(mem)
    memory.value = { ...mem }
    // 推进水位线：这些消息已沉淀为记忆卡（原文仍保留在界面里）
    summarizedCount.value = pendingEnd
    saveCurrentChat(messages.value, summarizedCount.value)
  } catch (e) {
    console.warn('长期记忆整理失败，将在下次对话后重试', e)
  } finally {
    summarizing = false
  }
}

// 按实时好感度生成「关系状态」文本，注入 system prompt，
// 让流萤的语气/称呼随关系阶段自然变化（打通好感度与对话的断层）
function buildRelationText() {
  let aff = 100
  try {
    aff = getCurrentAffection()
  } catch (e) {
    const raw = Number(localStorage.getItem('player_affection'))
    aff = Number.isFinite(raw) ? raw : 100
  }
  const info = getAffectionStageInfo(aff)
  const lines = [
    `当前关系阶段：${info.title}（好感度 ${aff}）`,
    `对开拓者的称呼：${info.call}`,
    `语气倾向：${info.tone}`,
  ]
  const journey = (memory.value.milestones || []).map((m) => m.title)
  if (journey.length > 1) lines.push(`关系历程：${journey.join(' → ')}`)
  // 随好感阶段解锁的谈资：关系越近，她能自然聊到的范围越广（来自 affectionUnlocks）。
  // 明确写「不要硬塞」—— 否则模型会不管上下文把话题一个个报菜名
  const topics = getAffectionUnlocks(aff).unlock.topics || []
  if (topics.length) {
    lines.push(`你们熟到可以自然地聊起：${topics.join('、')}（合适时提起即可，不要硬塞）`)
  }
  return lines.join('。') + '。'
}

async function send() {
  const raw = inputText.value.trim()
  const text = raw.slice(0, INPUT_MAX_LEN)
  if (!text || loading.value) return
  // 没配置就先说清楚差什么 —— 「填了但用不了」最劝退，别只丢一句 NO_CONFIG 走人
  // 兜底：正常路径下「没配置」时整块对话区都不渲染、根本点不到发送，所以这里基本走不到。
  // 但配置可能在会话中途失效（Key 被清掉 / 换了存档），这时要给个说法。
  // ★ 三步引导只维护在模板的空状态里那一处，别在这儿再写一遍（2026-10-09）
  if (useApiKey.value && !hasAIConfig()) {
    const miss = missingAIConfig()
    ElMessage.warning(miss.length ? `AI 配置已失效：还差 ${miss.join('、')}` : 'AI 配置已失效')
    configured.value = false
    return
  }
  // 输入长度闸：超长的先截断，别让玩家一次灌几万字进 token
  if (raw.length > INPUT_MAX_LEN) {
    ElMessage.warning(`一句话最多 ${INPUT_MAX_LEN} 字，后面截掉了，剩下的可以再发一条`)
    inputText.value = text
  }
  messages.value.push({ role: 'user', content: text })
  // 记入当天聊天日志，供「萤宝日记」生成日记使用
  appendDayMessage('user', text)
  // 认真聊一句涨一点好感（受每日上限约束，超了就不给）。
  // 要求 ≥5 字，挡掉「嗯」「哦」这类凑数刷分
  if (text.length >= 5) {
    const grant = takeDailyQuota('chat', DAILY_CAPS.chat, 2)
    if (grant > 0) changeAffection(grant)
  }
  inputText.value = ''
  loading.value = true
  scrollToBottom()
  try {
    // 近期原文窗口（当前对话连贯性）+ 长期记忆（关系状态/档案卡/近期事件/往事纪要/近期摘要）
    const windowMessages = messages.value.slice(-CONTEXT_WINDOW)
    const rawReply = await chatWithAI(windowMessages, buildMemoryText(memory.value, buildRelationText()))
    // 模型回复开头仍带 [emotion:xxx] 标签，这里只做剥离，正文显示到气泡里
    const replyText = stripEmotionTag(rawReply)
    messages.value.push({ role: 'assistant', content: replyText })
    appendDayMessage('assistant', replyText)
  } catch (err) {
    if (err?.code === 'NO_CONFIG') {
      configured.value = false
    } else if (err?.code === 'LOCAL_NOT_READY') {
      // 本地模型推理接口还没接上：直接把原因写进气泡，别伪装成网络错误
      messages.value.push({ role: 'assistant', content: `（${err.message}）` })
    } else {
      messages.value.push({ role: 'assistant', content: `（出错了：${err?.message || '未知错误'}）` })
    }
  } finally {
    loading.value = false
    scrollToBottom()
  }
  // 对话达到阈值后，后台静默整理长期记忆（不阻塞界面）
  maybeSummarize()
}

function goSettings() {
  router.push('/set')
}

// 供父组件在离开聊天页时调用：立即整理一次，短对话也能录入长期记忆
defineExpose({
  onLeave: () => maybeSummarize(true),
})
</script>

<style scoped>
.chat-dialog {
  width: 100%;
  height: 100%;
}

/* 与游戏主体同款纸感暖色（NavBar / 背包页）：米白纸底 + 棕金强调 */
.chat-panel {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #fbf7ee;
  overflow: hidden;
}

/* 顶部：在线 API Key / 本地模型 切换条 */
.chat-mode-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  background: rgba(176, 138, 74, 0.08);
  border-bottom: 1px solid rgba(176, 138, 74, 0.22);
  font-size: 12.5px;
  color: #3a3126;
}

.chat-mode-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}

.chat-mode-name i { color: #b08a4a; }

.chat-switch {
  position: relative;
  width: 40px;
  height: 22px;
  padding: 0;
  border: 1px solid rgba(176, 138, 74, 0.45);
  border-radius: 999px;
  background: #e7dcc8;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.chat-switch.on {
  background: linear-gradient(145deg, #c79a55, #a5763c);
  border-color: #a5763c;
}

.chat-switch-dot {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fffdf8;
  box-shadow: 0 1px 3px rgba(58, 49, 38, 0.3);
  transition: transform 0.2s ease;
}

.chat-switch.on .chat-switch-dot { transform: translateX(18px); }

.chat-mode-state {
  margin-left: auto;
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(63, 169, 138, 0.15);
  color: #2e8b6f;
  font-size: 11.5px;
  font-weight: 600;
}

.chat-mode-state.local {
  background: rgba(176, 138, 74, 0.18);
  color: #8a5f22;
}

.chat-local-tip {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  background: #fff4dc;
  border-bottom: 1px solid rgba(176, 138, 74, 0.25);
  color: #7a5a1e;
  font-size: 12px;
}

.chat-local-tip span { flex: 1; }

.chat-local-link {
  padding: 0;
  border: none;
  background: transparent;
  color: #8a5f22;
  font-size: 12px;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

/* 未配置 */
.chat-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 28px 24px;
  color: #1a1a1a; /* 用户要求：提示文字用黑色，别用灰的（灰字在浅色面板上偏弱） */
  text-align: center;
}

.chat-empty i {
  font-size: 34px;
  color: #b08a4a;
}

.chat-empty p {
  font-size: 14px;
  margin: 0;
}

/* 三步引导：左对齐 —— 这是要照着做的步骤，居中排版反而难读 */
.chat-setup-steps {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  margin: 2px 0 4px;
  text-align: left;
  font-size: 12.5px;
  line-height: 1.55;
  color: #1a1a1a; /* 同上，跟主提示一起用黑色 */
}

.chat-go-set {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border: 1px solid #b08a4a;
  border-radius: 999px;
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
}

.chat-go-set:hover {
  background: linear-gradient(145deg, #b08a4a, #8a6a2e);
  border-color: #8a6a2e;
  transform: translateY(-2px);
}

/* 消息区：自适应填满标题栏与输入框之间的空间 */
.chat-messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.chat-msg {
  display: flex;
}

.chat-msg.user {
  justify-content: flex-end;
}

.chat-msg.assistant {
  justify-content: flex-start;
}

.chat-bubble {
  max-width: 78%;
  padding: 10px 14px;
  border-radius: 14px;
  font-size: 14px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

.chat-msg.user .chat-bubble {
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  border-bottom-right-radius: 4px;
}

.chat-msg.assistant .chat-bubble {
  background: #fffdf8;
  color: #3a3126;
  border: 1px solid rgba(176, 138, 74, 0.3);
  border-bottom-left-radius: 4px;
}

.chat-typing {
  color: #6b5a40;
  letter-spacing: 2px;
}

/* 输入区 */
.chat-input-row {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid rgba(176, 138, 74, 0.25);
}

.chat-input {
  flex: 1;
  padding: 10px 14px;
  border: 1px solid rgba(176, 138, 74, 0.45);
  border-radius: 999px;
  background: #fffdf8;
  color: #3a3126;
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s ease;
}

.chat-input:focus {
  border-color: #b08a4a;
}

.chat-send {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  font-size: 15px;
  cursor: pointer;
  transition: all 0.25s ease;
  flex-shrink: 0;
}

.chat-send:hover:not(:disabled) {
  background: linear-gradient(145deg, #b08a4a, #8a6a2e);
  transform: translateY(-2px);
}

.chat-send:disabled {
  background: #cfc6b4;
  cursor: not-allowed;
}

/*  移动端适配  */
@media (max-width: 768px) {
  .chat-messages { padding: 10px 12px; gap: 8px; }
  .chat-bubble { max-width: 84%; font-size: 14px; padding: 9px 12px; }
  /* 16px 是关键：小于 16px 时 iOS Safari 聚焦输入框会强制放大整个页面 */
  .chat-input {
    font-size: 16px;
    padding: 11px 14px;
  }
  .chat-input-row {
    padding: 8px 10px max(8px, env(safe-area-inset-bottom));
    gap: 6px;
  }
  .chat-send { width: 44px; height: 44px; flex-shrink: 0; }
}
/* 纸感暖色是游戏主体的固定风格，不跟随全局深色模式反转 */
</style>
