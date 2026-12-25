import { useCallback, useEffect, useRef, useState } from 'react'
import {
  canInstallLocalSpeech,
  chooseSpeechEngine,
  decideSpeechError,
  describeSpeechFailure,
  SPEECH_LANG,
  SPEECH_RESTART_DELAY_MS,
  type LocalSpeechAvailability,
  type SpeechEngine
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
  const [engine, setEngine] = useState<SpeechEngine>('cloud')
  const [localAvailability, setLocalAvailability] = useState<LocalSpeechAvailability | null>(null)
  const [installingLocal, setInstallingLocal] = useState(false)

  const ctorRef = useRef<RecognitionCtor | null>(null)
  const recognitionRef = useRef<RecognitionLike | null>(null)
  const beginRef = useRef<() => void>(() => {})
  const finalTextRef = useRef('')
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

    recognition.onstart = () => {
      activeRef.current = true
      restartAttemptsRef.current = 0
    }

    recognition.onresult = (event) => {
      let interim = ''
      let newlyFinal = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        const text = result[0]?.transcript ?? ''
        if (result.isFinal) newlyFinal += text
        else interim += text
      }
      networkRetriesRef.current = 0
      gotResultRef.current = true
      if (newlyFinal) {
        finalTextRef.current = `${finalTextRef.current}${newlyFinal}`
        setFinalTextState(finalTextRef.current)
      }
      setInterimText(interim)
    }

    recognition.onerror = (event) => {
      const local = localRejectedRef.current ? null : localAvailabilityRef.current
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
        default:
          shouldListenRef.current = false
          setListening(false)
          setError(
            describeSpeechFailure(decision.reason, {
              code: decision.code,
              canInstallLocal: canInstallLocalSpeech(localAvailabilityRef.current)
            })
          )
      }
    }

    recognition.onend = () => {
      activeRef.current = false
      setInterimText('')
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
    setInterimText('')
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
  }, [installLocal])

  const stop = useCallback(() => {
    shouldListenRef.current = false
    manualStopRef.current = true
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
    setInterimText('')
  }, [])

  const reset = useCallback(() => {
    shouldListenRef.current = false
    manualStopRef.current = true
    activeRef.current = false
    gotResultRef.current = false
    networkRetriesRef.current = 0
    restartAttemptsRef.current = 0
    localRejectedRef.current = false
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current)
      restartTimerRef.current = undefined
    }
    try {
      recognitionRef.current?.abort()
    } catch {
      // ignore
    }
    finalTextRef.current = ''
    setFinalTextState('')
    setInterimText('')
    setError(null)
    setListening(false)
  }, [])

  const setText = useCallback((text: string) => {
    finalTextRef.current = text
    setFinalTextState(text)
  }, [])

  return {
    supported,
    listening,
    finalText,
    interimText,
    displayText: `${finalText}${interimText}`,
    error,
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
