# 萤养日记 (Firefly Care Diary)

基于 Electron + Vue 3 + Element Plus 开发的桌面养成类小游戏，内置 3D MMD / Live2D 角色流萤，支持线上 AI 与本地离线模型。

当前版本：**v1.5.0**

## 功能

- 3D MMD / Live2D 角色互动（好感度、服装、行动点、情绪表情）
- 商品商店 / 仓库 / 装饰品 / 宝箱与永久加成
- AI 对话：可自行配置 API，也可使用本机运行的本地离线模型（无需联网、无需 API Key）
- 每日图片小故事：按日期从「已确认图片路径清单」挑图，由本地模型生成当天的小故事，支持在打开日记前「预写今日故事」
- 萤宝图片识别配置：按「文件名关键词 / 参考图相似 / 流萤特征标签」三级查找图片，重复图按清晰度去重，逐张确认后记入本地清单
- 游乐场：五子棋、猜字谜、萤火火花（三盏轮盘 · 灯盏与灼度的博弈）、挂机
- 签到日历 / 每日任务、本地音乐播放
- 多人联机（房主模式，WebSocket + 内网穿透；联机大厅当前暂时关闭维护）

## 技术栈

- Electron
- Vue 3 (Composition API)
- Element Plus
- Three.js (MMD 渲染) / PixiJS (Live2D)
- Vite
- Java 17+（电脑配置检测、模型下载与图片扫描由 `resources/model-advisor/ModelAdvisor.jar` 等 Java 程序完成，运行时按需自动下载 Temurin 17 JRE）

## 开发

```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 构建
npm run build

# 打包 Windows 安装版
npm run dist

# 重新编译模型检测器 ModelAdvisor.jar（需要 JDK 17+，产物输出到 resources/model-advisor/）
npm run build:java
```

## 本地模型与 Java 运行环境

本地离线对话、每日图片小故事与「萤宝图片识别配置」由以下三部分组成：

### 1. Java 17+ 运行环境（必需）

设置页「本地模型」里点「检测电脑配置并推荐」会调用 `ModelAdvisor.jar` 读取硬件并列出模型。检测顺序：

`java-config.json` 记录（手动指定过的路径）→ 软件自带 JRE（用户数据目录 `java/jre-17`）→ `JAVA_HOME` → `PATH` → 常见安装目录 → 注册表

低于 17 的版本会被拒绝。电脑上没有可用 Java 时，软件会弹出引导窗口：可一键下载安装约 45 MB 的 Temurin 17 JRE（只解压到软件用户数据目录 `java/jre-17`，不改系统环境变量），也可以手动指定已有的 `java.exe`。

### 2. 本地模型文件（在线下载或手动放入）

模型清单定义在 `resources/model-advisor/model-catalog.json`（前端展示用副本为 `src/config/modelCatalog.js`）。

- 模型目录：
  - 打包版：`<exe 所在目录>/ai-models/`；该目录不可写时自动回退到用户数据目录（Electron `userData`）下的 `ai-models/`（设置页会给出提示）
  - 开发版：项目根目录 `ai-models/`
- 手动放入的两种布局（`files` 里的文件齐全即视为已安装）：

```
ai-models/
  ├── <localDir>/        ← 例：Qwen2.5-0.5B-Instruct/
  └── models/<dest>/     ← 例：models/qwen2.5-0.5b-instruct/
```

- 三个内置模型（在线下载源为 hf-mirror.com）：

| 模型 | localDir | dest | 需要的文件 | 用途 |
|---|---|---|---|---|
| Qwen2.5-0.5B-Instruct | `Qwen2.5-0.5B-Instruct` | `qwen2.5-0.5b-instruct` | `qwen2.5-0.5b-instruct-q4_k_m.gguf` | 本地对话、每日小故事生成（小故事可用，聊天质量有限） |
| WD14 ViT v2 | `WD14-ViT-v2` | `wd14-vit-v2` | `model.onnx`、`selected_tags.csv` | 图片标签识别 |
| CLIP ViT-B/32 | `CLIP-ViT-B32` | `clip-vit-b32` | `model_quantized.onnx`、`config.json`、`tokenizer.json` | 图文匹配 |

- 不在清单里的模型文件夹不会报错，会在设置页「模型目录」里单独列出（仅列出，暂不能用于检测 / 推理）。
- 清单中其余模型（共 52 个条目）均为可在线下载的可选档位，按本机硬件评分推荐。

### 3. 推理组件（不随仓库提供）

本地对话、每日小故事与图片识别还依赖 `resources/java-runtime/`（打包后读取 `process.resourcesPath/java-runtime/`）：

```
resources/java-runtime/
  ├── lib/            # recognizer.mjs / wd14.mjs / clip.mjs / qwen.mjs 等推理脚本
  ├── scanner/        # ImageScanner.java / ImageScanner.jar（图片扫描）
  ├── node_modules/   # node-llama-cpp、sharp、onnxruntime 等运行时依赖
  └── images/         # 参考图（firefly_one.png、firefly_spring.png 等）
```

仓库不包含这些第三方二进制与脚本（体积与授权原因），需自行准备。组件缺失时界面只会显示中文提示，不会暴露内部路径。

## ⚠️ 关于素材

本仓库**不包含**任何美术素材（3D 模型、2D 立绘、动作数据、背景图等）。

这些素材的知识产权归原作者所有，部分模型的授权协议明确禁止二次配布，
因此未纳入版本控制。

如需运行，请自行准备以下目录的素材：

- `src/images/` — 2D 立绘、商品图、背景图
- `public/models/` — MMD 3D 模型
- `public/live2d/` — Live2D 模型资产（运行时核心 `public/live2dcubismcore.min.js` 已随仓库提供，模型本体需自备）

### Live2D 模型命名规范

`public/live2d/` 下每个模型一个子目录，**目录名 = 模型名**，目录内需包含同名的 `.model3.json`：

```
public/live2d/
  └── <模型名>/
        ├── <模型名>.model3.json   ← 入口文件，名字必须与目录一致
        ├── <模型名>.moc3
        ├── 纹理、物理、动作等文件
```

当前代码（`src/views/Home.vue` 的 `LIVE2D_MAP`）已映射四款模型，目录名需严格对应：

| 目录名 / model3.json 名 | 用途 |
|---|---|
| `firefly_spring` | 流萤·春日手信 |
| `small_loli` | 流萤·小不点 |
| `firefly_zx` | 流萤·仲夏萤火之约 |
| `firefly_war` | 流萤·战斗服 |

> 模型内部引用的纹理/动作文件名以 `.model3.json` 内的 `FileReferences` 为准；若重命名了内层文件，需同步修改 `.model3.json`。加载失败时会自动回退为 2D 立绘。

### 商店与仓库素材命名规范

商品数据定义在 `src/config/inventory.js` 的 `ALL_ITEMS`，所有图标与立绘放在 `src/images/`（该目录已被 `.gitignore` 排除，不进仓库，需自备）。代码通过 `import` 引用，**引用变量名 = 文件名（去扩展名）**。

- **物品 / 装饰品图标**：PNG，统一放 `src/images/item/`。例如 `src/images/item/xmdgj.png` → 顶部 `import xmdgj from "@/images/item/xmdgj.png"`，再在条目里写 `icon: xmdgj`。
- **背景图**：放 `src/images/background/`（`bg2.png` 白天背景、`bg_new2.jpg` 夜间背景）。
- **装饰品图标**：建议用 `model_` 前缀命名（`model_1.png` …）。注意：仓库现存个别文件误拼为 `medel_`（如 `medel_4.png`、`medel_samu.png`），**新增请勿沿用此拼写**。
- **纯图标占位**：`icon` 也可直接填 font-awesome 类名字符串（如 `'fa-solid fa-bread-slice'`），无需提供图片文件。
- **服装主页立绘**：PNG，放 `src/images/game/`，在服装条目里用 `gameImg` 字段引用。**缺 `gameImg` 的服装买了也穿不上**（换装列表会过滤掉）。现有四款：`firefly_spring` / `small_loli` / `firefly_zx` / `firefly_war`。
- **新增商品**：在 `src/config/inventory.js` 顶部加 `import`，再在 `ALL_ITEMS` 追加条目——物品用 id 1–99，服装用 id 100+，服装的 `category` 必须为 `'clothing'`。

## 许可证

程序代码采用 [MIT License](LICENSE)。
第三方依赖的许可证见 [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)。
素材版权归原作者所有，使用时请遵守原作者授权协议。

## 联系方式

- 开发者：BAIheZR
- 邮箱：3437248857@qq.com
