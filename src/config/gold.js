import { defineStore } from "pinia";
import { getBuffMultiplier } from "./inventory";
import { useTasksStore } from "./tasks";

const GOLD_KEY = 'game_gold';
const DEFAULT_GOLD = 0;

export const useGoldStore = defineStore('gold', {
  state: () => ({
    gold: DEFAULT_GOLD,
  }),

  getters: {
    currentGold: (state) => state.gold,
  },

  actions: {
    // 初始化（从 localStorage 恢复）
    loadData() {
      const saved = localStorage.getItem(GOLD_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          this.gold = parsed.gold ?? DEFAULT_GOLD;
        } catch (e) {
          console.warn('读取金币数据失败，使用默认值');
          this.gold = DEFAULT_GOLD;
        }
      }
      
      this.saveData();
    },

    // 保存到 localStorage
    saveData() {
      localStorage.setItem(GOLD_KEY, JSON.stringify({
        gold: this.gold,
      }));
    },

    // 增加金币（正数），享受「金币获取」永久加成倍率；reason 预留作流水描述
    addGold(amount, reason = '') {
      if (typeof amount !== 'number' || amount <= 0) return false;
      const actual = Math.round(amount * getBuffMultiplier('gold'));
      this.gold += actual;
      this.saveData();
      // 赚取金币统计：挂机、签到、开箱、小游戏、出售等都走 addGold，一处接上全覆盖。
      // 排除任务奖励本身（任务奖励也用 addGold 发放），否则「领任务奖励」会反推
      // 「今天赚取金币」任务，形成自己喂自己。每日任务奖励走 setGold，天然不计入。
      if (!/任务奖励/.test(reason)) {
        try {
          const tasksStore = useTasksStore();
          tasksStore.addStat('totalEarnedGold', actual);
        } catch (e) { /* 统计失败不影响金币到账 */ }
      }
      return true;
    },

    // 消费金币（自动检查余额），true=扣费成功、false=余额不足
    spendGold(amount, reason = '') {
      if (typeof amount !== 'number' || amount <= 0) return false;
      if (this.gold < amount) return false;
      this.gold -= amount;
      this.saveData();
      return true;
    },

    // 直接设置金币（用于存档导入等场景，不做正负校验）
    setGold(amount) {
      if (typeof amount !== 'number') return false;
      this.gold = Math.max(0, amount);
      this.saveData();
      return true;
    },
  },
});
