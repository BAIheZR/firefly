// 萤宝图片识别阈值：固定采用「严格」档，不提供可调档位 / 调试入口。
// 目的：宁可少收，也不把不相干的图片误认成萤宝（误报会污染已确认路径清单与每日故事图库）。
// 只覆盖游戏自己的判定逻辑，不改推理组件里的 lib/recognizer.mjs（共享脚本）。

// CLIP 参考图相似度门槛（test-ui 默认 0.85）与正负样本最小差距（test-ui 默认 0.08）
export const STRICT_CLIP_THRESHOLD = 0.90
export const STRICT_CLIP_MARGIN = 0.12

// WD14 标签档案对应率门槛（test-ui FIREFLY_PROFILE.threshold 默认 0.48 = 48%）
export const STRICT_WD14_PERCENT = 60
