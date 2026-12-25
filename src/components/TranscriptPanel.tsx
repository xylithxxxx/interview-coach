import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, Pencil, Save, X } from 'lucide-react'
import type { AttemptComparison, SessionItem } from '../types'
import { cx, formatDuration } from '../lib/format'
import { buildSentenceRefs } from '../lib/speechMetrics'

export interface EvidenceFocus {
  attemptId?: string
  quote?: string
  timestampMs?: number | null
  nonce: number
}

interface TranscriptPanelProps {
  item: SessionItem
  audioUrls: Record<string, string>
  focus: EvidenceFocus | null
  onFocus: (focus: EvidenceFocus) => void
  editing: boolean
  draft: string
  saving: boolean
  onEdit: () => void
  onSaveFollowUp: (followUpId: string, transcript: string) => Promise<void> | void
  onDraftChange: (value: string) => void
  onSave: () => void
  onCancel: () => void
}

export function TranscriptPanel({
  item,
  audioUrls,
  focus,
  onFocus,
  editing,
  draft,
  saving,
  onEdit,
  onSaveFollowUp,
  onDraftChange,
  onSave,
  onCancel
}: TranscriptPanelProps) {
  const panelRef = useRef<HTMLElement | null>(null)
  const [editingFollowUpId, setEditingFollowUpId] = useState<string | null>(null)
  const [followUpDraft, setFollowUpDraft] = useState('')

  useEffect(() => {
    setEditingFollowUpId(null)
    setFollowUpDraft('')
  }, [item.id])

  useEffect(() => {
    if (!focus) return
    const panel = panelRef.current
    if (!panel) return
    panel.scrollIntoView({ behavior: 'smooth', block: 'center' })

    if (!focus.attemptId || focus.timestampMs === null || focus.timestampMs === undefined) return
    const audio = panel.querySelector<HTMLAudioElement>(
      `audio[data-attempt-id="${focus.attemptId}"]`
    )
    if (!audio) return
    const seconds = Math.max(0, focus.timestampMs / 1000)
    const seekAndPlay = () => {
      try {
        audio.currentTime = seconds
        void audio.play().catch(() => undefined)
      } catch {
        // 某些浏览器在元数据未加载前不能 seek，忽略即可
      }
    }
    if (audio.readyState >= 1) seekAndPlay()
    else audio.addEventListener('loadedmetadata', seekAndPlay, { once: true })
  }, [focus])

  function focusSentence(attemptId: string, quote: string, timestampMs: number | null) {
    onFocus({ attemptId, quote, timestampMs, nonce: Date.now() })
  }

  return (
    <section className="card transcript-panel" ref={panelRef} id="transcript-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">证据可回放</span>
          <h2>原话与录音</h2>
        </div>
        {!editing && item.mainAnswer && (
          <button className="button button--ghost button--small" onClick={onEdit} type="button">
            <Pencil size={15} />
            修正转写
          </button>
        )}
      </div>
      <p className="section-subtitle">
        点击任意句子或上方证据，会定位到对应原话；有录音时同时跳转到时间点。
      </p>

      {item.mainAnswer && (
        <div className="transcript-attempt">
          <div className="transcript-attempt__header">
            <div>
              <strong>主答</strong>
              <span>
                <Clock3 size={13} />
                {formatDuration(item.mainAnswer.durationMs)}
                {item.mainAnswer.durationEstimated ? ' · 估算' : ''}
              </span>
            </div>
            {item.mainAnswer.audioId && audioUrls[item.mainAnswer.audioId] ? (
              <audio
                controls
                preload="metadata"
                src={audioUrls[item.mainAnswer.audioId]}
                data-attempt-id={item.mainAnswer.id}
                className="transcript-audio"
              />
            ) : (
              <span className="no-audio-label">
                {item.mainAnswer.inputMode === 'text' ? '文字作答，无录音' : '未保留录音'}
              </span>
            )}
          </div>

          {editing ? (
            <div className="transcript-editor">
              <textarea
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                rows={7}
                className="answer-textarea"
              />
              <div className="transcript-editor__footer">
                <span>只修正识别错字；保存后会按新转写重新评分。</span>
                <div>
                  <button
                    className="button button--ghost button--small"
                    onClick={onCancel}
                    disabled={saving}
                    type="button"
                  >
                    <X size={15} />
                    取消
                  </button>
                  <button
                    className="button button--primary button--small"
                    onClick={onSave}
                    disabled={saving || draft.trim().length < 4}
                    type="button"
                  >
                    {saving ? '重新评估中…' : (
                      <>
                        <Save size={15} />
                        保存并重评
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <TranscriptText
              attemptId={item.mainAnswer.id}
              transcript={item.mainAnswer.transcript}
              durationMs={item.mainAnswer.durationMs}
              durationEstimated={item.mainAnswer.durationEstimated}
              focus={focus}
              onSentenceClick={focusSentence}
            />
          )}
        </div>
      )}

      {item.followUps.map((followUp, index) => (
        <div className="transcript-attempt transcript-attempt--followup" key={followUp.id}>
          <div className="transcript-attempt__header">
            <div>
              <strong>追问 {index + 1}</strong>
              <span className="transcript-followup-question">{followUp.prompt}</span>
            </div>
            <div className="transcript-attempt__tools">
              {followUp.audioId && audioUrls[followUp.audioId] ? (
                <audio
                  controls
                  preload="metadata"
                  src={audioUrls[followUp.audioId]}
                  data-attempt-id={followUp.id}
                  className="transcript-audio"
                />
              ) : (
                <span className="no-audio-label">
                  {followUp.skipped ? '已跳过' : '未保留录音'}
                </span>
              )}
              {!followUp.skipped && editingFollowUpId !== followUp.id && (
                <button
                  className="button button--ghost button--small"
                  onClick={() => {
                    setEditingFollowUpId(followUp.id)
                    setFollowUpDraft(followUp.transcript)
                  }}
                  disabled={saving}
                  type="button"
                >
                  <Pencil size={14} />
                  修正
                </button>
              )}
            </div>
          </div>
          {followUp.skipped ? (
            <p className="transcript-skipped">你选择了跳过这次追问。</p>
          ) : editingFollowUpId === followUp.id ? (
            <div className="transcript-editor">
              <textarea
                value={followUpDraft}
                onChange={(event) => setFollowUpDraft(event.target.value)}
                rows={4}
                className="answer-textarea"
              />
              <div className="transcript-editor__footer">
                <span>保存后会按修正后的追问转写重新评分。</span>
                <div>
                  <button
                    className="button button--ghost button--small"
                    onClick={() => {
                      setEditingFollowUpId(null)
                      setFollowUpDraft('')
                    }}
                    disabled={saving}
                    type="button"
                  >
                    <X size={15} />
                    取消
                  </button>
                  <button
                    className="button button--primary button--small"
                    disabled={saving || followUpDraft.trim().length < 4}
                    onClick={() => {
                      void Promise.resolve(
                        onSaveFollowUp(followUp.id, followUpDraft.trim())
                      ).then(() => setEditingFollowUpId(null))
                    }}
                    type="button"
                  >
                    {saving ? '重新评估中…' : (
                      <>
                        <Save size={15} />
                        保存并重评
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <TranscriptText
              attemptId={followUp.id}
              transcript={followUp.transcript}
              durationMs={followUp.durationMs}
              durationEstimated={followUp.durationEstimated}
              focus={focus}
              onSentenceClick={focusSentence}
            />
          )}
        </div>
      ))}
    </section>
  )
}

function TranscriptText({
  attemptId,
  transcript,
  durationMs,
  durationEstimated,
  focus,
  onSentenceClick
}: {
  attemptId: string
  transcript: string
  durationMs: number
  durationEstimated: boolean
  focus: EvidenceFocus | null
  onSentenceClick: (attemptId: string, quote: string, timestampMs: number | null) => void
}) {
  const refs = buildSentenceRefs(transcript, durationMs, durationEstimated, attemptId, 500)
  if (!refs.length) {
    return <p className="transcript-empty">（没有可显示的原话）</p>
  }

  const normalizedFocusQuote = normalize(focus?.quote ?? '')
  return (
    <p className="transcript-text">
      {refs.map((ref, index) => {
        const sentence = normalize(ref.quote)
        const highlighted =
          focus?.attemptId === attemptId &&
          Boolean(normalizedFocusQuote) &&
          (sentence.includes(normalizedFocusQuote) ||
            normalizedFocusQuote.includes(sentence) ||
            (focus.timestampMs !== null &&
              focus.timestampMs !== undefined &&
              ref.timestampMs !== null &&
              Math.abs(ref.timestampMs - focus.timestampMs) <= 900 && sentence.length >= 8))
        return (
          <span key={`${attemptId}-${index}`} className="transcript-sentence-wrap">
            <button
              type="button"
              className={cx('transcript-sentence', highlighted && 'is-highlighted')}
              onClick={() => onSentenceClick(attemptId, ref.quote, ref.timestampMs)}
            >
              {ref.quote}
            </button>
            <span className="transcript-punctuation">。</span>
          </span>
        )
      })}
    </p>
  )
}

function normalize(text: string): string {
  return text.replace(/[\s，。！？、,.!?；;：:]/g, '').toLowerCase()
}
