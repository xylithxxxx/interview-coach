/**
 * Web Speech API 的识别策略（纯函数，方便单测）。
 *
 * 背景：Chrome 的 SpeechRecognition 默认把音频发到 Google 云端（中国网络 /
 * 断网 / 企业代理下会报 `network`）；Chrome 139+ 支持端侧识别
 * （`processLocally` + `SpeechRecognition.available()/install()`）。
 * 这里统一决定：用本地还是云端、出错后重试还是切换/停止、以及给用户看的文案。
 */

export const SPEECH_LANG = 'zh-CN'
/** 静音 / 正常结束后重启监听的间隔。 */
export const SPEECH_RESTART_DELAY_MS = 160
/** 云端 `network` 错误后的退避重试间隔。 */
export const SPEECH_NETWORK_RETRY_DELAY_MS = 800
/** 云端 `network` 错误的最大自动重试次数（超过即停，不再无限重连）。 */
export const MAX_CLOUD_NETWORK_RETRIES = 1

export type LocalSpeechAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'

export type SpeechEngine = 'local' | 'cloud'

export type SpeechFailureReason = 'permission' | 'microphone' | 'network' | 'generic'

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
    default:
      return `语音识别暂时不可用${options.code ? `（${options.code}）` : ''}，录音已保留，可继续用文字作答。`
  }
}
