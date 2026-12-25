import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  CornerDownRight,
  Gauge,
  Info,
  MessageSquareText,
  Play,
  Quote,
  Sparkles,
  Target
} from 'lucide-react'
import type {
  AttemptComparison,
  EvidenceRef,
  KnowledgeCheck,
  SessionItem,
  TrackKey
} from '../types'
import { STATUS_META, TRACK_META } from '../data/domains'
import { cx, formatDuration, formatScoreDelta } from '../lib/format'
import { ScoreRing } from './ScoreRing'
import { TrackBars } from './TrackBars'
import type { EvidenceFocus } from './TranscriptPanel'

interface QuestionReportProps {
  item: SessionItem
  questionNumber: number
  comparison: AttemptComparison | null
  onEvidence: (focus: Omit<EvidenceFocus, 'nonce'>) => void
}

export function QuestionReport({
  item,
  questionNumber,
  comparison,
  onEvidence
}: QuestionReportProps) {
  const evaluation = item.evaluation
  if (!evaluation) {
    return (
      <section className="card report-empty">
        <h2>这道题还没有生成点评</h2>
        <p>返回并重新交卷后，会生成完整报告。</p>
      </section>
    )
  }

  const focusEvidence = (evidence: EvidenceRef) =>
    onEvidence({
      attemptId: evidence.attemptId,
      quote: evidence.quote,
      timestampMs: evidence.timestampMs
    })

  return (
    <div className="question-report-stack">
      <section className="card report-overview">
        <div className="report-overview__head">
          <ScoreRing score={evaluation.overallScore} size={138} stroke={11} compact />
          <div className="report-overview__copy">
            <div className="report-overview__meta">
              <span className="eyebrow">第 {questionNumber} 题 · 一句话结论</span>
              {comparison && (
                <span
                  className={cx(
                    'compare-pill',
                    comparison.delta >= 0 ? 'compare-pill--up' : 'compare-pill--down'
                  )}
                >
                  {comparison.delta >= 0 ? '↑' : '↓'} 比上次 {formatScoreDelta(comparison.delta)}
                </span>
              )}
            </div>
            <h2>{evaluation.summary}</h2>
            <div className="mini-track-pills">
              {TRACK_META.map((meta) => (
                <span key={meta.key} className={`mini-track mini-track--${meta.key}`}>
                  {meta.name.split(' · ')[0]}
                  <b>{evaluation.tracks[meta.key].score.toFixed(1)}</b>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="opening-block">
          <div className="opening-block__heading">
            <div>
              <span className="eyebrow">开头 30 秒</span>
              <h3>你的前三句原话</h3>
            </div>
            <span
              className={cx(
                'opening-verdict',
                evaluation.opening30s.verdict === 'good'
                  ? 'opening-verdict--good'
                  : 'opening-verdict--warn'
              )}
            >
              {evaluation.opening30s.verdict === 'good' ? '✓ 第 1 句给了结论' : '⚠ 第 1 句没给结论'}
            </span>
          </div>
          {evaluation.opening30s.sentences.length ? (
            <div className="opening-sentences">
              {evaluation.opening30s.sentences.map((sentence, index) => (
                <button
                  key={`${sentence.quote}-${index}`}
                  className="opening-sentence"
                  onClick={() => focusEvidence(sentence)}
                  type="button"
                >
                  <span className="opening-sentence__index">0{index + 1}</span>
                  <span className="opening-sentence__quote">“{sentence.quote}”</span>
                  {sentence.timestampMs !== null && (
                    <span className="quote-time">
                      <Play size={11} fill="currentColor" />
                      {formatDuration(sentence.timestampMs)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="muted-copy">本题没有可识别的开头原话。</p>
          )}
          <p className="opening-comment">{evaluation.opening30s.comment}</p>
        </div>

        <div className="overview-tracks">
          <div className="section-heading section-heading--tight">
            <div>
              <span className="eyebrow">四轨评分</span>
              <h3>分数与证据</h3>
            </div>
            <span className="version-badge">标准 v{ evaluation.standardVersion }</span>
          </div>
          <TrackBars tracks={evaluation.tracks} deltas={comparison?.trackDeltas} />

          <div className="track-evidence-grid">
            {TRACK_META.map((meta) => {
              const track = evaluation.tracks[meta.key]
              const evidence = track.evidence[0]
              return (
                <article key={meta.key} className={`track-evidence track-evidence--${meta.key}`}>
                  <div className="track-evidence__head">
                    <strong>{meta.name}</strong>
                    <span>{track.score.toFixed(1)} / 5</span>
                  </div>
                  <p>{track.comment}</p>
                  {evidence && (
                    <button
                      className="evidence-quote evidence-quote--small"
                      onClick={() => focusEvidence(evidence)}
                      type="button"
                    >
                      <Quote size={13} />
                      <span>{evidence.quote}</span>
                      {evidence.timestampMs !== null && (
                        <em>{formatDuration(evidence.timestampMs)}</em>
                      )}
                    </button>
                  )}
                </article>
              )
            })}
          </div>
        </div>
      </section>

      <section className="card report-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">先改最值钱的</span>
            <h2>关键失分点</h2>
          </div>
          <span className="count-badge">{evaluation.keyLosses.length} 条</span>
        </div>
        {evaluation.keyLosses.length ? (
          <div className="loss-list">
            {evaluation.keyLosses.map((loss, index) => (
              <article className="loss-item" key={loss.id}>
                <span className="loss-item__index">{String(index + 1).padStart(2, '0')}</span>
                <div className="loss-item__body">
                  <div className="loss-item__head">
                    <h3>{loss.title}</h3>
                    <span className={`track-tag track-tag--${loss.category}`}>
                      {TRACK_META.find((meta) => meta.key === loss.category)?.name.split(' · ')[0]}
                    </span>
                  </div>
                  <button
                    className="evidence-quote"
                    onClick={() =>
                      onEvidence({
                        attemptId: loss.attemptId,
                        quote: loss.quote,
                        timestampMs: loss.timestampMs
                      })
                    }
                    type="button"
                  >
                    <Quote size={15} />
                    <span>“{loss.quote}”</span>
                    {loss.timestampMs !== null && (
                      <em>
                        <Play size={11} fill="currentColor" />
                        {formatDuration(loss.timestampMs)}
                      </em>
                    )}
                  </button>
                  <div className="loss-item__rows">
                    <p>
                      <span className="row-label row-label--problem">问题</span>
                      {loss.problem}
                    </p>
                    <p className="loss-better">
                      <span className="row-label row-label--better">改法</span>
                      {loss.better}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="positive-empty">
            <CheckCircle2 size={20} />
            <p>这次没有必须优先修正的失分点。下一步可以补边界或反例。</p>
          </div>
        )}
      </section>

      <div className="report-duo report-duo--diagnosis">
        <section className="card report-block">
          <div className="section-heading">
            <div>
              <span className="eyebrow">面试官怎么听</span>
              <h2>表达诊断</h2>
            </div>
          </div>
          <div className="diagnosis-list">
            {evaluation.expressionDiagnosis.map((diagnosis, index) => (
              <article className="diagnosis-item" key={`${diagnosis.area}-${index}`}>
                <span className="diagnosis-area">{diagnosis.area}</span>
                <div>
                  <p className="diagnosis-phenomenon">{diagnosis.phenomenon}</p>
                  <p className="diagnosis-effect">
                    <CornerDownRight size={15} />
                    {diagnosis.listenerEffect}
                  </p>
                  <p className="diagnosis-rewrite">
                    <span>改写示范</span>
                    {diagnosis.rewrite}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="card speech-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">从转写统计</span>
              <h2>口语速览</h2>
            </div>
            {comparison && (
              <span className="compare-tag">
                对比上次
              </span>
            )}
          </div>
          <div className="speech-stats">
            <div className="speech-stat">
              <span className="speech-stat__icon speech-stat__icon--filler">
                <MessageSquareText size={18} />
              </span>
              <strong>{evaluation.speechSummary.fillerCount}</strong>
              <small>口头禅 / 次</small>
              {evaluation.speechSummary.fillers.length > 0 && (
                <p>
                  {evaluation.speechSummary.fillers
                    .map((item) => `${item.word}×${item.count}`)
                    .join(' · ')}
                </p>
              )}
            </div>
            <div className="speech-stat">
              <span className="speech-stat__icon speech-stat__icon--wpm">
                <Gauge size={18} />
              </span>
              <strong>{evaluation.speechSummary.wordsPerMinute ?? '—'}</strong>
              <small>字 / 分钟</small>
            </div>
            <div className="speech-stat">
              <span className="speech-stat__icon speech-stat__icon--time">
                <Clock3 size={18} />
              </span>
              <strong>{Math.round(evaluation.speechSummary.durationMs / 1000)}</strong>
              <small>
                秒{evaluation.speechSummary.durationEstimated ? '（估算）' : ''}
              </small>
            </div>
          </div>

          {comparison ? (
            <div className="speech-compare">
              <div className="speech-compare__chips">
                {comparison.speech.fillerDelta !== null && (
                  <span className={comparison.speech.fillerDelta <= 0 ? 'is-good' : 'is-bad'}>
                    口头禅 {formatSigned(comparison.speech.fillerDelta)}
                  </span>
                )}
                {comparison.speech.wpmDelta !== null && (
                  <span>
                    语速 {formatSigned(comparison.speech.wpmDelta)} 字/分
                  </span>
                )}
                {comparison.speech.durationDelta !== null && (
                  <span>
                    时长 {formatSigned(Math.round(comparison.speech.durationDelta / 1000))} 秒
                  </span>
                )}
              </div>
              {comparison.improvements.length > 0 ? (
                <ul className="improvement-list">
                  {comparison.improvements.map((item) => (
                    <li key={item}>
                      <Check size={14} />
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="speech-compare__note">
                  和上次相比还没有明显改善项，先盯住一个动作继续练。
                </p>
              )}
            </div>
          ) : (
            <div className="speech-first-note">
              <Info size={15} />
              这是本题首次练习；重练一次后会显示口头禅、语速和时长的升降。
            </div>
          )}
        </section>
      </div>

      <section className="card knowledge-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">有没有说全、说对</span>
            <h2>知识点核对 + 术语命中</h2>
          </div>
          <div className="term-rate">
            <span>
              命中 <b>{evaluation.termHits.filter((item) => item.hit).length}</b> /{' '}
              {evaluation.termHits.length}
            </span>
            <strong>{Math.round(evaluation.termHitRate * 100)}%</strong>
          </div>
        </div>

        {evaluation.termHits.length > 0 && (
          <div className="term-section">
            <div className="term-progress">
              <span style={{ width: `${evaluation.termHitRate * 100}%` }} />
            </div>
            <div className="term-chips">
              {evaluation.termHits.map((term, index) => (
                <button
                  key={`${String(term.term)}-${index}`}
                  type="button"
                  className={cx(
                    'term-chip',
                    term.hit ? 'term-chip--hit' : 'term-chip--missed',
                    term.viaFollowUp && 'term-chip--followup'
                  )}
                  disabled={!term.hit || !term.quote}
                  onClick={() =>
                    term.hit &&
                    onEvidence({
                      attemptId: term.attemptId,
                      quote: term.quote,
                      timestampMs: term.timestampMs
                    })
                  }
                  title={
                    term.hit
                      ? term.viaFollowUp
                        ? '追问后说到，点击回放'
                        : '已说到，点击回放'
                      : '本次没有说到'
                  }
                >
                  {term.hit ? <Check size={13} /> : <span>·</span>}
                  {typeof term.term === 'string' ? term.term : '术语'}
                  {term.viaFollowUp && <small>追问</small>}
                </button>
              ))}
            </div>
          </div>
        )}

        {evaluation.knowledgeCheck.length ? (
          <div className="knowledge-list">
            {evaluation.knowledgeCheck.map((check) => (
              <KnowledgeRow key={check.keyPointId} check={check} onEvidence={focusEvidence} />
            ))}
          </div>
        ) : (
          <div className="custom-rubric-note">
            <Info size={16} />
            这是一道自定义题，没有预设要点清单；本次以结构、表达和证据为主。配置 AI
            接口后可由模型补充内容诊断。
          </div>
        )}
      </section>

      <div className="report-duo">
        <section className="card report-block">
          <div className="section-heading">
            <div>
              <span className="eyebrow">具体肯定</span>
              <h2>答得好的地方</h2>
            </div>
            <CheckCircle2 size={20} className="heading-icon heading-icon--good" />
          </div>
          <ul className="strength-list">
            {evaluation.strengths.map((strength) => (
              <li key={strength}>
                <CheckCircle2 size={17} />
                <span>{strength}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card report-block next-actions-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">下一题就能用</span>
              <h2>下一步动作</h2>
            </div>
            <Target size={20} className="heading-icon" />
          </div>
          <ol className="action-list">
            {evaluation.nextActions.map((action, index) => (
              <li key={action}>
                <span>{index + 1}</span>
                <p>{action}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="card skeleton-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">要点清单 · 不是范文</span>
            <h2>及格线骨架</h2>
          </div>
          <Sparkles size={20} className="heading-icon" />
        </div>
        <div className="skeleton-steps">
          {evaluation.skeleton.map((point, index) => (
            <div key={`${point}-${index}`}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <p>{point}</p>
            </div>
          ))}
        </div>
      </section>

      {evaluation.followUpReview.asked && (
        <section className="card followup-review-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">追问才答上，只算半对</span>
              <h2>追问复盘</h2>
            </div>
          </div>
          <div className="followup-review-list">
            {evaluation.followUpReview.items.map((followUp, index) => (
              <article key={`${followUp.prompt}-${index}`}>
                <div className="followup-review-question">
                  <span>{index + 1}</span>
                  <p>{followUp.prompt}</p>
                </div>
                <div className="followup-review-meta">
                  <span>为什么问</span>
                  <p>{followUp.why}</p>
                </div>
                <div className="followup-review-meta">
                  <span>你答得如何</span>
                  <p>{followUp.assessment}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function KnowledgeRow({
  check,
  onEvidence
}: {
  check: KnowledgeCheck
  onEvidence: (evidence: EvidenceRef) => void
}) {
  const meta = STATUS_META[check.status]
  return (
    <article className={`knowledge-row knowledge-row--${meta.className}`}>
      <span className="knowledge-status">{meta.icon}</span>
      <div className="knowledge-row__body">
        <div className="knowledge-row__top">
          <strong>{check.label}</strong>
          <span className={`status-pill status-pill--${meta.className}`}>{meta.label}</span>
        </div>
        <p>{check.explanation}</p>
        {check.evidence[0] && (
          <button
            className="evidence-quote evidence-quote--small"
            onClick={() => onEvidence(check.evidence[0])}
            type="button"
          >
            <Quote size={13} />
            <span>“{check.evidence[0].quote}”</span>
            {check.evidence[0].timestampMs !== null && (
              <em>
                <Play size={11} fill="currentColor" />
                {formatDuration(check.evidence[0].timestampMs)}
              </em>
            )}
          </button>
        )}
      </div>
    </article>
  )
}

function formatSigned(value: number): string {
  if (value === 0) return '0'
  return `${value > 0 ? '+' : ''}${value}`
}
