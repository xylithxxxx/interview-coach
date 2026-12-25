# 变更记录

本文件记录产品迭代与缺陷修复。日期使用本地开发日期；版本号当前与 `package.json` 对齐。

## [0.1.0] - 2026-12-25 — 记录未解决的语音识别问题

### Docs

- 新增 `docs/ISSUE-2026-12-25-speech-transcript-empty.md`：明确记录**语音识别仍未解决**——现象、环境、已复现证据（`/speech-check.html` 自检、Chrome 159 端侧 0 个 `result`、云端 20s 无 `result` 无 `error`、Edge 对照、假麦克风 `--no-sandbox` 教训）、应用层已做的缓解、以及候选方案 A/B/C。
- `docs/DEV-HANDOFF.md` 已知问题表与「下一迭代建议」置顶该未解决项并链接到 issue 文档。

## [0.1.0] - 2026-12-25 — 语音识别能力自检页 + 假麦克风复现教训

### Added

- `public/speech-check.html`（`/speech-check.html`，不加载应用代码的独立自检页）：显示浏览器环境、`SpeechRecognition.available()` 各 `quality` 结果、`install()` 下载、端侧/云端切换开始识别，并带时间戳记录 `start/audiostart/speechstart/result/nomatch/error/speechend/audioend/end` 与实时字幕——用来把「浏览器能不能把语音识别成字」单独测出来，和应用的 `useSpeechRecognition` 封装解耦。

### Fixed

- 更正 2026-12-25 语音复盘的证据：第一版复现脚本的假麦克风其实是**静音**——Chrome 沙箱挡住音频服务读 `/tmp/*.wav`（stderr：`Failed to read /tmp/answer-zh.wav as input to the fake device. Try disabling the sandbox with --no-sandbox.`）。加 `--no-sandbox` 后抓假麦克风 RMS 从 0 变为 0.147（与源文件包络相关 r≈0.77），再用真实音频重测。
- 用真实音频重测的结论：Chrome 159.0.8154.113 端侧识别（`processLocally=true`，zh-CN/en-US）仍只触发 `start → audiostart → speechstart`，SODA 日志有 `TerseProcessor HasRecognitionEvent With Final`，但 15s/30s 内页面 0 个 `result`；云端（`processLocally=false`）20s 内既无 `result` 也无 `error`（连接被阻断后挂住）。`available()`：`command=available`，`dictation/conversation=unavailable`（前者走 Small Expert Model、后者走 Gemini Nano）。对照 Edge 云端能派发 `result` 事件。
- 文档：`docs/DEV-HANDOFF.md` §11 复盘按上述证据重写；`AGENTS.md` 踩坑 #9 补「假麦克风必须先验 RMS」；`docs/ARCHITECTURE.md` §3 补 `quality` 字段与自检页入口。

### Verified

- 独立自检页在 Chrome 159 + `--no-sandbox` 假麦克风下可用：`available()` 输出 4 行；端侧 `startLocal` → `+4ms start / +921ms audiostart / +4416ms speechstart`，`stop()` 后 `speechend → audioend → end`。
- `npm run check` 通过（10 个测试文件 / 43 个测试）。

## [0.1.0] - 2026-12-25 — 修复「录音成功但转写为空」

### Fixed

- 修复**语音记录成功、但转写为空**的问题，两层根因分别处理：
  1. **应用层丢字**：`useSpeechRecognition` 只把 `isFinal` 的结果写进 `finalText`，而 `stop()` / `onend` 里会直接清空 `interimText`（还在滚动、浏览器不再补 `isFinal` 的最后一句话）。Chrome 常在 `onend` 时不补 final → 说了半天，答完「回看转写」是空的。现在 `onend`（会话结束）与用户点「答完了」收尾时都会调用 `commitSpeechTranscript()`，把临时的 `interim` 并入最终文本；重录/重置才清空。
  2. **端侧引擎静默**：Chrome 159 的端侧识别（`processLocally = true`）会正常触发 `start → audiostart → speechstart`，但**一条 `result` 都不派发**（SODA 日志里有 `Final recognition has been created`，页面收不到）。这时旧代码会一直干等、无任何提示。新增看门狗：`speechstart` 后 4s（`SPEECH_SILENT_TIMEOUT_MS`）仍无 `result` → 自动换另一个引擎（端侧 ↔ 浏览器默认云端）再试，并在字幕区给出「端侧语音识别没有返回字幕，已改用浏览器默认识别。」；两个引擎都试过仍无结果 → 停止并提示「浏览器的语音识别没有返回任何文字（端侧识别和云端识别都试过了）。录音已保留，可直接修改文字或改用文字作答。」（新失败原因 `silent`，不会来回切）。
- `describeSpeechFailure` 增加 `silent` 文案；`decideSilentEngine()` 纯函数决定换引擎还是停（同一轮每个引擎只给一次机会）；`network` 停止时若端侧已试过且无字幕，改用 `silent` 文案，不再误导用户去下载已装好的语言包。
- `AnswerComposer`：语音切文字时带上 `interimText`，避免 `stop()` 后还有未提交字幕时被丢掉；展示 `speech.notice`（引擎切换说明）。

### Added

- `src/lib/speechRecognition.ts` 新增纯函数：`applySpeechResult()`（合并 result 事件）、`commitSpeechTranscript()`（会话结束提交临时字幕）、`decideSilentEngine()`（静默引擎决策）；`SpeechTranscript` / `EMPTY_SPEECH_TRANSCRIPT` 类型与常量。
- 单元测试（+14）：`src/test/speechRecognition.test.ts` 增加转写累积（interim → final、跨会话拼接、onend 提交）、静默引擎决策、`silent` 文案；新增 `src/test/useSpeechRecognition.test.ts`（jsdom + `@testing-library/react`，5 个用例）直接驱动 hook：只拿到 interim 后 `stop()` + `onend` 仍有最终文本、会话提前结束后继续拼接、端侧无字幕自动切云端、两个引擎都无字幕时停止并给文案、云端 `network` + 端侧已试过时的文案。
- devDependencies：`jsdom`、`@testing-library/react`、`@testing-library/dom`（仅测试用）。

### Verified

- `npm run check`：10 个测试文件 / 43 个测试通过；TypeScript 与 PWA 构建通过。
- Chrome 159 复现（`--use-file-for-fake-audio-capture` 灌入 `say -v Tingting` 中文语音，profile 已装 zh-CN 端侧语言包）：
  - 修复前：`available = available` → `start → audiostart → speechstart` → 15s 内 0 个 `result`；答完「回看转写」`textarea` 为空；同样的脚本用裸 `new SpeechRecognition()` 也一样（说明不是 hook 的锅），Chrome 日志可见 SODA 已产出 final。
  - 修复后：4s 后自动切云端（`processLocally=false`），云端也被阻断（无 `network` 事件，同样静默）→ 4s 后停止并显示「端侧识别和云端识别都试过了…录音已保留…」。
  - 未验证（环境所限）：有真实转写时的完整链路（本机 Google 云端被网络阻断、端侧无 result），由单元测试覆盖。

### Known limitations

- Chrome 159 端侧识别「有 `speechstart` 但不派发 `result`」是浏览器侧行为，应用层只能检测并切换/提示，无法让端侧出字。
- 4s 静默阈值是经验值；用户长时间不出声不会被判静默（看门狗由 `speechstart` 触发）。

## [0.1.0] - 2026-12-25 — 开源准备与提交检查自动化

### Added

- 重写 README：项目定位、界面截图（`docs/assets/`）、功能一览、技术亮点、快速开始、语音识别与浏览器支持、架构与目录、质量门禁。
- 新增 `LICENSE`（MIT）、`.github/workflows/ci.yml`（push/PR 跑 `npm ci && npm run check`）；`package.json` 补充 `license` / `repository` / `homepage` / `bugs`。

### Fixed

- 修复 `sessionEvaluation.test.ts` 用 `generatedAt` 时间戳断言缓存失效导致的 CI 偶发失败（同一毫秒两次评估时间戳相等）：改用 `spokenUnits` 等确定性派生字段。

### Chore

- 新增 `.githooks/`：`pre-commit` 自动执行 `npm run check`（typecheck + 单测 + 构建，失败即拒绝提交）；`commit-msg` 校验 `<type>(<scope>): <摘要>` 格式（允许 Merge / Revert / fixup! / squash!）。
- `package.json` 增加 `prepare`：`npm install` 时自动执行 `git config core.hooksPath .githooks`，新克隆无需手动配置。

## [0.1.0] - 2026-12-24 — 语音识别本地优先 + 失败策略收敛

### Fixed

- 修复 Chrome 下「录音成功但实时字幕一直提示『浏览器的语音识别服务暂时不可用』」：Chrome 的 Web Speech API 默认把音频发到 Google 云端，国内网络访问不到会报 `network`；旧的 `onerror` 分支没有停掉监听，会在 `onend` 后每 160ms 重启一次，造成无限重试。
- 语音识别策略抽成纯函数 `src/lib/speechRecognition.ts`（可单测）：`chooseSpeechEngine` / `canInstallLocalSpeech` / `decideSpeechError` / `describeSpeechFailure`。
- `useSpeechRecognition` 重写为「端侧优先、云端兜底」：
  - 挂载时用 `SpeechRecognition.available({ langs:['zh-CN'], processLocally:true })` 探测 Chrome 139+ 的端侧识别；`available` 时直接用 `processLocally=true` 启动；`downloadable` 时在首次点击「开始说」的用户手势里后台调用 `install()` 下载语言包，完成后自动接管字幕（正在听的云端会话若还没出过字幕会被切到端侧）。
  - 云端 `network` 错误：本地已就绪 → 自动切到本地重启；否则仅退避重试 1 次（800ms），之后停止并展示明确文案；`language-not-supported` 端侧→云端、云端→停止，不会来回切换；`audio-capture` 单独文案。
  - 新增运行期状态：`engine`（local/cloud）、`localAvailability`、`canInstallLocal`、`installingLocal`、`installLocal()`；录音状态条显示「本地识别」。
  - 错误文案明确「是浏览器默认的云端语音识别连不上，不是录音失败；录音已保留」，可下载本地语言包时在提示内提供「下载本地语音识别语言包」按钮。
  - `start()` 抛错（上一轮 `stop/abort` 未收尾）时改为有限次重启（最多 5 次），不再静默卡在 listening。
- 新增单测 `src/test/speechRecognition.test.ts`（7 个用例：引擎选择、可安装判断、错误决策、文案）。

### Verified

- `npm run check`：9 个测试文件 / 29 个测试通过；TypeScript 与 PWA 生产构建通过。
- 浏览器验证（Chrome 159 合成麦克风 + ego Chrome 158）：
  - 首次点「开始说」→ 显示「正在下载本地语音识别语言包」→ 约 27s 后切换为「本地识别」chip、提示消失；刷新后语言包仍在，直接本地识别。
  - 注入 `network` 错误：共 `start()` 2 次（1 次重试）后停止，提示「浏览器默认的云端语音识别连不上…录音已保留…」，之后 6s 无新的 `start()` 调用。
  - `available=downloadable` 且 `install()` 失败：提示含「下载本地语音识别语言包」按钮，点击后显示下载失败文案。
  - 未验证：真实人声识别准确率（自动化环境无真实麦克风）、Safari/Firefox 行为。

### Known limitations

- 端侧识别语言包约需联网下载一次（由 Chrome 组件更新服务提供）；下载不可用时的降级路径仍是云端识别 + 文字兜底。
- 非 Chrome/Chromium 浏览器（Safari、Firefox）未做端侧识别适配与真机回归。

### Docs

- `AGENTS.md` 踩坑 #8 与 `docs/DEV-HANDOFF.md` §11 补充语音识别故障复盘：现象、已被排除的错误假设（CORS / 协议 / 权限 / 浏览器版本）、3 步外部探测法、正解（`processLocally` + `install()` 手势要求 + 云端有限重试），避免后续迭代重复误判。

## [0.1.0] - 2026-12-23 — MVP 可运行版本

### Added

- 按 `docs/PRD-v1.1.md` 搭建可运行的「面试教练」MVP。
- Web 前端 10 个能力域、36 道种子题；每题绑定必答要点、关键词、解释、参考骨架与追问。
- 首页练习配置：能力域、题量、追问上限、系统出题 / 粘贴自定义题；草稿续练。
- 面试页：逐题提问、听题（SpeechSynthesis）、实时字幕（Web Speech API）、录音（MediaRecorder）、文字作答、重录、转写修改、暂存退出。
- 追问策略：按重要度选择缺失要点、不提示答案、遵守每题上限与整场预算、支持跳过。
- 交卷后才评估；本地规则引擎四轨 v1.0（内容 40% / 结构 25% / 清晰度 20% / 亮点 15%）。
- 单题点评卡：总分、四轨、一句话结论、开头 30 秒、关键失分点、表达诊断、口语速览、知识点核对、术语命中、肯定、骨架、下一步、追问复盘。
- 整场总评：四轨均分、共性问题、知识覆盖、最该改的习惯、推荐题、最弱题重练。
- 同题重练与对比：四轨分差、总分差、口头禅/语速/时长对比、改善项。
- 证据回放：图片/文本证据点击滚动高亮；有录音时按时间戳 seek + play。
- 主答与追问转写修正、保存后重评。
- 历史记录：时间线、搜索题目/原话/能力域、状态/分数筛选、续练、删除。
- 导出：单场 Markdown 报告；全量 JSON 备份/合并导入（API Key 脱敏）；清空数据。
- 设置：录音留存、默认追问上限、评分说明折叠、OpenAI 兼容接口配置、同步状态。
- 本地优先存储：localStorage 会话/设置；IndexedDB 音频 Blob；删除时清理对应音频。
- 同步服务：Node 原生 HTTP `/api/sync`，支持跨设备会话/删除墓碑合并；`data/db.json` 原子写入。
- 模型代理：Node `/api/evaluate`，50 秒超时、结构化校验、非法结果回退本地规则引擎。
- PWA 预缓存：首次加载后断网可打开、练习、评分、存档。
- 单元测试：8 个测试文件、22 个测试用例，覆盖题库、评分、追问、总评、同步、备份、缓存与语音指标。
- 文档：README、ARCHITECTURE、MVP-ACCEPTANCE、DEV-HANDOFF、AGENTS。

### Fixed（开发期间发现并修复）

- 修复 `__proto__` 术语标签导致报告页 React 对象渲染崩溃：`termDisplayLabel` 改为 `Object.prototype.hasOwnProperty` 查询覆盖项，并加回归测试。
- 修复语音作答点击「开始说」后未切换到录音 / 实时字幕界面的状态错误：`startListening` 现在同时设置 `mode='speech'` 与 `speechStarted=true`。
- 修复重录 / 卸载时旧 `onstop` 可能写回过期录音的问题：`useMediaRecorder` 增加 `discardRef`。
- 修复同步删除墓碑与更新会话冲突的边界：按 `updatedAt` 与墓碑时间比较，避免已删除会话复活，也避免旧墓碑误删新会话。
- 修复生产构建路径检查的目录前缀边界，收敛静态文件访问范围。

### Verified

- `npm run check`：TypeScript 通过、22 tests 通过、生产构建与 PWA 预缓存生成通过。
- 临时浏览器自动化验证（未入库）：完整 3 题 + 追问 → 交卷 → 报告细节 → 证据高亮 → 转写修正重评 → Markdown 导出 → 重练对比；合成麦克风流录音写入/刷新回放；模拟 OpenAI 兼容接口；跨设备拉取历史；PWA 离线重载；390px 无横向溢出。

### Known limitations

- 同步服务无账号/鉴权，只适合本机或可信局域网。
- 录音只在本机浏览器的 IndexedDB，不跨设备同步。
- 本地规则引擎对事实性错误的语义判断有限；需要模型模式补强，但真实供应商稳定性尚未抽样验收。
- 自定义题没有内置必答要点。
- 尚无入库的 Playwright/E2E 测试；多标签页状态不同步；移动端真实麦克风/Safari 未真机回归。
- V1/V2 路线图功能未提前实现（趋势曲线、知识地图、JD 定制、专项训练、限时模式、英文模式等）。
