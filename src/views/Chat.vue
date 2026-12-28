<template>
  <div class="chat-page">
    <div class="chat-page-header">
      <button type="button" class="chat-back" title="返回首页" @click="goHome">
        <i class="fa-solid fa-arrow-left"></i>
        <span>返回</span>
      </button>
      <div class="chat-page-title">
        <i class="fa-solid fa-comment-dots"></i>
        <span>和流萤聊天</span>
      </div>
      <div class="chat-page-spacer"></div>
    </div>
    <div class="chat-page-body">
      <ChatDialog ref="chatRef" />
    </div>
  </div>
</template>

<script setup>
defineOptions({ name: 'Chat' })
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { onBeforeRouteLeave } from 'vue-router'
import ChatDialog from '@/components/ChatDialog.vue'

const router = useRouter()
const chatRef = ref(null)
function goHome() { router.push('/') }

// 离开页面时立即整理一次长期记忆（短对话也录入）
onBeforeRouteLeave(() => {
  chatRef.value?.onLeave?.()
})
</script>

<style scoped>
.chat-page {
  height: var(--app-vh, 100vh);
  display: flex;
  flex-direction: column;
  --paper: #fbf7ee;
  --paper-solid: #fbf7ee;
  --gold: #b08a4a;
  --ink: #3a3126;
  background: var(--paper);
}

.chat-page-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  background: linear-gradient(145deg, #c79a55, #a5763c);
  color: #fff;
  border-bottom: 1px solid rgba(176, 138, 74, 0.35);
}

.chat-back {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #fff;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.2s ease;
}

.chat-back:hover { background: rgba(255, 255, 255, 0.2); }

.chat-page-title {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
}

.chat-page-spacer { width: 62px; }

.chat-page-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.chat-page-body :deep(.chat-dialog) {
  height: 100%;
}

.chat-page-body :deep(.chat-panel) {
  border-radius: 0;
  box-shadow: none;
}

/* 游戏主体是纸感暖色，不跟随全局深色模式；ChatDialog 内通过 :deep 覆盖也统一到纸感 */
</style>
