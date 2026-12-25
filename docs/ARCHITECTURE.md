# 技术架构

> 维护入口：先读 `AGENTS.md` 与 `docs/DEV-HANDOFF.md`；变更历史见 `docs/CHANGELOG.md`。

## 1. 总览

```text
Browser (React SPA + PWA)
 ├─ UI / routing
 ├─ interview capture ── Web Speech API（端侧优先，云端兜底）/ MediaRecorder / SpeechSynthesis
 ├─ evaluator ────────── local rule engine (offline)
 │                       └─ optional POST /api/evaluate → OpenAI-compatible provider
 ├─ persistence
 │   ├─ localStorage：sessions + settings + tombstones
 │   └─ IndexedDB：audio Blob（本机）
 └─ sync ─────────────── POST /api/sync
                              │
Node HTTP server ─────────────┘
 ├─ /api/sync       JSON 文件原子写入 + 时间戳/墓碑合并
 ├─ /api/evaluate   OpenAI-compatible Chat Completions 代理（50s 超时）
 └─ static          dist + SPA fallback + 缓存头
```

## 2. 领域模型

核心类型在 `src/types.ts`：

- `InterviewQuestion`：题干、能力域、类型、必答要点 `KeyPoint[]`、骨架。
- `PracticeSession`：一场练习，含固定配置快照与 `SessionItem[]`。
- `SessionItem`：题目快照、主答、追问列表、待回答追问、单题 `Evaluation`。
- `Evaluation`：四轨评分、开头 30 秒、失分点、表达诊断、口语速览、知识点核对、术语命中、肯定/动作、追问复盘、`inputSignature`。
- `OverallReview`：整场均分、共性问题、知识覆盖、最弱题、推荐题。

题目数据在 `src/data/questionBank.ts`，每道题 3–4 个必答要点（全部 36 题），能力域元数据在 `src/data/domains.ts`。每题的关键词支持正则表达式写法（如 `O\\(1\\)`、`type.*module|type`），既服务本地评估，也会进入模型 rubric。

## 3. 练习流程

1. `createSessionFromConfig()` 选题并生成会话快照，写入 Zustand + localStorage。
2. `InterviewPage` 以“第一个未主答或有待处理追问的 item”作为当前题；刷新后可恢复。
3. `AnswerComposer`：
   - 语音模式：计时器 + Web Speech Recognition + MediaRecorder 并行；
   - 停止后将录音 Blob、时长与转写交给页面；
   - 文字模式：直接填写，时长标记为估算。

#### 语音识别策略（`src/lib/speechRecognition.ts` + `src/hooks/useSpeechRecognition.ts`）

- 引擎优先级：Chrome 139+ 端侧识别（`processLocally` + `SpeechRecognition.available()/install()`）→ 浏览器默认（Chrome 为 Google 云端）→ 文字兜底。
- 挂载时探测 `available({ langs:['zh-CN'], processLocally:true })`：`available` 直接用端侧；`downloadable/downloading` 在用户点击「开始说」的手势里后台 `install()`，完成后自动切端侧；无此 API 时等同 `null`。
- 错误决策（纯函数 `decideSpeechError`）：
  - `no-speech` / `aborted` → 忽略，`onend` 后按 160ms 重启（连续收音）；
  - 云端 `network` → 端侧已就绪且没被判静默 → `switch-to-local`；否则退避 800ms 重试 1 次，之后 `stop`（不再无限重启）；
  - 端侧 `language-not-supported` 或 `network` → `switch-to-cloud`（每轮最多一次，不来回切）；
  - `not-allowed` / `service-not-allowed` → 权限文案；`audio-capture` → 麦克风占用文案；其它 → 通用文案。
- 转写累积（纯函数 `applySpeechResult` / `commitSpeechTranscript`，`SpeechTranscript = { finalText, interimText }`）：
  - `onresult`：`isFinal` 片段追加进 `finalText`，非 final 整段替换 `interimText`（按 `resultIndex` 合并）；
  - `onend` / `stop()` 收尾：调用 `commitSpeechTranscript()` 把还没 final 的 `interimText` 并入 `finalText`（Chrome 常在会话结束时不补 final，否则最后一句话会丢）；只有 `reset()` 才清空。
- 静默看门狗（`SPEECH_SILENT_TIMEOUT_MS = 4000`，纯函数 `decideSilentEngine`）：
  - `speechstart` 后 4s 仍无任何 `result` → 认为该引擎没在出字幕，本轮标记为 tried 并 `abort()` 换另一个引擎重来（端侧 ↔ 云端各给一次机会，不来回切），UI 用 `notice` 非错误提示说明；
  - 两个引擎都试过仍无字幕 → 停止并给 `describeSpeechFailure('silent')` 文案（「端侧识别和云端识别都试过了…录音已保留…」）；`network` 停止时若端侧也已经试过，同样用 `silent` 文案；
  - 背景：Chrome 159 端侧识别（`processLocally=true`）会 `start → audiostart → speechstart` 但不派发 `result`（SODA 日志已产出 final）。
- `start()` 抛错（上一轮未收尾）→ 最多 5 次延时重启；拿到 `onresult` 后清空 `network` 重试计数。
- Chrome 139+ 的 `SpeechRecognition` 还有 `quality`（`command` 默认 / `dictation` / `conversation`，先用 `available({quality})` 查）。实测 Chrome 159 只有 `command` 可用（`dictation` 走 Small Expert Model、`conversation` 走 Gemini Nano，均 `unavailable`）；应用没有设置 `quality`，即默认 `command`。
- 独立能力自检页：`public/speech-check.html`（`/speech-check.html`）——不加载应用代码，裸 `SpeechRecognition` + 事件时间线，用来区分「浏览器识别能力不行」还是「应用封装有问题」。
4. 主答提交时调用 `pickNextFollowUp()`：
   - 仅在主答存在 `missing` 必答要点时追问；
   - 跳过明确回答“不知道/没想好”的作答；
   - 排序按要点重要度，排除已问要点；
   - 约束：`remainingBudget = 题数 - 已用追问数`，`remainingQuestionLimit = 每题上限 - 本题已问数`。
5. 全部主答完成且无待处理追问后出现交卷页，交卷才运行评估（遵循“面试阶段只问不评”）。

### 追问规则实现说明

PRD 同时写了“每题可设 0/1/2 次”与“答了追问后立即结束、不再二追”。实现取更明确的可配置边界：

- `followUpLimit` 为 0/1/2 时生效；
- 每次回答后重新检查：若关键点已覆盖、用户跳过或已达预算，立即结束；
- 若上限为 2 且仍有其他未覆盖必答要点，才会问第二个不同要点；
- 整场总追问数永不超过 `questionCount`。

## 4. 本地评估引擎

入口：`evaluateAnswerLocally(question, main, followUps)`。

### 4.1 证据先行

- 先把主答、追问转写切成句子，并按字符位置估算时间戳；
- `findEvidenceByKeywords` / `findEvidenceByFiller` / `findEvidenceByPattern` 只从实际转写中选原句；
- 漏答要点时使用明确占位 `（全段未提及）`，不编造引用。

### 4.2 四轨评分

| 分轨 | 计算要点 |
|---|---|
| 内容 | 必答要点按重要度加权：讲对 1、没讲透 0.45、追问补上 0.5、漏掉 0；再考虑长度与机制词 |
| 结构 | 第一句是否给结论、层次标记数量、因果/对比连接词、篇幅、重复句比例 |
| 清晰度 | 口头禅密度、句均长度、时长估算/实际、语速异常、重复句 |
| 亮点 | 数字/百分比、例子、个人动作、结果/复盘、边界/取舍 |

总分：`Σ(分轨分 / 5 × 权重)`，权重 40/25/20/15，结果保留 1 位小数。

### 4.3 稳定性

- 本地引擎对相同输入纯函数输出，天然确定性。
- `evaluateSession()` 还会为“题目 ID + 主答/追问转写 + 时长 + 引擎配置”生成 FNV-1a 签名：
  - 签名一致时复用原评估；
  - 转写或引擎变化才重新评估；
  - 因此重复“重新评估”不会漂分，也不会重复消耗模型调用。

### 4.4 整体总评

`buildOverallReview()` 汇总已评 item：

- 总分/分轨均分；
- 知识覆盖计数；
- 共性问题（内容覆盖、结论先行、口头禅/长句、证据、追问依赖）；
- 最弱 item（总分最低，内容分作二级排序）；
- 2–3 道未做过的推荐题（优先最弱题同域与同题型）。

## 5. 模型评估合并

入口：`evaluateAnswerWithAI()`。

1. 先运行本地评估得到基线（离线兜底 + 口语音频/时间戳等确定性数据）。
2. 构造固定 rubric 上下文，经 `/api/evaluate` 请求模型。
3. 解析 JSON（容忍 Markdown 代码围栏），严格校验：
   - 分轨分 clamp 到 0–5 并保留 1 位小数；
   - `knowledgeCheck.status` 只接受五种状态；缺失的要点沿用本地结果；
   - 所有引用必须能在主答/追问转写中找到，否则丢弃并回退本地证据；
   - 失分点 ≤ 3、表达诊断 ≤ 4、下一步 ≤ 3、肯定 1–2 条；
   - `summary` 截断到 30 字。
4. 合并后重算总分、重建追问复盘，标记 `engine: 'ai'`。
5. 任意失败返回基线并写入 `engineNote`，报告页顶部显示回退说明。

## 6. 本地持久化

### localStorage

- `interview-coach:v1:db`：`{ sessions, deletions }`
- `interview-coach:v1:settings`：`{ retainAudio, defaultFollowUpLimit, ai }`

### IndexedDB

- DB：`interview-coach-audio`
- Store：`audio`
- Key：`audioId`，Value：`Blob`
- 只有 `retainAudio = true` 时才写入；删除单场或清空全部数据会同步删除对应 Blob。

## 7. 同步协议

`POST /api/sync`

```json
{
  "sessions": [PracticeSession],
  "deletions": { "sessionId": 1760000000000 }
}
```

服务端与客户端使用同一合并规则：

1. 以 sessionId 为键，`updatedAt` 大者胜出；
2. 删除墓碑取最大时间戳；
3. 若 `墓碑时间 >= session.updatedAt`，会话删除；
4. 若 `session.updatedAt > 墓碑时间`，保留新会话并移除过期墓碑。

服务端使用临时文件 + `rename` 原子写入 `data/db.json`；写入串行化并带失败恢复。同步是“最后写入胜出”的冲突模型，适合单人多设备场景。

## 8. PWA 与离线

- VitePWA 使用 `generateSW`，预缓存 HTML/JS/CSS/SVG。
- 首次载入后，断网仍可打开应用、答题、本地评估、读取历史与录音。
- 离线时同步状态显示“本机模式”；恢复在线后 `online` 事件和 600ms 防抖触发同步。

## 9. 安全与隐私

- 会话文字与评分发送到用户自己配置的模型地址；未配置时完全不联网。
- API Key 只在本机浏览器与本次请求中持有，不落盘到服务端，不进入备份。
- 音视频/音频不离开浏览器，不做云端同步。
- 同步服务当前无鉴权，仅用于可信环境；公网部署前应加 HTTPS、认证与访问控制。
