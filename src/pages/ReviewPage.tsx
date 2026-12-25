import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Download,
  Info,
  Lightbulb,
  LoaderCircle,
  MessageSquareText,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trash2
} from 'lucide-react'
import { Modal } from '../components/Modal'
import { QuestionReport } from '../components/QuestionReport'
import { ScoreRing } from '../components/ScoreRing'
import { TranscriptPanel, type EvidenceFocus } from '../components/TranscriptPanel'
import { DOMAIN_MAP, TRACK_META } from '../data/domains'
import { useAudioUrls } from '../hooks/useAudioUrls'
import {
  cx,
  downloadText,
  formatDateTime,
  formatScoreDelta
} from '../lib/format'
import {
  findPreviousSessionScore,
  getItemComparison
} from '../lib/history'
import { buildMarkdownReport, markdownFilename } from '../lib/markdown'
import {
  evaluateSession,
  updateFollowUpTranscript,
  updateMainTranscript
} from '../lib/sessionEvaluation'
import { useAppStore } from '../store/appStore'

export function ReviewPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const session = useAppStore((state) =>
    state.sessions.find((candidate) => candidate.id === sessionId)
  )
  const sessions = useAppStore((state) => state.sessions)
  const settings = useAppStore((state) => state.settings)
  const saveSession = useAppStore((state) => state.saveSession)
  const deleteSession = useAppStore((state) => state.deleteSession)
  const createRetrySession = useAppStore((state) => state.createRetrySession)
  const createQuestionPractice = useAppStore((state) => state.createQuestionPractice)
  const showToast = useAppStore((state) => state.showToast)

  const [activeItemId, setActiveItemId] = useState('')
  const [evidenceFocus, setEvidenceFocus] = useState<EvidenceFocus | null>(null)
  const [editingTranscript, setEditingTranscript] = useState(false)
  const [transcriptDraft, setTranscriptDraft] = useState('')
  const [savingTranscript, setSavingTranscript] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [generating, setGenerating] = useState(false)

  const audioUrls = useAudioUrls(session)

  useEffect(() => {
    if (!session) return
    if (!activeItemId || !session.items.some((item) => item.id === activeItemId)) {
      setActiveItemId(session.items[0]?.id ?? '')
    }
  }, [session, activeItemId])

  useEffect(() => {
    setEditingTranscript(false)
    setEvidenceFocus(null)
  }, [activeItemId])

  const activeItem = useMemo(
    () => session?.items.find((item) => item.id === activeItemId) ?? session?.items[0],
    [session, activeItemId]
  )
  const activeIndex = activeItem && session ? session.items.findIndex((item) => item.id === activeItem.id) : 0
  const comparison = useMemo(() => {
    if (!session || !activeItem) return null
    return getItemComparison(sessions, session, activeItem.id)
  }, [sessions, session, activeItem])
  const previousOverall = useMemo(() => {
    if (!session) return null
    return findPreviousSessionScore(sessions, session)
  }, [sessions, session])

  if (!session) {
    return (
      <div className="page centered-state">
        <div className="card empty-card">
          <AlertTriangle size={28} />
          <h1>没有找到这份报告</h1>
          <p>它可能已被删除，或还没有从另一台设备同步过来。</p>
          <button className="button button--primary" onClick={() => navigate('/history')} type="button">
            回到历史记录
          </button>
        </div>
      </div>
    )
  }

  if (session.status !== 'completed') {
    return (
      <div className="page centered-state">
        <div className="card empty-card">
          <MessageSquareText size={28} />
          <h1>这场练习还没交卷</h1>
          <p>完成全部题目并交卷后，才会生成点评。</p>
          <button
            className="button button--primary"
            onClick={() => navigate(`/interview/${session.id}`)}
            type="button"
          >
            继续练习
          </button>
        </div>
      </div>
    )
  }

  const overall = session.overallReview
  const weakestItem =
    session.items.find((item) => item.id === overall?.weakestItemId) ?? session.items[0]

  function handleEvidence(focus: Omit<EvidenceFocus, 'nonce'>) {
    setEvidenceFocus({ ...focus, nonce: Date.now() })
  }

  function handleExport() {
    try {
      downloadText(
        markdownFilename(session!),
        buildMarkdownReport(session!),
        'text/markdown;charset=utf-8'
      )
      showToast('Markdown 报告已导出。', 'success')
    } catch {
      showToast('导出失败，请重试。', 'error')
    }
  }

  function handleRetry(itemId: string) {
    const retry = createRetrySession(session!.id, itemId)
    if (!retry) {
      showToast('没有找到要重练的题目。', 'error')
      return
    }
    navigate(`/interview/${retry.id}`)
  }

  function handleRecommendation(questionId: string) {
    const next = createQuestionPractice(questionId)
    if (!next) {
      showToast('没有找到推荐题目。', 'error')
      return
    }
    navigate(`/interview/${next.id}`)
  }

  async function handleGenerate() {
    if (!session || generating) return
    setGenerating(true)
    try {
      const evaluated = await evaluateSession(session, settings)
      saveSession(evaluated)
    } catch (error) {
      showToast(error instanceof Error ? error.message : '生成失败，请重试。', 'error')
    } finally {
      setGenerating(false)
    }
  }

  function startEditTranscript() {
    if (!activeItem?.mainAnswer) return
    setTranscriptDraft(activeItem.mainAnswer.transcript)
    setEditingTranscript(true)
  }

  async function saveTranscript() {
    if (!activeItem?.mainAnswer) return
    const nextText = transcriptDraft.trim()
    if (nextText.length < 4) {
      showToast('转写内容太短，至少保留一句完整回答。', 'warning')
      return
    }
    setSavingTranscript(true)
    try {
      const updated = updateMainTranscript(session!, activeItem.id, nextText)
      const reEvaluated = await evaluateSession(updated, settings)
      saveSession(reEvaluated)
      setEditingTranscript(false)
      setEvidenceFocus(null)
      showToast('转写已修正，分数与点评已重新生成。', 'success')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '重新评估失败，请重试。', 'error')
    } finally {
      setSavingTranscript(false)
    }
  }

  async function saveFollowUp(followUpId: string, transcript: string) {
    if (!activeItem) return
    if (transcript.length < 4) {
      showToast('追问转写太短，至少保留一句完整回答。', 'warning')
      return
    }
    setSavingTranscript(true)
    try {
      const updated = updateFollowUpTranscript(session!, activeItem.id, followUpId, transcript)
      const reEvaluated = await evaluateSession(updated, settings)
      saveSession(reEvaluated)
      setEvidenceFocus(null)
      showToast('追问转写已修正，报告已重新生成。', 'success')
    } catch (error) {
      showToast(error instanceof Error ? error.message : '重新评估失败，请重试。', 'error')
    } finally {
      setSavingTranscript(false)
    }
  }

  async function confirmDelete() {
    await deleteSession(session!.id)
    setDeleteModalOpen(false)
    showToast('这场练习及其录音已彻底删除。', 'success')
    navigate('/history')
  }

  const evaluationNote = session.items.find((item) => item.evaluation?.engineNote)?.evaluation?.engineNote
  const engine = session.items.some((item) => item.evaluation?.engine === 'ai') ? 'AI 诊断' : '本地规则引擎'

  return (
    <div className="page review-page">
      <header className="review-topbar">
        <button className="button button--ghost button--small" onClick={() => navigate('/history')} type="button">
          <ArrowLeft size={16} />
          历史记录
        </button>
        <div className="review-topbar__title">
          <span className="eyebrow">模拟面试报告</span>
          <h1>{session.title}</h1>
          <div>
            <span>
              <CalendarDays size={14} />
              {formatDateTime(session.startedAt)}
            </span>
            <span>{session.items.length} 题</span>
            <span>追问上限 {session.config.followUpLimit}/题</span>
          </div>
        </div>
        <div className="review-topbar__actions">
          <button className="button button--ghost button--small" onClick={handleExport} type="button">
            <Download size={16} />
            导出 Markdown
          </button>
          <button
            className="icon-button icon-button--danger"
            onClick={() => setDeleteModalOpen(true)}
            title="删除这场练习"
            type="button"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </header>

      {!overall ? (
        <section className="card empty-card review-generate-card">
          <Sparkles size={28} />
          <h2>这份练习还没有点评</h2>
          <p>生成后会包含四轨评分、开头 30 秒、口语速览、术语命中与重练推荐。</p>
          <button
            className="button button--primary"
            onClick={() => void handleGenerate()}
            disabled={generating}
            type="button"
          >
            {generating ? <LoaderCircle size={17} className="spin" /> : <Sparkles size={17} />}
            {generating ? '正在生成…' : '生成诊断'}
          </button>
        </section>
      ) : (
        <>
          {evaluationNote && (
            <div className="engine-note">
              <Info size={16} />
              <span>{evaluationNote}</span>
            </div>
          )}

          <section className="card review-hero">
            <div className="review-hero__score">
              <ScoreRing score={overall.totalScore} size={176} stroke={13} />
              <div className="engine-pill">
                <span className={cx('engine-dot', engine === 'AI 诊断' && 'is-ai')} />
                {engine} · 标准 v1.0
              </div>
              {previousOverall && (
                <span
                  className={cx(
                    'overall-compare',
                    overall.totalScore >= previousOverall.score ? 'is-up' : 'is-down'
                  )}
                >
                  比上次 {formatScoreDelta(overall.totalScore - previousOverall.score)}
                </span>
              )}
            </div>

            <div className="review-hero__body">
              <div className="review-hero__heading">
                <div>
                  <span className="eyebrow">整场总评</span>
                  <h2>{overall.summary}</h2>
                </div>
                <span className="role-chip">{session.config.roleName}</span>
              </div>

              <div className="average-tracks">
                {TRACK_META.map((meta) => (
                  <div key={meta.key} className={`average-track average-track--${meta.key}`}>
                    <div>
                      <span>{meta.name}</span>
                      <strong>{overall.trackAverages[meta.key].toFixed(1)}</strong>
                    </div>
                    <div className="average-track__bar">
                      <span style={{ width: `${(overall.trackAverages[meta.key] / 5) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="review-hero__meta">
                <span>
                  <CheckCircle2 size={15} />
                  四轨评分 · 每条带证据
                </span>
                <span>
                  <MessageSquareText size={15} />
                  开头 30 秒 / 口语速览 / 术语命中
                </span>
              </div>
            </div>
          </section>

          <div className="overall-grid">
            <section className="card common-issues-card">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">跨题共性</span>
                  <h2>这场最值得改的</h2>
                </div>
                <Target size={21} className="heading-icon" />
              </div>
              <div className="common-issues-list">
                {overall.commonIssues.map((issue, index) => (
                  <article key={`${issue.title}-${index}`}>
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <h3>{issue.title}</h3>
                      <p>{issue.detail}</p>
                      <small>涉及第 {issue.questionOrders.join('、')} 题</small>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <div className="overall-side">
              <section className="card next-habit-card">
                <div className="next-habit-card__icon">
                  <Lightbulb size={21} />
                </div>
                <div>
                  <span className="eyebrow">下一场只改一个习惯</span>
                  <h3>{overall.nextHabit}</h3>
                </div>
              </section>

              <section className="card knowledge-overview-card">
                <div className="section-heading section-heading--tight">
                  <div>
                    <span className="eyebrow">知识覆盖</span>
                    <h3>{overall.knowledge.total} 个必答要点</h3>
                  </div>
                </div>
                <div className="knowledge-counts">
                  <span className="is-ok"><b>{overall.knowledge.correct}</b>讲对</span>
                  <span className="is-warn"><b>{overall.knowledge.partial}</b>没讲透</span>
                  <span className="is-miss"><b>{overall.knowledge.missing}</b>没讲到</span>
                  <span className="is-follow"><b>{overall.knowledge.followUp}</b>追问补上</span>
                  {overall.knowledge.wrong > 0 && (
                    <span className="is-bad"><b>{overall.knowledge.wrong}</b>讲错</span>
                  )}
                </div>
              </section>
            </div>
          </div>

          <section className="card weakest-card">
            <div className="weakest-card__badge">
              <span className="eyebrow">重练最弱一题</span>
              <span className="domain-badge">{DOMAIN_MAP[weakestItem.question.domain].name}</span>
            </div>
            <div className="weakest-card__body">
              <div>
                <h2>{weakestItem.question.prompt}</h2>
                <p>
                  {weakestItem.evaluation?.summary ?? '这一题得分最低，重练后会自动对比四轨变化。'}
                </p>
              </div>
              <div className="weakest-card__meta">
                <span>
                  上次 <b>{weakestItem.evaluation?.overallScore.toFixed(1) ?? '—'}</b> 分
                </span>
                <button
                  className="button button--primary button--large"
                  onClick={() => handleRetry(weakestItem.id)}
                  type="button"
                >
                  <RotateCcw size={18} />
                  重练最弱一题
                </button>
              </div>
            </div>
          </section>

          {overall.recommendations.length > 0 && (
            <section className="card recommendations-card">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">下一次练什么</span>
                  <h2>按薄弱项推荐的题</h2>
                </div>
              </div>
              <div className="recommendation-list">
                {overall.recommendations.map((recommendation, index) => (
                  <button
                    key={recommendation.questionId}
                    className="recommendation-item"
                    onClick={() => handleRecommendation(recommendation.questionId)}
                    type="button"
                  >
                    <span className="recommendation-item__index">0{index + 1}</span>
                    <span className="recommendation-item__body">
                      <small>{DOMAIN_MAP[recommendation.domain].name}</small>
                      <strong>{recommendation.prompt}</strong>
                      <em>{recommendation.reason}</em>
                    </span>
                    <span className="recommendation-item__action">
                      练这题 <ArrowRight size={16} />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="question-section">
            <div className="question-tabs" role="tablist" aria-label="单题点评">
              {session.items.map((item, index) => (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={item.id === activeItem?.id}
                  className={cx('question-tab', item.id === activeItem?.id && 'is-active')}
                  onClick={() => setActiveItemId(item.id)}
                  type="button"
                >
                  <span>Q{index + 1}</span>
                  <strong>{item.evaluation?.overallScore.toFixed(0) ?? '—'}</strong>
                  <small>{DOMAIN_MAP[item.question.domain].shortName}</small>
                </button>
              ))}
            </div>

            {activeItem && (
              <>
                <div className="active-question-head">
                  <div>
                    <span className="eyebrow">
                      第 {activeIndex + 1} 题 · {DOMAIN_MAP[activeItem.question.domain].name}
                    </span>
                    <h2>{activeItem.question.prompt}</h2>
                  </div>
                  <button
                    className="button button--ghost"
                    onClick={() => handleRetry(activeItem.id)}
                    type="button"
                  >
                    <RotateCcw size={16} />
                    重练这题
                  </button>
                </div>

                <QuestionReport
                  item={activeItem}
                  questionNumber={activeIndex + 1}
                  comparison={comparison}
                  onEvidence={handleEvidence}
                />

                <TranscriptPanel
                  item={activeItem}
                  audioUrls={audioUrls}
                  focus={evidenceFocus}
                  onFocus={setEvidenceFocus}
                  editing={editingTranscript}
                  draft={transcriptDraft}
                  saving={savingTranscript}
                  onEdit={startEditTranscript}
                  onSaveFollowUp={saveFollowUp}
                  onDraftChange={setTranscriptDraft}
                  onSave={() => void saveTranscript()}
                  onCancel={() => setEditingTranscript(false)}
                />
              </>
            )}
          </section>
        </>
      )}

      <Modal
        open={deleteModalOpen}
        title="彻底删除这场练习？"
        description="这场练习的文字、评分、点评和本机录音都会删除，且无法恢复。其他设备同步后也会删除。"
        confirmLabel="删除这场练习"
        cancelLabel="先留着"
        danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteModalOpen(false)}
      />
    </div>
  )
}
