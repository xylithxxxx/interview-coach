import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AudioLines,
  Check,
  Keyboard,
  Mic,
  RotateCcw,
  Send,
  Square,
  TriangleAlert
} from 'lucide-react'
import { formatDuration } from '../lib/format'
import { useMediaRecorder } from '../hooks/useMediaRecorder'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'

export interface AnswerSubmission {
  transcript: string
  durationMs: number
  durationEstimated: boolean
  inputMode: 'speech' | 'text'
  blob: Blob | null
}

interface AnswerComposerProps {
  submitLabel?: string
  onSubmit: (submission: AnswerSubmission) => Promise<void> | void
  onSkip?: () => void
  skipLabel?: string
  initialMode?: 'choose' | 'text' | 'speech'
}

const MIN_CHARS = 8

export function AnswerComposer({
  submitLabel = '提交回答',
  onSubmit,
  onSkip,
  skipLabel = '跳过这题追问',
  initialMode = 'choose'
}: AnswerComposerProps) {
  const [mode, setMode] = useState<'choose' | 'text' | 'speech'>(initialMode)
  const [textDraft, setTextDraft] = useState('')
  const [speechStarted, setSpeechStarted] = useState(initialMode === 'speech')
  const [speechStopped, setSpeechStopped] = useState(false)
  const [finalBlob, setFinalBlob] = useState<Blob | null>(null)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [finishing, setFinishing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [validation, setValidation] = useState<string | null>(null)
  const startAtRef = useRef<number | null>(null)
  const timerRef = useRef<number | undefined>(undefined)

  const speech = useSpeechRecognition()
  const recorder = useMediaRecorder()

  const currentText = mode === 'text' ? textDraft : speech.finalText
  const charCount = currentText.trim().length
  const liveText = `${speech.finalText}${speech.interimText}`

  const waveformBars = useMemo(() => Array.from({ length: 18 }, (_, index) => index), [])

  useEffect(() => {
    if (initialMode === 'speech') {
      startListening()
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function beginTimer() {
    if (timerRef.current) window.clearInterval(timerRef.current)
    startAtRef.current = Date.now()
    setElapsedMs(0)
    timerRef.current = window.setInterval(() => {
      if (startAtRef.current) setElapsedMs(Date.now() - startAtRef.current)
    }, 200)
  }

  function endTimer(): number {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = undefined
    }
    if (!startAtRef.current) return elapsedMs
    const value = Date.now() - startAtRef.current
    setElapsedMs(value)
    startAtRef.current = null
    return value
  }

  function startListening() {
    setMode('speech')
    setValidation(null)
    setSpeechStarted(true)
    setSpeechStopped(false)
    setFinishing(false)
    setFinalBlob(null)
    speech.reset()
    recorder.reset()
    beginTimer()
    speech.start()
    void recorder.start()
  }

  async function finishListening() {
    if (!speechStarted || finishing || speechStopped) return
    setFinishing(true)
    endTimer()
    speech.stop()
    const blob = await recorder.stop()
    setFinalBlob(blob)
    setFinishing(false)
    setSpeechStopped(true)
  }

  async function handleInstallLocal() {
    const installed = await speech.installLocal()
    // 还在录音阶段时，语言包就绪后立刻用端侧识别把后面的字幕接上。
    if (installed && speechStarted && !speechStopped && !finishing) speech.start()
  }

  function renderSpeechNotice() {
    if (!speech.installingLocal && !speech.error && !speech.notice) return null
    return (
      <>
        {speech.installingLocal && (
          <div className="inline-alert inline-alert--info">
            <AudioLines size={16} />
            <span>正在下载本地语音识别语言包（仅首次需要，约 30 秒；完成后改用本机识别，不再依赖云端）。</span>
          </div>
        )}
        {speech.notice && (
          <div className="inline-alert inline-alert--info">
            <AudioLines size={16} />
            <span>{speech.notice}</span>
          </div>
        )}
        {speech.error && (
          <div className="inline-alert inline-alert--warn">
            <TriangleAlert size={16} />
            <span>
              {speech.error}
              {speech.canInstallLocal && !speech.installingLocal && (
                <button
                  className="button button--ghost button--small inline-alert__action"
                  onClick={() => void handleInstallLocal()}
                  type="button"
                >
                  下载本地语音识别语言包
                </button>
              )}
            </span>
          </div>
        )}
      </>
    )
  }

  function resetSpeech() {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = undefined
    startAtRef.current = null
    speech.reset()
    recorder.reset()
    setFinalBlob(null)
    setElapsedMs(0)
    setSpeechStarted(false)
    setSpeechStopped(false)
    setFinishing(false)
    setValidation(null)
    setMode('speech')
  }

  function switchToText() {
    if (speechStarted && !speechStopped) {
      speech.stop()
      void recorder.stop()
    }
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = undefined
    startAtRef.current = null
    setMode('text')
    // stop() 之后浏览器补发的 onend 会把还在滚动（interim）的字幕并进 finalText，别把它丢了。
    setTextDraft(speech.finalText || speech.interimText || textDraft)
    setValidation(null)
  }

  async function submitText() {
    const transcript = textDraft.trim()
    if (transcript.length < MIN_CHARS) {
      setValidation('再多写一点：至少说清楚一个完整判断或理由。')
      return
    }
    setSubmitting(true)
    setValidation(null)
    try {
      await onSubmit({
        transcript,
        durationMs: 0,
        durationEstimated: true,
        inputMode: 'text',
        blob: null
      })
    } catch (error) {
      setValidation(error instanceof Error ? error.message : '提交失败，请重试。')
    } finally {
      setSubmitting(false)
    }
  }

  async function submitSpeech() {
    const transcript = speech.finalText.trim()
    if (transcript.length < MIN_CHARS) {
      setValidation('转写内容太短。你可以直接补几句，或重录本题。')
      return
    }
    setSubmitting(true)
    setValidation(null)
    try {
      await onSubmit({
        transcript,
        durationMs: elapsedMs,
        durationEstimated: false,
        inputMode: 'speech',
        blob: finalBlob ?? recorder.blob
      })
    } catch (error) {
      setValidation(error instanceof Error ? error.message : '提交失败，请重试。')
    } finally {
      setSubmitting(false)
    }
  }

  function handleTextKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      void submitText()
    }
  }

  function handleSpeechTextKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      void submitSpeech()
    }
  }

  return (
    <div className="answer-composer">
      {mode === 'choose' && (
        <div className="answer-choose">
          <button className="mic-cta" onClick={startListening} type="button">
            <span className="mic-cta__icon">
              <Mic size={28} />
            </span>
            <span>
              <strong>开始说</strong>
              <small>边说边出字幕 · 可回看修改</small>
            </span>
          </button>
          <button className="text-mode-link" onClick={() => setMode('text')} type="button">
            <Keyboard size={16} />
            直接打字作答
          </button>
          <p className="answer-choose__hint">
            面试阶段只记录回答，不显示分数、评价或对错提示。
          </p>
        </div>
      )}

      {mode === 'text' && (
        <div className="answer-text-stage">
          <label className="field-label" htmlFor="text-answer">
            你的回答
          </label>
          <textarea
            id="text-answer"
            className="answer-textarea"
            value={textDraft}
            onChange={(event) => {
              setTextDraft(event.target.value)
              setValidation(null)
            }}
            onKeyDown={handleTextKeyDown}
            placeholder="像真正面试一样，先给结论，再分点说清楚。"
            rows={8}
            autoFocus
          />
          <div className="answer-meta-row">
            <span>{textDraft.trim().length} 字</span>
            <span>文字作答按估算语速统计口语数据</span>
          </div>
          {validation && (
            <div className="inline-alert inline-alert--warn">
              <TriangleAlert size={16} />
              {validation}
            </div>
          )}
          <div className="answer-actions">
            <button className="button button--ghost" onClick={() => setMode('choose')} type="button">
              返回语音作答
            </button>
            <button
              className="button button--primary"
              onClick={() => void submitText()}
              disabled={submitting}
              type="button"
            >
              <Send size={16} />
              {submitting ? '正在保存…' : submitLabel}
            </button>
          </div>
        </div>
      )}

      {mode === 'speech' && !speechStarted && (
        <div className="answer-choose answer-choose--compact">
          <button className="mic-cta" onClick={startListening} type="button">
            <span className="mic-cta__icon">
              <Mic size={26} />
            </span>
            <span>
              <strong>开始说</strong>
              <small>点击后直接开口，字幕会实时出现</small>
            </span>
          </button>
          <button className="text-mode-link" onClick={switchToText} type="button">
            <Keyboard size={16} />
            改用文字作答
          </button>
        </div>
      )}

      {mode === 'speech' && speechStarted && !speechStopped && (
        <div className="recording-stage">
          <div className="recording-stage__top">
            <div className="recording-pill">
              <span className="recording-dot" />
              {recorder.recording ? '正在录音' : recorder.preparing ? '正在准备麦克风' : '正在听你说'}
              {speech.engine === 'local' && (
                <span className="recording-pill__engine" title="语音在本机识别，不上传云端">
                  本地识别
                </span>
              )}
            </div>
            <span className="recording-timer">{formatDuration(elapsedMs)}</span>
          </div>

          <div className="waveform" aria-hidden="true">
            {waveformBars.map((bar) => (
              <span
                key={bar}
                style={{
                  animationDelay: `${(bar % 7) * -0.13}s`,
                  height: `${18 + ((bar * 7) % 28)}px`
                }}
              />
            ))}
          </div>

          <div className={`live-transcript ${liveText ? '' : 'live-transcript--empty'}`}>
            {liveText ? (
              <>
                <span>{speech.finalText}</span>
                <span className="live-transcript__interim">{speech.interimText}</span>
              </>
            ) : (
              <span>直接开口说，字幕会出现在这里…</span>
            )}
          </div>

          {!speech.supported && (
            <div className="inline-alert inline-alert--info">
              <AudioLines size={16} />
              当前浏览器不支持实时字幕（建议用 Chrome 或 Edge）；录音仍可保存，答完后可手动输入或修改文字。
            </div>
          )}
          {renderSpeechNotice()}
          {recorder.error && (
            <div className="inline-alert inline-alert--warn">
              <TriangleAlert size={16} />
              {recorder.error}
            </div>
          )}

          <div className="answer-actions answer-actions--center">
            <button className="button button--ghost" onClick={resetSpeech} type="button">
              <RotateCcw size={16} />
              取消重录
            </button>
            <button
              className="button button--primary button--done"
              onClick={() => void finishListening()}
              disabled={finishing}
              type="button"
            >
              <Square size={15} fill="currentColor" />
              {finishing ? '正在收尾…' : '答完了'}
            </button>
          </div>
        </div>
      )}

      {mode === 'speech' && speechStarted && speechStopped && (
        <div className="speech-review-stage">
          <div className="speech-review-stage__header">
            <div>
              <span className="eyebrow">已记录 · {formatDuration(elapsedMs)}</span>
              <h3>回看转写，改掉识别错的词</h3>
            </div>
            <button className="button button--ghost button--small" onClick={resetSpeech} type="button">
              <RotateCcw size={15} />
              重录本题
            </button>
          </div>

          {recorder.audioUrl && (
            <audio className="answer-audio" controls src={recorder.audioUrl}>
              当前浏览器不支持播放这段录音。
            </audio>
          )}

          <textarea
            className="answer-textarea"
            value={speech.finalText}
            onChange={(event) => {
              speech.setText(event.target.value)
              setValidation(null)
            }}
            onKeyDown={handleSpeechTextKeyDown}
            placeholder="没有识别到字幕？可以直接在这里输入你的回答。"
            rows={8}
          />
          <div className="answer-meta-row">
            <span>{speech.finalText.trim().length} 字</span>
            <span>不改意思，只修正错别字和专业名词</span>
          </div>

          {renderSpeechNotice()}
          {validation && (
            <div className="inline-alert inline-alert--warn">
              <TriangleAlert size={16} />
              {validation}
            </div>
          )}

          <div className="answer-actions">
            <button className="button button--ghost" onClick={switchToText} type="button">
              <Keyboard size={16} />
              改用文字
            </button>
            <button
              className="button button--primary"
              onClick={() => void submitSpeech()}
              disabled={submitting}
              type="button"
            >
              <Check size={17} />
              {submitting ? '正在保存…' : submitLabel}
            </button>
          </div>
        </div>
      )}

      {onSkip && (
        <button className="skip-link" onClick={onSkip} type="button">
          {skipLabel}
        </button>
      )}
    </div>
  )
}
