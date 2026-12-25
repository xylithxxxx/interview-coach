# 开发交接与迭代上下文

> 最后更新：2026-12-25
> 对应产品文档：`docs/PRD-v1.1.md`
> 当前版本：`0.1.0`（MVP 可运行）

## 1. 一页快照

**产品**：面试教练 —— 每天陪你练面试表达的 AI 教练。用户开口作答，系统像面试官一样提问与追问；交卷后才评分、给证据、诊断和下一步动作。

**当前进度**：PRD v1.1 的 8 条 MVP 上线标准均有实现与验证记录，完整「设置 → 面试 → 追问 → 交卷 → 单题点评 → 整场总评 → 重练对比 → 历史/导出」已跑通。

**运行形态**：
- 浏览器端：React SPA + PWA；离线仍可练习、评分、存档。
- 本机服务：Node 原生 HTTP，负责生产静态托管、`/api/sync` 跨设备同步、`/api/evaluate` 模型代理。
- 默认无外部依赖即可使用：本地规则引擎；配置 OpenAI 兼容接口后获得更强的模型内容诊断。

**最近验证**：`npm run check` 通过。
- TypeScript 严格检查通过。
- Vitest：10 个测试文件、43 个测试通过（新增 `useSpeechRecognition.test.ts` 等 14 个用例）。
- Vite 生产构建 + PWA 预缓存生成通过。
- 浏览器验证（2026-12-25，Chrome 159 + `say` 合成中文语音 + `--no-sandbox` 假麦克风，已确认音频非静音）：端侧识别只触发 `speechstart`、不派发 `result` → 4s 后自动切云端 → 仍无字幕 → 停止并提示「端侧识别和云端识别都试过了…录音已保留…」；独立自检页 `/speech-check.html`。

**交接快照时的仓库状态**：仓库尚无 Git 提交，当前文件均为未提交状态。若后续已建立提交，以 Git 历史为准。

## 2. 方案设计

### 2.1 设计目标与取舍

| 需求 | 设计选择 | 理由 |
|---|---|---|
| 本地优先、免费 | 核心逻辑全部在浏览器；Node 服务只做同步与模型代理 | 不依赖云端数据库或账号；本机可直接运行 |
| 离线可练可评 | 本地规则引擎 + PWA 预缓存 | 断网仍能完成整场并生成点评 |
| 另一台设备看同一份历史 | 可选的本地同步服务 + JSON 文件存储 | 不引入外部数据库，局域网即可用 |
| AI 点评质量 | 可配置 OpenAI 兼容接口 | 保留本地兜底，避免供应商锁定 |
| 分数前后可比 | 固定四轨 v1.0 + 会话内保存题目快照 + 输入签名缓存 | 标准与 rubric 不随历史会话漂移 |
| 证据可回放 | 所有判断走 `EvidenceRef`；转写切句并估算时间戳；录音本地存 Blob | 避免编造原话，点击可定位/播放 |
| 数据可带走 | 单场 Markdown、全量 JSON 备份（不含 API Key） | 用户拥有自己的练习记录 |

### 2.2 分层结构

```text
React Pages / Components
        │
        ├─ Hooks：语音识别 / MediaRecorder / TTS / IndexedDB 音频 URL
        ├─ Zustand appStore：会话状态 + 本地持久化 + 同步调度
        ├─ lib：会话工厂 / 评估 / 追问 / 总评 / 对比 / 备份 / Markdown
        └─ localStorage + IndexedDB
                         │
                         ▼
               Node server (server/index.mjs)
                 ├─ 静态托管 dist + SPA fallback
                 ├─ /api/sync      ←→ data/db.json
                 └─ /api/evaluate  → OpenAI-compatible provider
```

### 2.3 页面与路由

| 路由 | 页面 | 职责 |
|---|---|---|
| `/` | `HomePage` | 今日状态、新建练习配置、继续草稿、最近记录、重练最弱一题入口 |
| `/interview/:sessionId` | `InterviewPage` | 逐题提问、听题、作答/重录、追问、暂存退出、交卷门槛 |
| `/review/:sessionId` | `ReviewPage` | 整场总评、弱点、推荐、单题报告、证据回放、转写修正、重练、导出/删除 |
| `/history` | `HistoryPage` | 时间线、搜索、状态/分数筛选、续练、删除 |
| `/settings` | `SettingsPage` | 练习偏好、录音开关、引擎/模型配置、备份导入导出、清空数据、折叠评分说明 |

### 2.4 核心数据流

#### 开始练习
`HomePage` → `createSession()`（`src/lib/sessionFactory.ts`）→ `appStore.saveSession()` → localStorage + 600ms 防抖同步 → 跳转 `/interview/:id`。

- 系统出题：按能力域筛题、随机抽题，写入 `PracticeSession.items[].question` 快照。
- 自定义题：解析多行/编号/多问号文本，生成无内置要点的 `InterviewQuestion`。
- 重练：`createRetrySession()` 克隆原题，带 `retryContext`，1 题，沿用原追问上限。
- 推荐题：`createQuestionPractice()` 生成 1 题专项练习。

#### 作答与追问
`AnswerComposer`（`src/components/AnswerComposer.tsx`）管理两种输入：

- 语音：`useSpeechRecognition` + `useMediaRecorder` 并行；识别端侧优先（Chrome 139+ `processLocally`，语言包首次按需下载），云端兜底，失败最多重试 1 次后停止并给出可操作文案；计时器来自组件内部；停止后语音 Blob 与转写可回看修改，再提交。策略纯函数在 `src/lib/speechRecognition.ts`。
- 文字：`durationMs = 0, durationEstimated = true`，口语数据后续按估算语速统计。
- 录音只有 `settings.retainAudio = true` 且 `putAudio()` 成功时才带 `audioId`。

主答提交后：
- `InterviewPage` 调用 `pickNextFollowUp(question, mainTranscript, followUps, { remainingBudget, remainingQuestionLimit })`。
- 如果有待追问，写 `SessionItem.pendingFollowUp`，停留当前题并展示追问；刷新可恢复。
- 回答追问后记录 `FollowUpAttempt`；若已达上限/预算或没有缺失点则结束本题；跳过会写 `skipped: true` 并直接进入下一题。
- 题目全部有主答且无 `pendingFollowUp` 后出现 `SubmitGate`；此时才允许交卷。

#### 交卷评估
`SubmitGate` → `evaluateSession(session, settings)`（`src/lib/sessionEvaluation.ts`）：

1. 为每个 item 生成 `inputSignature = hash(questionId + 主答转写 + 时长 + 追问转写/跳过 + 引擎配置)`。
2. 若 `item.evaluation.inputSignature` 已等于目标签名，直接复用，不重新算/不重复调模型。
3. 否则先跑 `evaluateAnswerLocally()` 得到基线。
4. 若配置了 OpenAI 兼容接口，再调用 `evaluateAnswerWithAI()` 并用校验后的模型结果合并覆盖。
5. 全部 item 完成后调用 `buildOverallReview()`，写入 `overallReview` 与 `status = completed`。

#### 报告、证据与重放
- `QuestionReport` 渲染：总分、一句话结论、开头 30 秒、四轨分与证据、关键失分点、表达诊断、口语速览、术语/知识点、肯定、骨架、动作、追问复盘。
- 任何证据点击 → `ReviewPage.handleEvidence()` → `TranscriptPanel` 滚动至「原话与录音」并按引文/时间戳高亮；有录音时 `audio.currentTime = timestamp / 1000` 并播放。
- `useAudioUrls` 从 IndexedDB 取 Blob 并生成本地 Object URL；卸载时释放 URL。
- 主答/追问均可在 `TranscriptPanel` 中「修正转写」；保存后调用 `updateMainTranscript` / `updateFollowUpTranscript` 再重评，签名变化导致适当重算，未变 item 复用旧评估。

#### 同题重练对比
- `ReviewPage` / `HomePage` 调用 `createRetrySession()`。
- 报告页通过 `getItemComparison(sessions, session, itemId)` 搜索 `startedAt < 当前` 的最近一次已完成同题作答。
- `compareWithPrevious()` 产生总分差、四轨分差、口头禅/语速/时长差与改善项。

#### 同步与删除
- 保存/删除后：写 localStorage → 600ms 防抖 → `POST /api/sync` 发送 `{ sessions, deletions }`。
- 客户端 `mergeSnapshots()` 与服务端 `mergeSync()` 使用同一规则：
  - 会话按 `updatedAt` 取新；
  - 墓碑时间戳取最大；
  - `墓碑 >= session.updatedAt` 删除会话；更新的会话可清除旧墓碑。
- 初始化时先读本机并立即渲染，再后台同步；离线时显示「本机模式」。
- 删除单场/清空数据同时清理本机音频 Blob。

### 2.5 评估引擎细节

#### 本地规则引擎（默认、离线）
实现：`src/lib/evaluator.ts` + `src/lib/speechMetrics.ts`。

- 必答要点按 `importance` 加权：讲对 1、没讲透 0.45、追问补上 0.5、漏掉 0、讲错 -0.2。
- 结构看：第 1 句结论、层次标记、连接词、篇幅、重复句。
- 清晰度看：口头禅密度（呃/嗯/然后/就是/那个）、句均长度、语速异常、重复。
- 亮点看：数字/百分比、例子、个人动作、结果、复盘/边界。
- 总分 = `Σ(分轨 / 5 × 权重)`，权重 40 / 25 / 20 / 15，1 位小数。
- 术语命中来自要点关键词（支持 `|` 同义词和正则，如 `O\(1\)`、`type.*module`），可点击回跳；追问补上的术语标「追问」。
- 缺失要点的证据用明确占位 `（全段未提及）`，不伪造原话。

#### 模型引擎（可选）
实现：`src/lib/aiEvaluator.ts` + `server/index.mjs`。

- 请求：前端 → `POST /api/evaluate` → 服务端转发 `<Base URL>/chat/completions`。
- 模型返回 JSON 被严格清洗：
  - 状态仅接受 `correct / partial / missing / wrong / follow_up`；
  - 分数 clamp 到 0–5；
  - 引用必须在真实转写中可找到，否则丢弃并回退基线证据；
  - 失分点 ≤3、表达诊断 ≤4、下一步 ≤3、肯定 1–2 条、summary ≤30 字；
  - 失败/超时（50s）/非法 JSON 自动回退本地并写 `engineNote`。
- API Key 只存在当前浏览器 localStorage 与当次请求体，不存服务端、不进备份。

## 3. 当前进展（已完成）

| 模块 | 状态 | 主要文件 |
|---|---|---|
| Web 前端种子题库（10 域 / 36 题 / 必答要点 / 骨架 / 追问） | ✅ | `src/data/questionBank.ts`、`domains.ts` |
| 会话创建/随机抽题/自定义题/重练/推荐题 | ✅ | `src/lib/sessionFactory.ts` |
| 首页练习配置与继续草稿 | ✅ | `src/pages/HomePage.tsx` |
| 逐题面试、听题、录音、实时字幕、重录、文字退路 | ✅ | `InterviewPage`、`AnswerComposer`、hooks |
| 追问策略与双层上限 | ✅ | `src/lib/followUp.ts`、`InterviewPage` |
| 交卷门槛与评估流程 | ✅ | `InterviewPage`、`src/lib/sessionEvaluation.ts` |
| 单题点评卡全部固定区块 | ✅ | `src/lib/evaluator.ts`、`QuestionReport.tsx` |
| 开头 30 秒 / 口语速览 / 术语命中 | ✅ | evaluator + `QuestionReport` |
| 整场总评、共性问题、知识覆盖、推荐题 | ✅ | `src/lib/overallReview.ts`、`ReviewPage` |
| 最弱题重练 + 同题四轨/口语对比 | ✅ | `ReviewPage`、`sessionFactory`、`history.ts` |
| 证据点击回跳 + 高亮 + 录音 seek/play | ✅ | `TranscriptPanel.tsx`、`useAudioUrls.ts` |
| 主答/追问转写修正与重评 | ✅ | `TranscriptPanel`、`ReviewPage`、`sessionEvaluation` |
| 历史搜索/筛选/续练/删除 | ✅ | `HistoryPage.tsx`、`appStore` |
| Markdown 报告导出 | ✅ | `src/lib/markdown.ts` |
| 全量 JSON 备份/合并导入/清空 | ✅ | `src/lib/backup.ts`、`SettingsPage` |
| AI 兼容接口 + 校验 + 本地回退 | ✅ | `aiEvaluator.ts`、`server/index.mjs` |
| 本机优先存储 + IndexedDB 录音 | ✅ | `storage.ts`、`audioStore.ts` |
| 跨设备同步与删除墓碑 | ✅ | `sync.ts`、`appStore`、`server/index.mjs` |
| PWA 离线缓存 | ✅ | `vite.config.ts`、`vite-plugin-pwa` |
| 评分标准折叠说明与设置页 | ✅ | `SettingsPage.tsx` |
| 单元测试 22 项 | ✅ | `src/test/*.test.ts` |

## 4. 关键决策记录（ADR 摘要）

### D1：本地优先 SPA + 轻量 Node 服务
- **决策**：核心练习与评分在浏览器；Node 只提供静态托管、同步与模型代理。
- **原因**：满足本地、免费、离线；避免数据库/账号运维。
- **代价**：同步为最后写入胜出，服务端为单 JSON 文件，不适合多人高并发。

### D2：本地规则引擎与模型引擎双轨
- **决策**：本地引擎为必选基线，模型接口是可选增强。
- **原因**：离线可用 + 确定性稳定；同时保留 AI 的诊断质量上限。
- **代价**：本地引擎无法可靠识别所有事实错误；需要真实模型抽样验收。

### D3：会话保存题目快照
- **决策**：`PracticeSession.items[].question` 存完整题目 rubric，而非只存 questionId。
- **原因**：后续题库调整不会改变历史报告；满足“标准冻结、长期可比”。

### D4：追问规则对 PRD 冲突的落地解释
- PRD 同时有“每题可设 0/1/2 次”与“答了追问就收，不再二追”。
- **实现**：按配置上限执行；每次回答后若关键点已补齐、用户跳过或预算耗尽就立即收题；只有上限为 2 且还有别的缺失要点才会问第二个不同要点；整场总追问永不超过题数。
- 该决策记录在 `docs/ARCHITECTURE.md` 第 3 节，后续若产品确认只允许 1 次，应改 `pickNextFollowUp` + 测试并更新 UI 选项。

### D5：同输入复用评估（inputSignature）
- **决策**：`evaluateSession` 用输入 + 引擎配置签名缓存评估。
- **原因**：保证重复重评不漂分；避免重复扣模型费用。
- **边界**：换设备/清缓存后模型模式仍可能受供应商方差影响。

### D6：录音只存本机
- **决策**：录音 Blob 仅存 IndexedDB，不随 `/api/sync` 上传。
- **原因**：隐私、体积与实现复杂度。
- **影响**：另一台设备能看到文字与点评，但听不到录音；如产品要求跨设备回听，需要设计音频上传、鉴权、清理与配额。

### D7：同步无鉴权
- **决策**：同步服务只适合可信本机/局域网。
- **原因**：当前仅服务作者本人；先跑通闭环。
- **风险**：不能裸露公网；进入多用户前必须加鉴权与 HTTPS。

## 5. 数据契约与持久化位置

- 类型定义：`src/types.ts`。修改会同时影响评估、报告、同步与备份；若破坏兼容性，需要加版本迁移。
- localStorage：
  - `interview-coach:v1:db`：`{ sessions: PracticeSession[], deletions: Record<sessionId, timestamp> }`
  - `interview-coach:v1:settings`：`{ retainAudio, defaultFollowUpLimit, ai: { provider, baseUrl, model, apiKey } }`
- IndexedDB：
  - DB `interview-coach-audio`，store `audio`，key 为 `audioId`，value 为 `Blob`。
- 服务端：
  - `data/db.json`：`{ sessions: Record<id, { session, updatedAt }>, deletions: Record<id, timestamp> }`；已 gitignore。
  - `POST /api/sync` 请求/响应均包含 `{ sessions, deletions }`。
  - `POST /api/evaluate` 请求 `{ config, messages }`，响应 `{ content }` 或 `{ error }`。

## 6. 验证现状

### 已自动化
`npm run check`：
- `npm run typecheck`：通过。
- `npm test`：10 个文件、43 个测试通过：
  - `questionBank.test.ts`：域覆盖、题目完整性、追问长度
  - `evaluator.test.ts`：高分确定性、弱答案、追问半对、自定义题
  - `speechMetrics.test.ts`：分词、口头禅、正则关键词、`__proto__` 回归
  - `followUp.test.ts`：缺失点选择、上限、不知道、跳过、去重
  - `overallReview.test.ts`：总评聚合、最弱题、推荐、对比
  - `sessionEvaluation.test.ts`：输入签名复用、转写变更失效
  - `sync.test.ts`：时间戳合并、墓碑、防复活
  - `backup.test.ts`：API Key 脱敏、格式校验
  - `speechRecognition.test.ts`：端侧/云端选择、错误决策（network 只重试一次）、失败文案、转写累积（interim→final、onend 提交）、静默引擎决策
  - `useSpeechRecognition.test.ts`（jsdom + @testing-library/react）：驱动 hook 的完整事件链——只拿到 interim 后 stop()+onend 仍有文本、会话提前结束后继续拼接、端侧无字幕自动切云端、两个引擎都无字幕时停止并给文案
- `npm run build`：通过，生成 PWA。
- 提交门禁：`.githooks/pre-commit` 自动跑 `npm run check`；`.githooks/commit-msg` 校验 `<type>(<scope>): 摘要`。`npm install` 的 `prepare` 自动设置 `core.hooksPath`。

### 已通过浏览器验证（当时为临时脚本，未入库）
- 首页 → 选域 → 3 题主答/追问 → 交卷 → 报告；
- 报告关键区块存在、证据点击高亮；
- 主答和追问转写修正后重评；
- Markdown 导出；
- 重练最弱一题与同题对比；
- 录音（使用合成 MediaStream）写入、刷新后仍能生成音频 URL；
- 模拟 OpenAI 兼容接口：`AI 诊断`、AI 摘要/评语/动作正确渲染；
- 新浏览器上下文从同步服务拉取已有历史；
- PWA 断网重载首页/本机模式；
- 390px 移动视口无横向溢出。
- 语音识别（2026-12-24，Chrome 159 合成麦克风 + ego Chrome 158）：首次「开始说」自动下载端侧语言包（约 27s）→ 切「本地识别」；刷新后直接端侧；注入 `network` 错误 → 2 次 `start()`（1 次重试）后停止并显示「云端语音识别连不上…录音已保留…」；`downloadable` + `install()` 失败时显示「下载本地语音识别语言包」按钮与失败文案。
- **注意**：这些脚本已清理，仓库里没有可持续运行的 Playwright 用例；这是技术债。

## 7. 已知问题、风险与技术债

| 优先级 | 问题 | 影响 | 建议 |
|---|---|---|---|
| P1 | 同步服务无鉴权/HTTPS | 不能暴露公网 | 上线多人前加认证、HTTPS、限流；或明确只本机使用 |
| P1 | **未解决**：语音识别拿不到文字 — Chrome 159 端侧识别只触发 `speechstart`、不派发 `result`（SODA 已识别但不回传）；云端被网络阻断。详见 [`docs/ISSUE-2026-12-25-speech-transcript-empty.md`](ISSUE-2026-12-25-speech-transcript-empty.md) | 语音作答无字幕，只能手改文字；文字作答不受影响 | 应用层已缓解（静默看门狗 + 引擎互切 + 明确文案）；下一步候选：A OpenAI 兼容 `/audio/transcriptions` 代理 / B WASM Whisper / C 换 Edge；或换网络/Chrome 版本复测端侧 |
| P1 | 真实模型供应商未做稳定性抽样 | AI 模式分数可能波动 | 固定 rubric + 同输入缓存已有；补 3 家兼容接口重复评估抽样 |
| P2 | 无入库 E2E | 关键流程回归靠手测 | 新增 Playwright 测试，覆盖 3 题流程、录音、重练对比、同步 |
| P2 | 多标签页状态不自动互推 | 两个标签同时打开时，一边保存另一边不即时刷新 | 增加 `storage`/`BroadcastChannel` 监听后合并状态 |
| P2 | 录音不跨设备 | 另一台设备只有文字报告 | 若产品要求，增加音频对象存储与鉴权 |
| P2 | 同步服务单 JSON 文件 | 高并发或大文件可能竞争 | 当前单人足够；扩展时换 SQLite/服务端 DB |
| P2 | 本地引擎语义判断有限 | 可能无法发现事实错误 | 对内容正确性高要求场景引导配置模型 |
| P3 | 自定义题无内置要点 | 自定义题只按结构/表达/证据评估 | 未来支持粘贴要点或 AI 自动拆要点 |
| P3 | 首次离线前必须至少在线加载一次 | PWA 预缓存需要首次访问 | 在 UI/README 说明；可加“已离线可用”提示 |

## 8. Bug 定位速查

| 现象 | 先查 |
|---|---|
| 报告页白屏/React #31 | 新字段是否为对象渲染到 JSX；特别是术语标签 `termDisplayLabel` 是否用 `hasOwnProperty`；先 `npm run dev` 看堆栈 |
| 点开始说没反应/仍显示开始页 | `AnswerComposer.startListening` 是否 `setMode('speech')`；`speechStarted`；`useSpeechRecognition` 是否支持 |
| 实时字幕提示「浏览器默认的云端语音识别连不上」 | Chrome 默认识别走 Google 云端；看 `SpeechRecognition.available({langs:['zh-CN'],processLocally:true})` 是否 `available`/`downloadable`；能否点到「下载本地语音识别语言包」；`inspect` `useSpeechRecognition` 的 `engine` 状态 |
| 录音成功但转写完是空的 | 先看 `useSpeechRecognition`：`onend` 是否调了 `commitSpeechTranscript()`（临时字幕是否并入 finalText）；再看 `engine` 是不是 `local`、有没有 `speechstart` 却没 `result`（Chrome 159 端侧静默）；`window` 里 `SpeechRecognition.available({langs:['zh-CN'],processLocally:true})` 的值 |
| 录音丢/重录后出现旧音频 | `useMediaRecorder.discardRef`、`reset()`、`onstop` 顺序 |
| 录音刷新后消失 | `settings.retainAudio`、`putAudio` 是否成功、`audioId` 是否写入 attempt、`useAudioUrls` 是否取到 Blob |
| 追问超限/重复追问 | `pickNextFollowUp` 的 `remainingBudget`、`remainingQuestionLimit`、`askedIds`、`skipped` |
| 重评后分数变化 | `buildSignatures` 是否包含意外可变字段；是否换了模型/引擎或改了转写 |
| 删除后又出现 | `mergeSync` / `mergeSnapshots` 的墓碑时间比较、`updatedAt` 是否在删除后又被写 |
| 另一设备看不到记录 | 服务是否监听 `0.0.0.0`、设备是否在同一 LAN、端口 8787 是否可达、`/api/health` |
| 模型不生效 | 设置是否保存、`baseUrl` 是否以 http(s) 开头、`/api/evaluate` 是否可达、`engineNote` 是否提示回退 |
| PWA 仍加载旧版本 | `vite-plugin-pwa` autoUpdate、清理 Service Worker 缓存后重测；生产资产 hash 是否更新 |

## 9. 下一迭代建议

### 先做（稳定性/交付）
0. **未解决的语音识别问题**（见 `docs/ISSUE-2026-12-25-speech-transcript-empty.md`）：Chrome 159 端侧不派发 `result`、云端被阻断；需选定后端方案（OpenAI 兼容 transcription 代理 / WASM Whisper / 换浏览器）。
1. 加可入库的 Playwright E2E（3 题流程 + 追问 + 报告 + 转写修正 + 重练对比 + 录音 mock）。
2. 多标签页同步（`storage` 事件或 BroadcastChannel）。
3. 真机语音回归：Chrome/Edge/Safari、权限拒绝、无语音识别、长时间录音；端侧识别真人录音抽样（目前只有合成流与注入错误验证）。
4. 真实模型供应商稳定性抽样，必要时给 AI 轨分数加更严格校验/校准。
5. 若要公开访问：同步鉴权 + HTTPS + 备份/恢复策略。

### 再进入 V1 产品功能（按 PRD）
- 四轨/总分趋势曲线、同题连练曲线；
- 知识覆盖地图、错题本、薄弱点排行；
- JD 定制出题、项目深挖题、专项训练包、难度档、追问地图；
- 面经导入拆题、全文检索筛选、周报。

## 10. 迭代完成时请更新

- `docs/CHANGELOG.md`：新增条目。
- 本文件：快照日期、进度表、已知问题、下一步。
- `docs/ARCHITECTURE.md`：如果改数据契约/评分/同步/AI 合并。
- `docs/MVP-ACCEPTANCE.md`：如果补上或改变上线标准状态。
- `AGENTS.md`：如果新增了新的红线/踩坑/入口。

## 11. 故障复盘（AI 迭代防复发）

> 记录「当时被怀疑但其实不是」的错误假设，避免下次重复走弯路。

### 2026-12-24 · 录音成功但实时字幕报「浏览器语音识别服务暂时不可用」

- **现象**：点「开始说」后录音正常，字幕区始终为空，提示「浏览器的语音识别服务暂时不可用，已保留录音，可直接修改文字。」
- **当时被怀疑、实际都不是的假设**：麦克风权限不足；CORS / 跨域；http 页面不能请求 https（混合内容）；浏览器不支持 zh-CN；浏览器版本太旧。
- **根因**：Chrome 的 Web Speech API 默认把音频上传到 Google 云端识别（`www.google.com/speech-api`），被当前网络重置 → `event.error === 'network'`。录音走 `MediaRecorder`（本地）所以成功；旧 `useSpeechRecognition` 的 `network` 分支没有停止监听，`onend` 后 160ms 再次 `start()`，形成无限重试。
- **证据（可复现）**：
  - 终端里 `curl https://www.bing.com` → 302；`curl https://www.google.com/speech-api/v2/recognize` → `Connection reset by peer` / SSL connect error。命令行不存在 CORS/同源/安全上下文，仍失败 → 网络层阻断。
  - DevTools：新 profile 下 `available({ langs: ['zh-CN'], processLocally: true })` 返回 `downloadable`；在用户手势里 `install()` 约 27s 后变 `available`；随后 `processLocally = true` 的 `start()` 能触发 `start → audiostart`。
  - `localhost` 是安全上下文；能开始录音本身已证明权限与 secure context 正常（若是不安全来源，录音会先失败）。
- **修复**：见 `docs/CHANGELOG.md` 2026-12-24 条目 —— 端侧优先（`available` 直接用；`downloadable` 在点击手势里 `install()`）、云端 `network` 最多重试 1 次即停、明确文案 + 「下载本地语音识别语言包」按钮、不再无限重启。
- **下次排查顺序**：`onerror` 的 `event.error` → `SpeechRecognition.available()` → 终端 curl 外部探测 → 再怀疑应用代码。不要先怀疑 CORS / 协议 / 权限。
- **相关代码 / 测试**：`src/lib/speechRecognition.ts`、`src/hooks/useSpeechRecognition.ts`、`src/test/speechRecognition.test.ts`、`docs/ARCHITECTURE.md` §3「语音识别策略」、`AGENTS.md` 踩坑 #8。
- **尚未验证的边界**：真人说话的端侧识别准确率；Safari / Firefox 无端侧识别时的体验（它们没有 `available()/install()`，目前走云端→文字兜底）。

### 2026-12-25 · 录音成功但「回看转写」是空的

- **现象**：点「开始说」→ 录音成功（有音频、有计时），字幕区一直是空的；点「答完了」后转写 textarea 也是空的。用户侧反馈「语音识别应该是浏览器加载的（端侧语言包）做的，但录音成功后没有文本」。
- **先查了什么**：`npm test` 里只有 `speechRecognition.test.ts` 的纯策略函数（chooseSpeechEngine / decideSpeechError / 文案），**没有**覆盖「result 事件 → finalText」的测试；12-24 的浏览器验证只确认了 `start → audiostart`（合成麦克风没有语音内容），没验证过真出字。
- **独立能力自检（不加载应用代码）**：`http://localhost:5173/speech-check.html`（`public/speech-check.html`，构建后同样在 `/speech-check.html`）——裸 `SpeechRecognition`，可查 `available()`/`install()`、切换端侧/云端、看 `start/audiostart/speechstart/result/error/end` 事件时间线。复现脚本同款思路：`say -v Tingting -o /tmp/answer-zh.aiff "…" && afconvert -f WAVE -d LEI16@16000 -c 1 … /tmp/answer-zh.wav`，Chrome 159 带 `--no-sandbox --use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=/tmp/answer-zh.wav`。
- **踩到的坑：第一版假麦克风其实是静音**：没加 `--no-sandbox` 时 Chrome 音频服务读不到 `/tmp/answer-zh.wav`，stderr 有 `ERROR:media/audio/simple_sources.cc:35] Failed to read /tmp/answer-zh.wav as input to the fake device. Try disabling the sandbox with --no-sandbox.`，识别器拿到的是全 0。用 `getUserMedia` + `AudioContext` 抓假麦克风算 RMS（0 vs 0.147）才发现；加 `--no-sandbox` 后抓到的包络与源文件相关 r≈0.77，确认喂进去的就是那段 TTS。**以后做假麦克风验证：① 必须加 `--no-sandbox`；② 先用 RMS / 包络相关性确认音频真的在流。**
- **两层根因**（修好假麦克风、用真实音频重测后都仍然成立）：
  1. 应用层：`useSpeechRecognition.onresult` 只认 `isFinal`，`stop()` 和 `onend` 都会 `setInterimText('')` → 浏览器把最后一句话留在 interim、不补 final 时，文字被直接丢掉。
  2. 浏览器层：Chrome 159.0.8154.113 端侧识别（`processLocally=true`）`start → audiostart → speechstart` 全正常，`--enable-logging=stderr` 里 SODA 日志有 `TerseProcessor HasRecognitionEvent With Final`，但页面 **15s / 30s 内从来没收到 `result`**。`continuous`/`interimResults` 四种组合、`zh-CN`/`en-US`、`quality=command`（默认）都一样；`dictation`/`conversation` 的 `available()` 是 `unavailable`（dictation 走 Small Expert Model、conversation 走 Gemini Nano，还带开关/语言限制）。云端（`processLocally=false`）20s 内既无 `result` 也无 `error`（连接被网络阻断后挂住）。对照：Edge 云端能派发 25 个 `result`（事件监听方式没问题）。
- **修复**：见 `docs/CHANGELOG.md` 2026-12-25 条目 —— `commitSpeechTranscript()` 在 `onend` 提交临时字幕；`speechstart` 后 4s 无 `result` 的静默看门狗 `decideSilentEngine()` 在端侧/云端之间互切一次，两边都没字时停下并说清楚；`useSpeechRecognition.test.ts` 用假 `SpeechRecognition` 驱动 hook 补回归测试。
- **下次排查顺序**：先开 `/speech-check.html`（或 `addEventListener('result'|'error'|'speechstart'|'end')` 打点）→ 确认假麦克风 RMS 非 0 → `--enable-logging=stderr --vmodule=speech*=3` 看 SODA 日志 → 再判断是浏览器层还是应用层。
- **相关代码 / 测试**：`src/lib/speechRecognition.ts`（`applySpeechResult` / `commitSpeechTranscript` / `decideSilentEngine`）、`src/hooks/useSpeechRecognition.ts`、`src/test/speechRecognition.test.ts`、`src/test/useSpeechRecognition.test.ts`、`public/speech-check.html`。
- **尚未验证的边界**：能真的出字的引擎上（云端可达 / 端侧正常的 Chrome）整条链路；真人录音的端侧识别；Chrome 159 端侧 `result` 不派发是不是版本回归（未找到对应 issue）。
