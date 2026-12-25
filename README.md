# 面试教练 · Interview Coach

[![CI](https://github.com/xylithxxxx/interview-coach/actions/workflows/ci.yml/badge.svg)](https://github.com/xylithxxxx/interview-coach/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> 每天陪你开口练面试的 AI 面试教练：像面试官一样提问、追问；**交卷之后**才告诉你几分、哪里没说清、下一题怎么改。

本地优先、可离线使用的 AI 模拟面试 Web 应用（React + TypeScript + Vite PWA）。默认不需要账号、不需要 API Key、不需要联网：练习、评分、存档、回放都在浏览器本地完成。

## 截图

**今日练习**：选能力域 / 题量 / 追问上限，或粘贴自己的面经题目。

![首页](docs/assets/home.jpg)

**面试进行中**：逐题一屏，语音作答 + 实时字幕（Chrome 139+ 端侧识别优先），面试阶段只问不评。

![面试](docs/assets/interview.jpg)

**模拟面试报告**：交卷后才出分——四轨分数、证据回放、口语速览、知识点核对、下一步动作。

![报告](docs/assets/review.jpg)

## 功能一览

| 模块 | 能做什么 |
|---|---|
| 练习设置 | Web 前端岗、10 个能力域、36 道种子题；题量 3/5/7；每题追问上限 0/1/2；系统出题 / 粘贴自定义题 |
| 面试环节 | 逐题一屏、听题（SpeechSynthesis）、语音作答 + 实时字幕、MediaRecorder 录音、文字作答退路、重录、转写可修改、**面试阶段无分数/无评价/无暗示**、草稿自动保存 |
| 追问 | 只追主答中缺失的最高价值要点、句式短、不提示答案；遵守每题上限与「整场追问数 ≤ 题数」的预算；可跳过 |
| 单题点评卡 | 总分 + 四轨分 + 一句话结论、开头 30 秒、关键失分点、表达诊断、口语速览、知识点核对 + 术语命中、答得好的地方、及格线骨架、下一步动作、追问复盘 |
| 整场总评 | 四轨均分、跨题共性问题、知识覆盖计数、最该改的一个习惯、推荐题、一键重练最弱一题 |
| 重练对比 | 同题「再练一次」；自动对比总分、四轨分、口头禅、语速与时长 |
| 证据回放 | 开头原话、失分点、四轨证据、术语与知识点证据都可点击回跳；有录音时跳到时间点并播放 |
| 转写修正 | 主答与追问转写均可修改，保存后按新转写重新评分；其余未变题复用已有评估 |
| 历史记录 | 自动存档、时间线、搜索题目/原话/能力域、状态/分数筛选、单场删除、进行中续练 |
| 导出与备份 | 单场 Markdown 报告；全量 JSON 备份导入/导出（不含 API Key）；清空全部数据 |
| 设置 | 折叠式评分说明（仅解释四轨，不展示档位锚点）、录音留存、默认追问、模型接口、同步状态 |
| 离线与同步 | PWA 预缓存离线可用；可选 Node 同步服务按时间戳 + 删除墓碑合并；录音只存在本机 IndexedDB |

## 技术亮点

- **证据先于判断**：每条扣分/得分都引用真实转写里的原话（可点击回放 / 跳时间点）；没说过的话不会被编造，漏答用「（全段未提及）」占位。
- **面试阶段只问不评**：作答/追问界面不出现分数、评价、对错提示或参考答案；所有评估在交卷后才运行。
- **本地优先 + 可选的模型增强**：内置四轨 v1.0 规则引擎（内容 40% / 结构 25% / 清晰度 20% / 亮点 15%）离线可评；配置 OpenAI 兼容接口后由本地 Node 代理转发，50s 超时、结构化校验、非法引用丢弃并回退本地引擎。
- **端侧语音识别优先**：Chrome 139+ 用 `SpeechRecognition.processLocally` 走本机识别（语言包首次按需下载）；云端识别不可达时（`error === 'network'`）自动降级：本地就绪则切本地，否则只重试 1 次就停并给出可操作文案。录音（MediaRecorder）与识别相互独立，识别挂了录音还在。
- **可复现的评分**：同一输入（题目 + 转写 + 时长 + 引擎配置）生成 `inputSignature`，同签名复用既有评估，不漂分。
- **隐私边界**：录音 Blob 只在本机 IndexedDB，不上传同步服务；API Key 只存当前浏览器 localStorage，不写入备份导出。
- **同步与冲突**：本地优先，`/api/sync` 以 `updatedAt` + 删除墓碑合并，旧墓碑不会删掉更新的会话。
- **工程化**：TypeScript strict、Vitest 单元测试、PWA 预缓存、git hooks 提交门禁、GitHub Actions CI。

## 快速开始

环境要求：Node.js 20+、npm 10+。

```bash
npm install    # 同时会执行 prepare，启用 .githooks 提交门禁
npm run dev    # Vite 5173 + 本地 API 8787
```

- Web：<http://localhost:5173>
- API / 同步服务：<http://localhost:8787>
- 开发态由 Vite 把 `/api` 代理到本地 Node 服务。

生产运行：

```bash
npm run build
npm start
# 打开 http://localhost:8787
```

服务默认监听 `0.0.0.0:8787`。同一局域网的另一台设备打开 `http://<本机 LAN IP>:8787` 即可看到同步过去的题目、转写、评分与点评；录音出于隐私只保存在产生它的浏览器本机。

> 同步服务目前没有账号与鉴权，请只在可信的本机 / 局域网使用，不要直接暴露到公网。

## 语音识别与浏览器支持

- **为什么需要端侧识别**：Chrome 的 Web Speech API 默认把音频上传到 Google 云端识别，网络不通时（国内常见）会报 `network`；Chrome 139+ 提供了端侧识别（`processLocally`）可以把识别放在本机。
- **本项目的策略**：启动时探测 `SpeechRecognition.available({ langs: ['zh-CN'], processLocally: true })`；`available` 直接用端侧；`downloadable` 会在首次点击「开始说」时下载 zh-CN 语言包（约 30 秒，只做一次），完成后自动切到「本地识别」，音频不出浏览器。
- **失败降级**：云端 `network` 失败 → 本地已就绪就自动切本地；否则退避 800ms 重试 1 次即停，提示原因并给出「下载本地语音识别语言包」按钮；仍不行就保留录音 + 文字修改。
- **录音独立**：录音用 `MediaRecorder` 存本机 IndexedDB，不依赖语音识别。
- **浏览器**：推荐 Chrome / Edge 桌面端。Edge / Safari 走各自 Web Speech 实现；Firefox 没有 Web Speech API，会自动退回文字作答（功能完整）。麦克风权限被拒也可以全程用文字完成练习与报告。

## 诊断引擎

### 1. 本地规则引擎（默认，离线可用）

- 评分标准固定为 **四轨 v1.0**：内容 40%、结构 25%、清晰度 20%、亮点 15%。
- 依据题库里的必答要点、同义关键词、结构信号、口头禅统计、语速与证据信号生成四轨分数、可点击原话证据、开头 30 秒判定、失分点、表达诊断、下一步动作、术语命中与知识点状态。
- 不编造原话；漏答时明确显示「（全段未提及）」。
- 完全确定性；相同输入再次评估复用已有结果，避免重评漂分。

### 2. OpenAI 兼容接口（可选）

在「设置 → 诊断引擎与模型接口」选择 OpenAI 兼容接口，填写 Base URL、模型名称与 API Key。交卷时前端把逐题上下文与固定 rubric 发到本机 `/api/evaluate`，由 Node 服务转发到 `<Base URL>/chat/completions`。

- 支持任意 OpenAI Chat Completions 兼容网关。
- 模型只返回结构化评估，客户端校验状态值、分数范围与引用；找不到的原话引用被丢弃并回退到本地证据。
- 模型超时 50 秒；失败或输出非法时自动回退本地规则引擎，并在报告顶部提示。
- API Key 只保存在当前浏览器 localStorage，不写入备份文件。

## 架构

```text
Browser (React SPA + PWA)
 ├─ 页面 / 组件：今日练习 · 面试 · 报告 · 历史 · 设置
 ├─ hooks：语音识别（端侧优先，云端兜底 / 有界重试）· MediaRecorder · TTS · 音频 URL
 ├─ lib：四轨评估 · 追问选择 · 整场总评 · 重练对比 · 备份 · Markdown · 同步合并
 ├─ store：Zustand + localStorage（会话 / 设置 / 墓碑）+ 同步调度
 └─ IndexedDB：录音 Blob（仅本机）
               │  /api/sync · /api/evaluate
               ▼
Node HTTP（server/index.mjs，零依赖）
 ├─ /api/sync      JSON 文件原子写入 + updatedAt/墓碑合并
 ├─ /api/evaluate  OpenAI 兼容 Chat Completions 代理（50s 超时）
 └─ static         dist 静态托管 + SPA fallback
```

## 目录结构

```text
.
├── AGENTS.md                 # 开发入口：产品红线、修改地图、踩坑记录
├── docs/
│   ├── PRD-v1.1.md           # 产品定义与范围
│   ├── ARCHITECTURE.md       # 架构、数据契约、评分与同步协议
│   ├── DEV-HANDOFF.md        # 现状、决策、已知问题、复盘
│   ├── MVP-ACCEPTANCE.md     # 上线标准逐条核对
│   ├── CHANGELOG.md
│   └── assets/               # README 截图
├── server/index.mjs          # 静态托管 + /api/sync + /api/evaluate
├── src/
│   ├── components/           # 布局、答题器、报告卡、证据转写面板
│   ├── data/                 # 能力域与 36 道种子题
│   ├── hooks/                # 语音识别、录音、朗读、音频 URL
│   ├── lib/                  # 评估、追问、总评、同步、备份、语音识别策略
│   ├── pages/                # 今日练习 / 面试 / 报告 / 历史 / 设置
│   ├── store/                # Zustand 状态 + 持久化 + 同步
│   └── test/                 # Vitest 单元测试（9 个文件 / 29 个用例）
├── .githooks/                # pre-commit 门禁 + commit-msg 校验
├── .github/workflows/ci.yml  # GitHub Actions
├── data/                     # 同步服务 JSON（运行时生成，已 gitignore）
├── package.json
└── vite.config.ts
```

## 常用命令

```bash
npm run dev          # 同时启动 Vite 与本地 API
npm run dev:web      # 只启动前端
npm run dev:api      # 只启动 API / 同步服务
npm run typecheck    # TypeScript 严格检查
npm test             # Vitest 单元测试
npm run build        # 类型检查 + 生产构建 + PWA 资源
npm start            # 生产服务（需先 build）
npm run check        # typecheck + test + build
```

## 测试与质量门禁

- `npm run check`：typecheck + 29 个单元测试 + 生产构建 + PWA 预缓存。
- `.githooks/pre-commit`：每次提交自动跑 `npm run check`，失败即拒绝提交。
- `.githooks/commit-msg`：校验 `<type>(<scope>): <摘要>` 提交信息格式。
- `npm install` 会通过 `prepare` 执行 `git config core.hooksPath .githooks` 自动启用上面两个钩子。
- GitHub Actions（`.github/workflows/ci.yml`）：push / PR 跑 `npm ci && npm run check`。

## 文档

- [`AGENTS.md`](AGENTS.md)：开发/编码代理入口——产品红线、修改地图、踩坑与故障复盘索引。
- [`docs/PRD-v1.1.md`](docs/PRD-v1.1.md)：产品定义、范围与路线。
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)：架构、数据契约、评分、语音识别策略、同步协议。
- [`docs/DEV-HANDOFF.md`](docs/DEV-HANDOFF.md)：当前快照、方案决策、已知技术债、排障速查、故障复盘。
- [`docs/MVP-ACCEPTANCE.md`](docs/MVP-ACCEPTANCE.md)：PRD 上线标准逐条核对。
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md)：版本、缺陷修复与验证记录。

## 已知边界与路线图

1. **同步服务无鉴权**：只适合本机 / 可信局域网；部署公网前需要账号、HTTPS 与权限隔离。
2. **录音不跨设备同步**：文字、评分、点评会同步；录音 Blob 只保存在当前浏览器本机。
3. **本地规则引擎不等于语义判错**：它擅长核对要点覆盖、结构、口语与证据，不能识别所有事实性错误；需要更强判断时启用模型接口。
4. **自定义题没有内置要点清单**：本地引擎按结构 / 表达 / 证据评估。
5. **语音识别**：Chrome 139+ 端侧识别需首次联网下载语言包；Safari / Firefox 的识别体验未做真机回归。
6. **V1 路线图未实现**：趋势曲线、知识覆盖地图、JD 定制出题、面经拆题、周报、限时压力模式、英文模式等。

## License

[MIT](LICENSE)
