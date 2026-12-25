/**
 * Web Speech API 的识别策略与转写累积（纯函数，方便单测）。
 *
 * 背景：Chrome 的 SpeechRecognition 默认把音频发到 Google 云端（中国网络 /
 * 断网 / 企业代理下会报 `network`）；Chrome 139+ 支持端侧识别
 * （`processLocally` + `SpeechRecognition.available()/install()`）。
 * 这里统一决定：用本地还是云端、出错后重试还是切换/停止、某个引擎
 * 「有在听但一条字幕都不出」时怎么兜底，以及把 result 事件累积成可用文本。
 */

export const SPEECH_LANG = 'zh-CN'
/** 静音 / 正常结束后重启监听的间隔。 */
export const SPEECH_RESTART_DELAY_MS = 160
/** 云端 `network` 错误后的退避重试间隔。 */
export const SPEECH_NETWORK_RETRY_DELAY_MS = 800
/** 云端 `network` 错误的最大自动重试次数（超过即停，不再无限重连）。 */
export const MAX_CLOUD_NETWORK_RETRIES = 1
/**
 * 检测到人声（`speechstart`）后，多久还没收到任何 `result` 就认为这个引擎没在出字幕。
 * Chrome 159 实测：端侧识别会正常触发 start → audiostart → speechstart，
 * 但始终不派发 result 事件；不能一直干等，要换另一个引擎再试。
 */
export const SPEECH_SILENT_TIMEOUT_MS = 4000

export type LocalSpeechAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'

export type SpeechEngine = 'local' | 'cloud'

export type SpeechFailureReason = 'permission' | 'microphone' | 'network' | 'silent' | 'generic'

export type SpeechErrorContext = {
  engine: SpeechEngine
  /** null 表示浏览器没有端侧识别能力（非 Chrome 139+ 或未暴露 available()）。 */
  local: LocalSpeechAvailability | null
  /** 本轮已经因 network 重试过的次数。 */
  networkRetries: number
}

export type SpeechErrorDecision =
  | { kind: 'ignore' }
  | { kind: 'switch-to-cloud' }
  | { kind: 'switch-to-local' }
  | { kind: 'retry'; delayMs: number }
  | { kind: 'stop'; reason: SpeechFailureReason; code: string }

/** 启动时优先端侧识别；只有端侧语言包已就绪时才用它，否则先用浏览器默认（云端）。 */
export function chooseSpeechEngine(local: LocalSpeechAvailability | null): SpeechEngine {
  return local === 'available' ? 'local' : 'cloud'
}

/** 端侧语言包是否可以由用户点击按钮下载（需要用户手势）。 */
export function canInstallLocalSpeech(local: LocalSpeechAvailability | null): boolean {
  return local === 'downloadable' || local === 'downloading'
}

/**
 * 收到 SpeechRecognition 的 error 事件后该做什么。
 * 关键约束：`network` 不能无限重启；本地不可用时云端失败一次重试后就停。
 */
export function decideSpeechError(code: string, context: SpeechErrorContext): SpeechErrorDecision {
  if (code === 'no-speech' || code === 'aborted') return { kind: 'ignore' }
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return { kind: 'stop', reason: 'permission', code }
  }
  if (code === 'audio-capture') return { kind: 'stop', reason: 'microphone', code }

  if (code === 'network') {
    if (context.engine === 'local') {
      // 端侧识别正常不会报 network；真报了说明端侧不可用，退回云端再试。
      return { kind: 'switch-to-cloud' }
    }
    if (context.local === 'available') return { kind: 'switch-to-local' }
    if (context.networkRetries < MAX_CLOUD_NETWORK_RETRIES) {
      return { kind: 'retry', delayMs: SPEECH_NETWORK_RETRY_DELAY_MS }
    }
    return { kind: 'stop', reason: 'network', code }
  }

  if (code === 'language-not-supported' && context.engine === 'local') {
    return { kind: 'switch-to-cloud' }
  }

  return { kind: 'stop', reason: 'generic', code }
}

export type SilentEngineDecision = 'switch-to-cloud' | 'switch-to-local' | 'stop'

/**
 * 引擎「检测到人声、但一条字幕都没出」时的决策（一个引擎一轮只给一次机会，避免来回切）。
 * `tried` 是本轮已经确认没出过字幕的引擎；当前引擎也算一次尝试。
 */
export function decideSilentEngine(context: {
  engine: SpeechEngine
  /** 端侧是否可用；`available` 才能直接切过去，其它情况没有用户手势装不了语言包。 */
  local: LocalSpeechAvailability | null
  tried: Iterable<SpeechEngine>
}): SilentEngineDecision {
  const attempted = new Set<SpeechEngine>(context.tried)
  attempted.add(context.engine)
  if (!attempted.has('cloud')) return 'switch-to-cloud'
  if (context.local === 'available' && !attempted.has('local')) return 'switch-to-local'
  return 'stop'
}

/** 把失败原因翻译成对用户说清楚「不是录音失败」的文案。 */
export function describeSpeechFailure(
  reason: SpeechFailureReason,
  options: { code?: string; canInstallLocal?: boolean } = {}
): string {
  switch (reason) {
    case 'permission':
      return '没有麦克风或语音识别权限。请在浏览器地址栏允许麦克风后重录，也可以先用文字作答。'
    case 'microphone':
      return '没有检测到可用的麦克风，或麦克风正被其它程序占用。录音已保留，可直接修改文字。'
    case 'network':
      return options.canInstallLocal
        ? '浏览器默认的云端语音识别连不上（Chrome 把语音发到云端，当前网络访问不到它）。录音已保留：下载本地语言包后改用本机识别，或直接修改文字。'
        : '浏览器默认的云端语音识别连不上（Chrome 把语音发到云端，当前网络访问不到它）。录音已保留，可直接修改文字；或换用 Edge / 联网后再试。'
    case 'silent':
      return '浏览器的语音识别没有返回任何文字（端侧识别和云端识别都试过了）。录音已保留，可直接修改文字或改用文字作答。'
    default:
      return `语音识别暂时不可用${options.code ? `（${options.code}）` : ''}，录音已保留，可继续用文字作答。`
  }
}

/** 一段识别结果的状态：已确认的正文 + 当前还在滚动、尚未 final 的临时字幕。 */
export type SpeechTranscript = {
  finalText: string
  interimText: string
}

export const EMPTY_SPEECH_TRANSCRIPT: SpeechTranscript = { finalText: '', interimText: '' }

export type SpeechResultEventLike = {
  resultIndex: number
  results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }>
}

/**
 * 合并一次 SpeechRecognition 的 result 事件：
 * 已 final 的片段追加进 finalText，临时字幕整段替换 interimText。
 */
export function applySpeechResult(
  transcript: SpeechTranscript,
  event: SpeechResultEventLike
): SpeechTranscript {
  let newlyFinal = ''
  let interim = ''
  for (let i = event.resultIndex; i < event.results.length; i += 1) {
    const result = event.results[i]
    if (!result) continue
    const text = result[0]?.transcript ?? ''
    if (result.isFinal) newlyFinal += text
    else interim += text
  }
  return {
    finalText: newlyFinal ? `${transcript.finalText}${newlyFinal}` : transcript.finalText,
    interimText: interim
  }
}

/**
 * 识别会话结束（stop() / onend）时调用：没等到 isFinal 的临时字幕也要并入最终文本。
 * Chrome 经常只把最后一句话留在 interimResults 里（端侧识别尤其明显），
 * 直接丢掉就会出现「明明说了半天，答完后转写是空的」。
 */
export function commitSpeechTranscript(transcript: SpeechTranscript): SpeechTranscript {
  if (!transcript.interimText) return transcript
  return {
    finalText: `${transcript.finalText}${transcript.interimText}`,
    interimText: ''
  }
}
