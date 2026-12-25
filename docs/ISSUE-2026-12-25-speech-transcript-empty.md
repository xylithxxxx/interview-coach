# 未解决：语音识别拿不到文字（2026-12-25）

> **状态**：**未解决**（应用层 bug 已修并缓解；本机 Chrome 159 上仍拿不到任何转写文字）
> 记录时间：2026-12-25
> 相关提交：`385264e`（应用层修复）、`371ba9d`（独立自检页 + 复盘更正）

## 现象

点「开始说」后录音正常（有音频、有计时、能回放），但字幕区一直是空的；点「答完了」后「回看转写」的 textarea 也是空的。
用户反馈：「语音识别应该是用的浏览器加载的东西做的，但是最终录音成功之后没有把文本识别出来，直接就是空的」。

## 环境

- Google Chrome 159.0.8154.113（x86_64，macOS 26.7.5）
- 已装端侧语言包：`SODALanguagePacks/cmn-Hans-CN/1.3071.0`（zh-CN，`quality=command`）、`en-US/1.5075.0`
- 网络：`www.google.com` / `www.google.com/speech-api` 不可达（curl 连接被重置 / 超时）

## 已验证的事实（可复现）

自检入口：`npm run dev` → 打开 **http://localhost:5173/speech-check.html**（`public/speech-check.html`，不加载应用代码，裸 `SpeechRecognition` + 事件时间线）。

| 项 | 结果 |
|---|---|
| `SpeechRecognition.available({langs:['zh-CN'], processLocally:true})` | `available` |
| `available(..., quality:'dictation' / 'conversation')` | `unavailable`（dictation 走 Small Expert Model、conversation 走 Gemini Nano） |
| 端侧 `processLocally=true`（zh-CN、en-US；continuous/interim 四种组合；15s / 30s） | `start → audiostart → speechstart` 正常；SODA 日志有 `TerseProcessor HasRecognitionEvent With Final`；页面 **0 个 `result`** |
| 云端 `processLocally=false`（20s） | 0 个 `result`，也**没有** `error`（连接被阻断后挂住） |
| 对照：Microsoft Edge 云端 | 能派发 25 个 `result`（事件监听方式没有问题） |

**假麦克风复现的坑（已踩过）**：Chrome 沙箱下音频服务读不到 `/tmp/*.wav`（stderr：`ERROR:media/audio/simple_sources.cc:35] Failed to read ... Try disabling the sandbox with --no-sandbox.`），识别器拿到的是全 0 振幅 → 会得出「识别器不出字」的假结论。
必须加 `--no-sandbox`，并先用 `getUserMedia` + `AudioContext` 算 RMS / 包络相关性确认音频真的在流（实测 RMS 0.147、包络相关 r≈0.77）。
用真实音频（`say -v Tingting` 合成中文 TTS）重测后，上面的结论仍然成立。

## 目前结论

- **应用层**的两个 bug 已修：`onresult` 只认 `isFinal` 且 `stop()/onend` 清空 `interim`（丢最后一句话）；引擎静默时干等无提示（已加 4s 看门狗 + 引擎互切 + 明确文案）。
- **浏览器层**：Chrome 159 的端侧识别（SODA）内部已经产出 final 识别结果，但页面收不到 `result` 事件；云端识别在当前离线网络下拿不到结果也拿不到错误。**在 Chrome 159 上仅靠 Web Speech API 拿不到文字**，hook 无法修复。
- 尚未确定：Chrome 159 端侧不派发 `result` 是否为版本回归（未找到对应 chromium issue）；真人麦克风下是否同样（本机只能用假麦克风验证）。

## 未解决 / 后续候选（待定，尚未实现）

- **A**：录音结束后走现有 Node 代理 → OpenAI 兼容 `POST /audio/transcriptions`（whisper 等，需要 API Key），失败回退文字作答；
- **B**：浏览器内 WASM Whisper（离线可用，但需下载模型、体积大）；
- **C**：换浏览器（本机 Edge 的云端识别能出文字；Safari 走系统听写）；
- 或在能连 Google 云端的网络 / 其它 Chrome 版本上复测端侧是否恢复正常。

## 相关文件

- `src/lib/speechRecognition.ts`（`applySpeechResult` / `commitSpeechTranscript` / `decideSilentEngine` / `decideSpeechError`）
- `src/hooks/useSpeechRecognition.ts`
- `src/test/speechRecognition.test.ts`、`src/test/useSpeechRecognition.test.ts`
- `public/speech-check.html`
- `docs/DEV-HANDOFF.md` §11「故障复盘」、`AGENTS.md` 踩坑 #8 / #9
