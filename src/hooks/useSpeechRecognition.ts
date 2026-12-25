import { useCallback, useEffect, useRef, useState } from 'react'
import {
  applySpeechResult,
  canInstallLocalSpeech,
  chooseSpeechEngine,
  commitSpeechTranscript,
  decideSilentEngine,
  decideSpeechError,
  describeSpeechFailure,
  EMPTY_SPEECH_TRANSCRIPT,
  SPEECH_LANG,
  SPEECH_RESTART_DELAY_MS,
  SPEECH_SILENT_TIMEOUT_MS,
  type LocalSpeechAvailability,
  type SpeechEngine,
  type SpeechTranscript
} from '../lib/speechRecognition'

type RecognitionResultEvent = {
  resultIndex: number
  results: ArrayLike<{
    isFinal: boolean
    0: { transcript: string }
  }>
}

type RecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  /** Chrome 139+ 的端侧识别开关；其它浏览器没有这个属性。 */
  processLocally?: boolean
  onstart: (() => void) | null
  onresult: ((event: RecognitionResultEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  /** 检测到人声（端点检测）时触发；用来判断「有在听但一条字幕都没出」。 */
  onspeechstart?: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type RecognitionAvailabilityOptions = { langs?: string[]; processLocally?: boolean }

type RecognitionCtor = {
  new (): RecognitionLike
  available?: (options?: RecognitionAvailabilityOptions) => Promise<LocalSpeechAvailability>
  install?: (options?: RecognitionAvailabilityOptions) => Promise<boolean>
}

/** 防止 start() 反复抛错（上一轮未收尾）时无限重试。 */
const MAX_RESTART_ATTEMPTS = 5

export function useSpeechRecognition() {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [finalText, setFinalTextState] = useState('')
  const [interimText, setInterimText] = useState('')
  const [error, setError] = useState<string | null>(null)
  /** 引擎自动切换等非错误提示（展示给用户，但不当作失败）。 */
  const [notice, setNotice] = useState<string | null>(null)
  const [engine, setEngine] = useState<SpeechEngine>('cloud')
  const [localAvailability, setLocalAvailability] = useState<LocalSpeechAvailability | null>(null)
  const [installingLocal, setInstallingLocal] = useState(false)

  const ctorRef = useRef<RecognitionCtor | null>(null)
  const recognitionRef = useRef<RecognitionLike | null>(null)
  const beginRef = useRef<() => void>(() => {})
  /** 转写唯一事实来源：finalText（已确认）+ interimText（还在滚动）。 */
  const transcriptRef = useRef<SpeechTranscript>({ ...EMPTY_SPEECH_TRANSCRIPT })
  const shouldListenRef = useRef(false)
  const manualStopRef = useRef(false)
  const restartTimerRef = useRef<number | undefined>(undefined)
  const restartAttemptsRef = useRef(0)
  const engineRef = useRef<SpeechEngine>('cloud')
  const localAvailabilityRef = useRef<LocalSpeechAvailability | null>(null)
  /** 端侧语言包试过但报 language-not-supported 后，本轮不再来回切换。 */
  const localRejectedRef = useRef(false)
  const networkRetriesRef = useRef(0)
  const activeRef = useRef(false)
  const installingRef = useRef(false)
  /** 本轮监听是否已经拿到过识别结果（有结果就不打断正在工作的云端会话）。 */
  const gotResultRef = useRef(false)
  /** 自动下载语言包每个页面只尝试一次，失败后交给用户点按钮重试。 */
  const autoInstallAttemptedRef = useRef(false)
  /** 「有在听但没出字幕」的看门狗：speechstart 之后开始计时，onresult 一到就取消。 */
  const silentTimerRef = useRef<number | undefined>(undefined)
  /** 本轮已经确认「没出过字幕」的引擎，避免在端侧/云端之间来回切。 */
  const silentEnginesRef = useRef<Set<SpeechEngine>>(new Set())

  const clearSilentTimer = useCallback(() => {
    if (silentTimerRef.current) {
      window.clearTimeout(silentTimerRef.current)
      silentTimerRef.current = undefined
    }
  }, [])

  useEffect(() => {
    const speechWindow = window as typeof window & {
      SpeechRecognition?: RecognitionCtor
      webkitSpeechRecognition?: RecognitionCtor
    }
    const Ctor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (!Ctor) {
      setSupported(false)
      return
    }
    ctorRef.current = Ctor
    setSupported(true)

    // 探测 Chrome 139+ 的端侧识别是否可用（available → 直接用本地；
    // downloadable → 云端失败后再给用户「下载语言包」按钮）。
    let cancelled = false
    if (typeof Ctor.available === 'function') {
      let probe: Promise<LocalSpeechAvailability> | undefined
      try {
        probe = Ctor.available({ langs: [SPEECH_LANG], processLocally: true })
      } catch {
        probe = undefined
      }
      if (probe) {
        void probe
          .then((status) => {
            if (cancelled) return
            localAvailabilityRef.current = status
            setLocalAvailability(status)
            if (status === 'available' && !shouldListenRef.current) {
              engineRef.current = 'local'
              setEngine('local')
            }
          })
          .catch(() => {
            // 探测失败按「没有端侧识别」处理，走云端。
          })
      }
    }

    const recognition = new Ctor()
    recognition.lang = SPEECH_LANG
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    const clearRestartTimer = () => {
      if (restartTimerRef.current) {
        window.clearTimeout(restartTimerRef.current)
        restartTimerRef.current = undefined
      }
    }

    const begin = () => {
      if (!shouldListenRef.current) return
      try {
        recognition.processLocally = engineRef.current === 'local'
        recognition.start()
        restartAttemptsRef.current = 0
        setListening(true)
      } catch {
        // stop()/abort() 还没收尾时 start() 会抛 InvalidStateError：稍后由 onend 或定时器再试。
        if (activeRef.current) {
          setListening(true)
          return
        }
        scheduleRestart(SPEECH_RESTART_DELAY_MS)
      }
    }

    const scheduleRestart = (delay: number) => {
      if (restartTimerRef.current) return
      if (restartAttemptsRef.current >= MAX_RESTART_ATTEMPTS) {
        shouldListenRef.current = false
        setListening(false)
        setError(describeSpeechFailure('generic'))
        return
      }
      restartAttemptsRef.current += 1
      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = undefined
        beginRef.current()
      }, delay)
    }

    /** 把还没 final 的临时字幕并入最终文本（会话结束 / 用户点「答完了」时最常需要）。 */
    const commitTranscript = () => {
      const next = commitSpeechTranscript(transcriptRef.current)
      if (next === transcriptRef.current) return
      transcriptRef.current = next
      setFinalTextState(next.finalText)
      setInterimText(next.interimText)
    }

    /** 切到另一个引擎重来（abort 会走 onend → scheduleRestart → begin）。 */
    const restartWithEngine = (next: SpeechEngine) => {
      engineRef.current = next
      setEngine(next)
      if (activeRef.current) {
        try {
          recognition.abort()
          return
        } catch {
          // 落到下面的延时重启
        }
      }
      scheduleRestart(SPEECH_RESTART_DELAY_MS)
    }

    /**
     * 检测到人声之后迟迟没有 result（Chrome 159 的端侧识别就是这种情况：
     * start → audiostart → speechstart 都正常，但一条字幕都不出）。
     * 不能一直干等：换另一个引擎再试，两个都试过就停下并说清楚。
     */
    const handleSilentEngine = () => {
      if (!shouldListenRef.current) return
      const current = engineRef.current
      const decision = decideSilentEngine({
        engine: current,
        local: localAvailabilityRef.current,
        tried: silentEnginesRef.current
      })
      silentEnginesRef.current.add(current)
      if (decision === 'stop') {
        shouldListenRef.current = false
        setListening(false)
        setError(describeSpeechFailure('silent'))
        try {
          recognition.abort()
        } catch {
          // ignore
        }
        return
      }
      const next: SpeechEngine = decision === 'switch-to-cloud' ? 'cloud' : 'local'
      setNotice(
        next === 'cloud'
          ? '端侧语音识别没有返回字幕，已改用浏览器默认识别。'
          : '浏览器默认的语音识别没有返回字幕，已改用端侧识别。'
      )
      restartWithEngine(next)
    }

    const armSilentWatchdog = () => {
      if (silentTimerRef.current) return
      silentTimerRef.current = window.setTimeout(() => {
        silentTimerRef.current = undefined
        handleSilentEngine()
      }, SPEECH_SILENT_TIMEOUT_MS)
    }

    recognition.onstart = () => {
      activeRef.current = true
      restartAttemptsRef.current = 0
    }

    recognition.onspeechstart = () => {
      armSilentWatchdog()
    }

    recognition.onresult = (event) => {
      clearSilentTimer()
      const next = applySpeechResult(transcriptRef.current, event)
      transcriptRef.current = next
      networkRetriesRef.current = 0
      gotResultRef.current = true
      setFinalTextState(next.finalText)
      setInterimText(next.interimText)
    }

    recognition.onerror = (event) => {
      // 已经确认没出过字幕的端侧引擎，不再当作「可切换的备选」。
      const local =
        localRejectedRef.current || silentEnginesRef.current.has('local')
          ? null
          : localAvailabilityRef.current
      const decision = decideSpeechError(event.error, {
        engine: engineRef.current,
        local,
        networkRetries: networkRetriesRef.current
      })

      switch (decision.kind) {
        case 'ignore':
          return
        case 'switch-to-cloud':
          if (engineRef.current === 'local') localRejectedRef.current = true
          engineRef.current = 'cloud'
          setEngine('cloud')
          scheduleRestart(SPEECH_RESTART_DELAY_MS)
          return
        case 'switch-to-local':
          engineRef.current = 'local'
          setEngine('local')
          scheduleRestart(SPEECH_RESTART_DELAY_MS)
          return
        case 'retry':
          networkRetriesRef.current += 1
          scheduleRestart(decision.delayMs)
          return
        case 'stop':
        default: {
          shouldListenRef.current = false
          setListening(false)
          // 端侧已经试过但没字幕时，云端连不上就不再提示「去下载本地语言包」。
          const reason =
            decision.reason === 'network' && silentEnginesRef.current.has('local')
              ? 'silent'
              : decision.reason
          setError(
            describeSpeechFailure(reason, {
              code: decision.code,
              canInstallLocal: canInstallLocalSpeech(localAvailabilityRef.current)
            })
          )
        }
      }
    }

    recognition.onend = () => {
      activeRef.current = false
      clearSilentTimer()
      // 会话结束：浏览器经常把最后一句话留在 interim 里不再补 final，先落袋为安。
      commitTranscript()
      if (shouldListenRef.current && !manualStopRef.current) {
        scheduleRestart(SPEECH_RESTART_DELAY_MS)
      } else {
        setListening(false)
      }
    }

    recognitionRef.current = recognition
    beginRef.current = begin

    return () => {
      cancelled = true
      shouldListenRef.current = false
      manualStopRef.current = true
      clearRestartTimer()
      if (silentTimerRef.current) {
        window.clearTimeout(silentTimerRef.current)
        silentTimerRef.current = undefined
      }
      try {
        recognition.abort()
      } catch {
        // ignore
      }
      recognitionRef.current = null
      beginRef.current = () => {}
      ctorRef.current = null
    }
  }, [])

  /**
   * 下载 Chrome 的端侧识别语言包。必须在用户点击的调用栈里触发（install() 要求用户手势）。
   * quiet=true 用于首次点击「开始说」时的后台自动下载：失败不报错，留给云端失败提示里的按钮重试。
   */
  const installLocal = useCallback(
    async (options: { quiet?: boolean } = {}): Promise<boolean> => {
      const Ctor = ctorRef.current
      if (!Ctor || typeof Ctor.install !== 'function') return false
      if (installingRef.current) return false
      installingRef.current = true
      setInstallingLocal(true)
      if (!options.quiet) setError(null)
      try {
        const installed = await Ctor.install({ langs: [SPEECH_LANG], processLocally: true })
        if (!installed) {
          if (!options.quiet) {
            setError('本地语音识别语言包没有下载成功。可以稍后重试，或直接修改文字。')
          }
          return false
        }
        localAvailabilityRef.current = 'available'
        localRejectedRef.current = false
        silentEnginesRef.current.delete('local')
        setLocalAvailability('available')
        // 正在用云端监听且还没拿到任何字幕时，语言包就绪后立刻切到端侧识别接上。
        if (shouldListenRef.current && engineRef.current === 'cloud' && !gotResultRef.current) {
          engineRef.current = 'local'
          setEngine('local')
          setError(null)
          try {
            recognitionRef.current?.abort()
          } catch {
            // onend 会触发按新引擎重启
          }
        }
        return true
      } catch (err) {
        if (!options.quiet) {
          const needsGesture = err instanceof Error && err.name === 'NotAllowedError'
          setError(
            needsGesture
              ? '本地语音识别语言包需要点击按钮后下载，请再点一次「下载本地语音识别语言包」。'
              : '本地语音识别语言包下载失败，可以稍后重试，或直接修改文字。'
          )
        }
        return false
      } finally {
        installingRef.current = false
        setInstallingLocal(false)
      }
    },
    []
  )

  const start = useCallback(() => {
    if (!ctorRef.current) {
      setError('当前浏览器不支持实时字幕，请用文字作答。')
      return
    }
    setError(null)
    setNotice(null)
    setInterimText('')
    clearSilentTimer()
    silentEnginesRef.current = new Set()
    gotResultRef.current = false
    networkRetriesRef.current = 0
    restartAttemptsRef.current = 0
    localRejectedRef.current = false
    manualStopRef.current = false
    shouldListenRef.current = true
    const nextEngine = chooseSpeechEngine(localAvailabilityRef.current)
    engineRef.current = nextEngine
    setEngine(nextEngine)
    // 端侧语言包还没装：在本次点击的手势里顺手开始下载（不阻塞云端识别）。
    if (
      canInstallLocalSpeech(localAvailabilityRef.current) &&
      !installingRef.current &&
      !autoInstallAttemptedRef.current
    ) {
      autoInstallAttemptedRef.current = true
      void installLocal({ quiet: true })
    }
    beginRef.current()
  }, [clearSilentTimer, installLocal])

  const stop = useCallback(() => {
    shouldListenRef.current = false
    manualStopRef.current = true
    clearSilentTimer()
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current)
      restartTimerRef.current = undefined
    }
    try {
      recognitionRef.current?.stop()
    } catch {
      // ignore
    }
    setListening(false)
    // 注意：这里不清空 interimText。浏览器随后补发的 onresult / onend 会把它
    // 并进 finalText（commitSpeechTranscript），提前清掉会把最后一句话丢掉。
  }, [clearSilentTimer])

  const reset = useCallback(() => {
    shouldListenRef.current = false
    manualStopRef.current = true
    activeRef.current = false
    gotResultRef.current = false
    networkRetriesRef.current = 0
    restartAttemptsRef.current = 0
    localRejectedRef.current = false
    silentEnginesRef.current = new Set()
    clearSilentTimer()
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current)
      restartTimerRef.current = undefined
    }
    try {
      recognitionRef.current?.abort()
    } catch {
      // ignore
    }
    transcriptRef.current = { ...EMPTY_SPEECH_TRANSCRIPT }
    setFinalTextState('')
    setInterimText('')
    setError(null)
    setNotice(null)
    setListening(false)
  }, [clearSilentTimer])

  const setText = useCallback((text: string) => {
    transcriptRef.current = { finalText: text, interimText: '' }
    setFinalTextState(text)
    setInterimText('')
  }, [])

  return {
    supported,
    listening,
    finalText,
    interimText,
    displayText: `${finalText}${interimText}`,
    error,
    notice,
    engine,
    localAvailability,
    canInstallLocal: canInstallLocalSpeech(localAvailability),
    installingLocal,
    installLocal,
    start,
    stop,
    reset,
    setText
  }
}
