# 变更记录

本文件记录产品迭代与缺陷修复。日期使用本地开发日期；版本号当前与 `package.json` 对齐。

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
