import { reactive } from 'vue'
import { DIARY_INTRO_SEEN_KEY } from '@/config/diaryIntro'

// 开场剧情的全局开关（App.vue 里挂 <DiaryIntro v-if="diaryIntro.open" />）
// reward = 本次观看是否发放选项好感奖励（首次观看 true；设置页重看 false，避免反复刷好感）
//
// 观看标记 diary_intro_seen 是「设备级一次性」标记（不在 saveSlots 的 SAVE_KEYS 里）：
//   首次打开（包括版本更新后第一次打开）自动播一次，之后（第二次及以后）不再自动播；
//   老玩家更新后没有这个 key → 仍会补播一次，播完 / 跳过即写入，不会再出现。
//   想再看只能从 设置 → 关于 → 重看开场剧情 手动打开。
export const diaryIntro = reactive({
  open: false,
  reward: false,
})

export function openDiaryIntro(reward = false) {
  diaryIntro.reward = !!reward
  diaryIntro.open = true
}

export function hasSeenDiaryIntro() {
  try {
    return localStorage.getItem(DIARY_INTRO_SEEN_KEY) === '1'
  } catch (e) {
    return false
  }
}

export function markDiaryIntroSeen() {
  try {
    localStorage.setItem(DIARY_INTRO_SEEN_KEY, '1')
  } catch (e) {
    /* 隐私模式忽略 */
  }
}
