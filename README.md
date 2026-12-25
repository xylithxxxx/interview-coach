# 面试教练

> 每天陪你开口练面试的 AI 面试教练：像面试官一样问、会追问；交卷后再告诉你得几分、哪里没说清、下一题怎么改。

本仓库已按 [`docs/PRD-v1.1.md`](docs/PRD-v1.1.md) 落成 **MVP 可运行版本**：本地优先、可离线使用、支持本机同步服务跨设备查看同一份历史，并提供真实语音转写/录音、四轨评分、追问预算、证据回放、同题重练对比与 Markdown 报告导出。

## 快速开始

环境要求：Node.js 20+、npm 10+。

```bash
npm install
npm run dev
```

- Web：<http://localhost:5173>
- API / 同步服务：<http://localhost:8787>
- 开发态由 Vite 代理 `/api` 到本地 Node 服务。

生产运行：

```bash
npm run build
npm start
# 打开 http://localhost:8787
```

服务默认监听 `0.0.0.0:8787`。同一局域网的另一台设备打开 `http://<本机 LAN IP>:8787`，即可看到同步过去的题目、转写、评分与点评。录音出于隐私只保存在产生它的浏览器本机（IndexedDB）。

> 同步服务没有账号与鉴权，请只在可信的本机/局域网中使用；不要直接暴露到公网。

## 已实现的 MVP 闭环

| 模块 | 实现 |
|---|---|
| 练习设置 | Web 前端岗、10 个能力域、36 道种子题、默认 3 题、0/1/2 次追问上限、系统出题 / 粘贴自定义题 |
| 面试环节 | 逐题一屏、系统朗读题目、语音作答 + 实时字幕、MediaRecorder 录音、文字作答退路、重录、转写可修改、无分数/无暗示、草稿自动保存 |
| 追问 | 只追主答中缺失的最高价值要点、句式短、不提示答案；遵守每题上限与“整场追问次数 ≤ 题数”的预算；可跳过 |
| 单题点评卡 | 总分 + 四轨分 + 一句话结论、开头 30 秒、关键失分点、表达诊断、口语速览、知识点核对 + 术语命中、答得好的地方、及格线骨架、下一步动作、追问复盘 |
| 整场总评 | 四轨均分、跨题共性问题、知识覆盖计数、最该改的一个习惯、推荐题、一键重练最弱一题 |
| 重练对比 | 同题「再练一次」/「重练最弱一题」；自动对比总分、四轨分、口头禅、语速与时长 |
| 证据回放 | 开头原话、失分点、四轨证据、术语与知识点证据均可点击回跳；有录音时跳到时间点并播放 |
| 转写修正 | 主答与追问转写均可修改，保存后按新转写重新评分；其余未变题复用已有评估 |
| 历史记录 | 自动存档、时间线、搜索题目/原话/能力域、状态/分数筛选、单场删除、进行中续练、同题重练标识 |
| 导出与备份 | 单场 Markdown 报告；全量 JSON 备份导入/导出（不含 API Key）；清空全部数据 |
| 设置 | 折叠式评分说明（仅解释四轨，不展示档位锚点）、录音留存、默认追问、模型接口、同步状态 |
| 离线与同步 | PWA 缓存前端；离线可练习、评分、存档；恢复联网后自动合并同步；冲突按 `updatedAt` 与删除墓碑合并 |

## 诊断引擎

### 1. 本地规则引擎（默认，离线可用）

- 评分标准固定为 **四轨 v1.0**：内容 40%、结构 25%、清晰度 20%、亮点 15%。
- 依据题库中的必答要点、同义关键词、结构信号、口头禅统计、语速与证据信号生成：
  - 四轨分数与可点击原话证据
  - 开头 30 秒判定
  - 失分点、表达诊断、下一步动作
  - 术语命中、知识点状态（讲对 / 没讲透 / 没讲到 / 追问后补上）
- 不编造原话；漏答时明确显示「全段未提及」，不会伪造引用。
- 同一输入完全确定性；相同输入再次评估会复用已有结果（输入签名一致），避免重评漂分。

### 2. OpenAI 兼容接口（可选）

在「设置 → 诊断引擎与模型接口」选择 OpenAI 兼容接口，填写 Base URL、模型名称与 API Key。交卷时前端把逐题上下文与固定 rubric 发到本机 `/api/evaluate`，由本地 Node 服务转发到：

```text
<Base URL>/chat/completions
```

- 支持任意 OpenAI Chat Completions 兼容网关。
- 模型只返回结构化评估，客户端会校验状态值、分数范围与引用；无法在原话中找到的引用会被丢弃并回退到本地证据。
- 模型超时 50 秒；接口失败或输出非法时，自动回退到本地规则引擎并在报告顶部提示。
- API Key 只保存在当前浏览器 localStorage，不写入备份文件。

## 技术栈

- React 18 + TypeScript + Vite 6
- React Router、Zustand、lucide-react
- 原生 Web Speech API（实时字幕）+ MediaRecorder（录音）+ SpeechSynthesis（听题）
- IndexedDB 保存录音 Blob；localStorage 保存会话与设置
- Node.js 原生 HTTP 服务：静态托管、跨设备同步、模型转发
- vite-plugin-pwa / Workbox 离线缓存
- Vitest 单元测试

更细的数据流、同步与评分实现见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)；PRD 上线标准逐条核对见 [`docs/MVP-ACCEPTANCE.md`](docs/MVP-ACCEPTANCE.md)；后续迭代必读 [`docs/DEV-HANDOFF.md`](docs/DEV-HANDOFF.md) 与 [`AGENTS.md`](AGENTS.md)。

## 目录结构

```text
.
├── AGENTS.md                 # 后续开发者 / 编码代理入口与红线
├── docs/
│   ├── PRD-v1.1.md
│   ├── DEV-HANDOFF.md        # 当前方案、进展、决策、风险、排障、下一步
│   ├── ARCHITECTURE.md
│   ├── MVP-ACCEPTANCE.md
│   └── CHANGELOG.md
├── public/icons/icon.svg
├── server/index.mjs          # 静态托管 + /api/sync + /api/evaluate
├── src/
│   ├── components/           # 布局、答题器、报告卡、证据转写面板等
│   ├── data/                 # 能力域与 36 道种子题
│   ├── hooks/                # 语音识别、录音、朗读、音频 URL
│   ├── lib/                  # 评估、追问、整场汇总、同步、备份、Markdown
│   ├── pages/                # 今日练习 / 面试 / 报告 / 历史 / 设置
│   ├── store/                # Zustand 应用状态 + 本地持久化 + 同步
│   └── test/                 # 22 个单元测试
├── data/                     # 同步服务 JSON 数据（运行时生成，gitignore）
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

## 浏览器与权限

- 实时字幕优先使用 Chrome / Edge 的 Web Speech API；不支持时会自动保留录音并提供文字输入/修改。
- 录音与语音识别需要浏览器麦克风权限；拒绝权限仍可使用文字完整作答。
- 听题使用系统 SpeechSynthesis，不依赖外部服务。
- 推荐在 Chrome / Edge 桌面端使用完整语音体验；移动端支持完整文字练习与报告浏览。

## 开发与维护文档

- [`AGENTS.md`](AGENTS.md)：后续编码代理/开发者的第一入口，含产品红线、修改地图、历史坑位与提交前检查。
- [`docs/DEV-HANDOFF.md`](docs/DEV-HANDOFF.md)：一页快照、方案设计、关键决策、当前进展、已知技术债、Bug 定位速查与下一迭代建议。
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)：架构、数据契约、评分、模型合并、存储与同步协议。
- [`docs/MVP-ACCEPTANCE.md`](docs/MVP-ACCEPTANCE.md)：PRD 上线标准逐条核对及进入 V1 前待补强项。
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md)：已交付版本、已修缺陷与验证记录。

每次迭代结束请同步更新 `CHANGELOG`、`DEV-HANDOFF` 的快照/风险/下一步；评分或数据契约变化时同时更新 `ARCHITECTURE`。

## 已知边界（MVP 刻意保留）

1. **同步服务无鉴权**：只适合本机或可信局域网；开源部署到公网前需加账号、HTTPS 与权限隔离。
2. **录音不跨设备同步**：文字、评分、点评会同步；录音 Blob 仅保存在当前浏览器本机，符合本地隐私优先。
3. **本地规则引擎不等同于语义判错**：它擅长核对必答要点覆盖、结构、口语与证据，不能可靠识别所有事实性错误；需要更强内容判断时启用模型接口。
4. **自定义题没有内置要点清单**：本地引擎按结构/表达/证据评估；配置模型接口后可做更完整的内容点评。
5. **V1/V2 项未提前实现**：趋势曲线、知识覆盖地图、JD 定制、面经拆题、周报、限时压力模式、英文模式等按路线图保留。
