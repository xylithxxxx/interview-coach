# 面试教练 · 开发入口

本文件面向后续接手的开发者与编码代理。开始任何迭代或修 bug 前，先按顺序读：

1. [docs/PRD-v1.1.md](docs/PRD-v1.1.md)：产品定义与范围，产品口径以它为准。
2. [docs/DEV-HANDOFF.md](docs/DEV-HANDOFF.md)：当前快照、方案、决策、已知问题、排障入口、下一步。
3. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：技术架构与数据契约。
4. [docs/MVP-ACCEPTANCE.md](docs/MVP-ACCEPTANCE.md)：上线标准核对与未完成边界。
5. [docs/CHANGELOG.md](docs/CHANGELOG.md)：已发生的变化。

## 当前状态（2026-12-24）

- 版本：`0.1.0`，MVP 可运行。
- 前端：React 18 + TypeScript + Vite 6，入口 `src/main.tsx` / `src/App.tsx`。
- 本地服务：Node 原生 HTTP，`server/index.mjs`。
- 持久化：会话/设置 `localStorage`；录音 `IndexedDB`；同步服务 `data/db.json`（运行时生成，已忽略）。
- 当前无已提交 Git 基线；交接时工作区文件为未提交状态。
- 最近一次验证：`npm run check` 通过（TypeScript、9 个测试文件 / 29 个测试、生产构建 + PWA）。

## 常用命令

```bash
npm run dev       # Vite 5173 + API 8787
npm run check     # typecheck + test + build；提交任何改动前必须跑
npm test          # 仅单元测试
npm run typecheck
npm run build
npm start         # 生产服务（先 build）
```

浏览器验证使用 Chrome / Edge。语音字幕依赖 Web Speech API；没有权限或浏览器不支持时应退回文字作答，不能阻断流程。

## 产品红线（不要破坏）

1. **面试阶段只问不评**：作答/追问界面不得出现分数、评价、对错提示、参考答案或暗示答案。
2. **证据先于判断**：每条扣分/得分证据都必须引用真实转写中的原话；不得编造用户没说过的话。缺失要点使用明确占位「（全段未提及）」。
3. **四轨固定 v1.0**：内容 40% / 结构 25% / 清晰度 20% / 亮点 15%；用户端只展示分轨名、分数、证据、评语，不展示 0–5 档内部锚点。
4. **追问有硬上限**：每题 `followUpLimit` 为 0/1/2；整场追问总数不超过题数；用户跳过或明确「不知道/没想好」时不追问。
5. **交卷后才评估**：主答与追问都收齐、用户点击「交卷并生成诊断」后才运行评估。
6. **本地优先、离线可用**：未配置模型时，完成练习、评估、存档、回放必须在浏览器本地工作。
7. **模型是可选增强**：模型接口失败/超时/输出非法必须回退本地规则引擎，并给用户可见说明。
8. **隐私边界**：API Key 不写入同步服务端和备份文件；录音 Blob 当前只存本机 IndexedDB，不上传同步服务。

## 修改地图

| 要改什么 | 首选文件 |
|---|---|
| 题目 / 能力域 / 必答要点 | `src/data/questionBank.ts`、`src/data/domains.ts` |
| 领域类型 / 数据契约 | `src/types.ts`（破坏性变更需考虑迁移与文档） |
| 本地评分 / 证据 / 失分点 | `src/lib/evaluator.ts`、`src/lib/speechMetrics.ts` |
| 追问选择与预算 | `src/lib/followUp.ts`、`src/pages/InterviewPage.tsx` |
| 整场总评 / 推荐 / 对比 | `src/lib/overallReview.ts`、`src/lib/history.ts` |
| AI 提示词与合并校验 | `src/lib/aiEvaluator.ts`、`server/index.mjs` |
| 重评缓存 | `src/lib/sessionEvaluation.ts`（`inputSignature`） |
| 会话创建 / 自定义题 / 重练 | `src/lib/sessionFactory.ts` |
| 持久化 / 同步 / 删除墓碑 | `src/store/appStore.ts`、`src/lib/storage.ts`、`src/lib/sync.ts` |
| 录音 / 语音字幕 / 听题 | `src/lib/speechRecognition.ts`（识别策略纯函数）、`src/hooks/useMediaRecorder.ts`、`src/hooks/useSpeechRecognition.ts`、`src/hooks/useQuestionSpeech.ts` |
| 报告展示 / 证据回跳 | `src/components/QuestionReport.tsx`、`src/components/TranscriptPanel.tsx`、`src/pages/ReviewPage.tsx` |
| 历史 / 设置 | `src/pages/HistoryPage.tsx`、`src/pages/SettingsPage.tsx` |
| 同步 API / 模型代理 | `server/index.mjs` |
| 全局视觉 | `src/styles.css`（先复用现有 token 与组件类） |

## 已踩过的坑（修 bug 前先看）

1. **`__proto__` 术语曾导致报告页崩溃**：`termDisplayLabel()` 不能用 `overrides[keyword]` 直接判断，必须用 `Object.prototype.hasOwnProperty.call(overrides, keyword)`。新增术语标签时同时加回归测试。
2. **语音模式必须同时切换 UI 模式和记录状态**：`startListening()` 里必须 `setMode('speech')` 且 `setSpeechStarted(true)`，否则会出现「开始说后界面不变」。
3. **重录/卸载时丢弃旧录音**：`useMediaRecorder` 用 `discardRef` 防止 reset 后旧的 `onstop` 又把 Blob 写回来。
4. **相同输入不得漂分**：`evaluateSession()` 依据题目 ID + 主答/追问转写 + 时长 + 引擎配置生成 `inputSignature`；同签名直接复用旧 `Evaluation`。
5. **同步删除与复活**：合并必须同时比较 `session.updatedAt` 与墓碑时间；`墓碑时间 >= updatedAt` 才能删，旧墓碑不能删掉更新的会话。
6. **生产环境 React 报错会被 Error Boundary 折叠**：定位渲染错误时启动 `npm run dev` 获取完整堆栈。
7. **当前没有入库的 Playwright 测试**：之前的浏览器 E2E 是临时脚本验证。后续修关键路径时，优先补一条可重复运行的自动化测试。
8. **Chrome 语音识别默认走 Google 云端，`network` 错误 ≠ CORS / 协议 / 权限问题**（2026-12-24 踩过，完整复盘见 `docs/DEV-HANDOFF.md` §11）：
   - 现象：录音成功（`MediaRecorder` 纯本地），但实时字幕一直空，提示「浏览器的语音识别服务暂时不可用」。
   - 根因：`webkitSpeechRecognition` 默认把音频发到 Google 语音服务（`www.google.com/speech-api`），网络不通时 `onerror` 报 `event.error === 'network'`。录音与识别是两条独立通道，录音成功证明不了识别能连上。
   - **不要往这些方向查（已验证排除）**：CORS / 同源策略 / http→https 混合内容（识别请求由浏览器进程发起，不是页面 fetch）；`localhost` 属于安全上下文，能开始录音就说明权限与 secure context 没问题；也不是浏览器版本或 zh-CN 不支持。
   - 先做 3 个探测再下结论：① DevTools console 看识别实例 `onerror` 的 `event.error`；② `await (window.SpeechRecognition || window.webkitSpeechRecognition).available({ langs: ['zh-CN'], processLocally: true })` → `available | downloadable | downloading | unavailable`；③ 在**终端** `curl -I https://www.google.com/speech-api/v2/recognize`（浏览器之外没有 CORS，仍失败＝网络层阻断）。
   - 正解：Chrome 139+ 端侧识别 `processLocally = true` + `install()` 语言包（`install()` 必须在用户点击的调用栈里，否则 `NotAllowedError`；语言包走 `dl.google.com` / `update.googleapis.com`，与 `www.google.com` 可达性无关）；云端失败最多退避重试 1 次就停并给可操作文案，**禁止在 `onerror` / `onend` 里无限重启**。实现与测试：`src/lib/speechRecognition.ts`、`src/hooks/useSpeechRecognition.ts`、`src/test/speechRecognition.test.ts`。
9. **Chrome 159 端侧识别会「静默」：有 `speechstart` 但没有 `result`**（2026-12-25 踩过，复盘见 `docs/DEV-HANDOFF.md` §11）：
   - 现象：录音成功、字幕区一直空、答完转写也是空；`available()` 是 `available`，日志里 SODA 已打 `Final recognition has been created`，但页面收不到 `result`。
   - 两层原因：① 应用层：`onresult` 只认 `isFinal`，而 `stop()`/`onend` 又把 `interimText` 清空 → 最后一句话丢字（现在 `onend` 会 `commitSpeechTranscript()`）；② 浏览器层：端侧引擎真的一条 `result` 都不派发（换裸 `SpeechRecognition` 一样）→ 只能 `speechstart` 后 4s 看门狗 `decideSilentEngine()` 换引擎再试，两边都不出字就停下说明白。
   - **测试**：`src/test/speechRecognition.test.ts`（纯函数）+ `src/test/useSpeechRecognition.test.ts`（jsdom + @testing-library/react 驱动 hook 的完整事件链）。改语音识别必须两边都跑。
   - 复现用 `say -v Tingting -o x.aiff "…" && afconvert -f WAVE -d LEI16@16000 -c 1 x.aiff x.wav` + Chrome `--no-sandbox --use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=x.wav`（profile 要有已装的 zh-CN 语言包）。
   - **假麦克风必须加 `--no-sandbox` 并先验 RMS**：不加沙箱读不到 `/tmp/*.wav`（stderr 有 `Failed to read … as input to the fake device`），识别器拿到的是全 0 —— 会得出「识别器不出字」的假结论。用 `getUserMedia` + `AudioContext` 抓假麦克风算 RMS（0 vs 0.147）/ 包络相关性（r≈0.77）确认音频真的在流。
   - 独立自检页 `public/speech-check.html`（`/speech-check.html`）不加载应用代码，可直接看 `available()`（quality）与事件时间线；Chrome 159 实测 `quality=command` 可用、`dictation/conversation` `unavailable`。

## 修 bug 工作流

0. **先分层定位，再改代码**：涉及浏览器能力 / 网络（麦克风、语音识别、模型接口、同步）的问题，先用浏览器之外的方式拿证据（终端 `curl`、`SpeechRecognition.available()`、DevTools 错误码），确认是网络/环境问题还是应用代码问题；不要凭猜先把 CORS、权限、协议挂到结论上（参见踩坑 #8 与 `docs/DEV-HANDOFF.md` §11）。
1. 写清复现步骤、输入与预期；对应到上表的模块。
2. 优先加最小单测到 `src/test/`，再修实现。
3. 涉及 UI 流程时启动 `npm run dev`，用浏览器验证主路径与失败路径。
4. 需要存储/同步/评分版本变化时，同步更新 `docs/DEV-HANDOFF.md`、`docs/ARCHITECTURE.md`、`docs/CHANGELOG.md`。
5. 运行 `npm run check`，全绿后才算完成。
6. 更新文档日期、当前状态、验证结果和未解决风险。

## 文档更新规则

- **每次迭代**：在 `docs/CHANGELOG.md` 顶部添加条目；更新 `docs/DEV-HANDOFF.md` 的「当前状态 / 已知问题 / 下一步」。
- **评分或数据契约变化**：更新 `docs/ARCHITECTURE.md`；若涉及评分权重/档位，按 PRD 升标准版本号。
- **完成 MVP 边界或新功能**：更新 `docs/MVP-ACCEPTANCE.md`。
- 如果实际问题与 PRD 冲突，先记录决策与理由，不要静默偏离。
