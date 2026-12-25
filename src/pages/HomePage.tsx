import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ChevronRight,
  Clock3,
  FileText,
  Layers3,
  MessageSquareText,
  Mic2,
  Play,
  RotateCcw,
  Sparkles,
  Target
} from 'lucide-react'
import { DOMAINS, DOMAIN_MAP, TRACK_META } from '../data/domains'
import { useAppStore } from '../store/appStore'
import type { DomainId } from '../types'
import { cx, formatDateTime, isThisWeek, isToday, relativeDay } from '../lib/format'
import { findLatestCompletedSession } from '../lib/history'
import { parseCustomQuestions } from '../lib/sessionFactory'
import { ScoreRing } from '../components/ScoreRing'

export function HomePage() {
  const navigate = useNavigate()
  const sessions = useAppStore((state) => state.sessions)
  const settings = useAppStore((state) => state.settings)
  const createSession = useAppStore((state) => state.createSession)
  const createRetrySession = useAppStore((state) => state.createRetrySession)
  const showToast = useAppStore((state) => state.showToast)

  const [selectedDomains, setSelectedDomains] = useState<DomainId[]>([])
  const [questionCount, setQuestionCount] = useState(3)
  const [followUpLimit, setFollowUpLimit] = useState<0 | 1 | 2>(settings.defaultFollowUpLimit)
  const [source, setSource] = useState<'system' | 'custom'>('system')
  const [customText, setCustomText] = useState('')

  const inProgress = sessions.find((session) => session.status === 'in_progress')
  const latestCompleted = useMemo(() => findLatestCompletedSession(sessions), [sessions])
  const todayCount = sessions.filter(
    (session) => session.status === 'completed' && isToday(session.completedAt ?? session.startedAt)
  ).length
  const weekCount = sessions.filter(
    (session) => session.status === 'completed' && isThisWeek(session.completedAt ?? session.startedAt)
  ).length
  const recentSessions = sessions.slice(0, 3)
  const customCount = parseCustomQuestions(customText).length
  const effectiveCount = source === 'system' ? questionCount : Math.min(questionCount, customCount || questionCount)

  function toggleDomain(domain: DomainId) {
    setSelectedDomains((current) =>
      current.includes(domain) ? current.filter((item) => item !== domain) : [...current, domain]
    )
  }

  function startPractice() {
    if (source === 'custom' && customCount === 0) {
      showToast('先粘贴至少 1 道题目，再开始练习。', 'warning')
      return
    }
    const session = createSession({
      questionTypes: selectedDomains,
      questionCount: source === 'custom' ? effectiveCount : questionCount,
      followUpLimit,
      questionSource: source,
      customQuestionsText: customText
    })
    navigate(`/interview/${session.id}`)
  }

  function retryWeakest() {
    if (!latestCompleted?.overallReview) return
    const session = createRetrySession(
      latestCompleted.id,
      latestCompleted.overallReview.weakestItemId
    )
    if (session) navigate(`/interview/${session.id}`)
  }

  return (
    <div className="page home-page">
      <section className="home-hero">
        <div className="home-hero__copy">
          <span className="eyebrow">{formatDateTime(Date.now()).split(' ')[0]} · 今日练习</span>
          <h1>
            今天，开口练一场<span className="accent-dot">。</span>
          </h1>
          <p>
            不用背答案。像真面试一样被提问、被追问，交卷后再看：得几分、漏了什么、下一次怎么改。
          </p>
          <div className="hero-stats">
            <span>
              <b>{todayCount}/1</b> 今日场次
            </span>
            <span>
              <b>{weekCount}</b> 本周完成
            </span>
            <span>
              <b>{sessions.length}</b> 累计存档
            </span>
          </div>
        </div>
        <div className="hero-seal" aria-hidden="true">
          <div>
            <Mic2 size={25} />
            <strong>开口</strong>
            <span>才是练习</span>
          </div>
        </div>
      </section>

      {inProgress && (
        <button
          className="resume-banner"
          onClick={() => navigate(`/interview/${inProgress.id}`)}
          type="button"
        >
          <span className="resume-banner__icon">
            <Play size={18} fill="currentColor" />
          </span>
          <span className="resume-banner__body">
            <strong>还有一场没答完</strong>
            <small>
              {inProgress.title} · 已完成{' '}
              {inProgress.items.filter((item) => item.mainAnswer).length}/{inProgress.items.length} 题
            </small>
          </span>
          <span className="resume-banner__action">
            继续练习 <ArrowRight size={17} />
          </span>
        </button>
      )}

      <div className="home-grid">
        <section className="card practice-builder">
          <div className="card-heading">
            <div>
              <span className="eyebrow">新建一场</span>
              <h2>模拟面试设置</h2>
            </div>
            <span className="role-lock">
              <Target size={15} />
              Web 前端工程师
            </span>
          </div>

          <div className="form-section">
            <div className="form-section__title">
              <span>练习能力域</span>
              <small>{selectedDomains.length ? `已选 ${selectedDomains.length} 个` : '不选则混合出题'}</small>
            </div>
            <div className="domain-grid">
              <button
                type="button"
                className={cx('domain-chip domain-chip--all', selectedDomains.length === 0 && 'is-active')}
                onClick={() => setSelectedDomains([])}
              >
                <Layers3 size={14} />
                全部混合
              </button>
              {DOMAINS.map((domain) => (
                <button
                  key={domain.id}
                  type="button"
                  className={cx('domain-chip', selectedDomains.includes(domain.id) && 'is-active')}
                  onClick={() => toggleDomain(domain.id)}
                  title={domain.description}
                >
                  {domain.shortName}
                </button>
              ))}
            </div>
          </div>

          <div className="config-row">
            <div className="config-block">
              <span className="form-section__title">题量</span>
              <div className="segmented" role="group" aria-label="题量">
                {[3, 5, 7].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={cx(questionCount === value && 'is-active')}
                    onClick={() => setQuestionCount(value)}
                  >
                    {value} 题
                  </button>
                ))}
              </div>
            </div>
            <div className="config-block">
              <span className="form-section__title">每题追问上限</span>
              <div className="segmented" role="group" aria-label="追问上限">
                {[0, 1, 2].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={cx(followUpLimit === value && 'is-active')}
                    onClick={() => setFollowUpLimit(value as 0 | 1 | 2)}
                  >
                    {value === 0 ? '不追问' : `${value} 次`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section__title">
              <span>题目来源</span>
              <small>整场追问预算不超过题数</small>
            </div>
            <div className="source-tabs">
              <button
                type="button"
                className={cx(source === 'system' && 'is-active')}
                onClick={() => setSource('system')}
              >
                <Sparkles size={16} />
                系统出题
                <small>Web 前端 36 题种子题库</small>
              </button>
              <button
                type="button"
                className={cx(source === 'custom' && 'is-active')}
                onClick={() => setSource('custom')}
              >
                <FileText size={16} />
                粘贴题目
                <small>一行一题，或直接粘贴面经</small>
              </button>
            </div>
            {source === 'custom' && (
              <div className="custom-question-box">
                <textarea
                  value={customText}
                  onChange={(event) => setCustomText(event.target.value)}
                  placeholder={'例如：\n1. 请解释事件循环\n2. 你在项目里做过哪些性能优化？'}
                  rows={4}
                />
                <span>{customCount ? `已识别 ${customCount} 道题` : '至少粘贴 1 道题'}</span>
              </div>
            )}
          </div>

          <div className="builder-footer">
            <div className="builder-meta">
              <span>
                <Clock3 size={15} /> 约 {Math.max(8, effectiveCount * 4)}–{Math.max(12, effectiveCount * 5)} 分钟
              </span>
              <span>
                <MessageSquareText size={15} /> 交卷后才点评
              </span>
            </div>
            <button className="button button--primary button--start" onClick={startPractice} type="button">
              开始模拟面试
              <ArrowRight size={18} />
            </button>
          </div>
        </section>

        <aside className="home-side">
          {latestCompleted?.overallReview ? (
            <section className="card latest-card">
              <div className="card-heading">
                <div>
                  <span className="eyebrow">最近一场</span>
                  <h2>{relativeDay(latestCompleted.startedAt)}</h2>
                </div>
                <button
                  className="text-button"
                  onClick={() => navigate(`/review/${latestCompleted.id}`)}
                  type="button"
                >
                  看报告 <ChevronRight size={16} />
                </button>
              </div>
              <div className="latest-card__score">
                <ScoreRing score={latestCompleted.overallReview.totalScore} size={128} stroke={10} compact />
                <div>
                  <p>{latestCompleted.overallReview.summary}</p>
                  <span>{latestCompleted.items.length} 题 · {latestCompleted.title}</span>
                </div>
              </div>
              <div className="weak-cta">
                <div>
                  <span className="eyebrow">最该重练</span>
                  <p>{latestCompleted.overallReview.nextHabit}</p>
                </div>
                <button className="button button--ink button--small" onClick={retryWeakest} type="button">
                  <RotateCcw size={15} />
                  重练最弱一题
                </button>
              </div>
            </section>
          ) : (
            <section className="card score-guide">
              <div className="card-heading">
                <div>
                  <span className="eyebrow">一把尺子</span>
                  <h2>评分看四条线</h2>
                </div>
                <span className="version-badge">v1.0</span>
              </div>
              <p className="score-guide__intro">评分标准固定不变，前后分数才可比。细则不展示，但每条判断都能点回原话。</p>
              <div className="guide-list">
                {TRACK_META.map((track, index) => (
                  <div key={track.key} className={`guide-item guide-item--${track.key}`}>
                    <span className="guide-item__index">0{index + 1}</span>
                    <div>
                      <strong>{track.name}</strong>
                      <small>{track.description}</small>
                    </div>
                    <em>{track.weight}%</em>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card recent-card">
            <div className="card-heading">
              <div>
                <span className="eyebrow">练习记忆</span>
                <h2>最近记录</h2>
              </div>
              <button className="text-button" onClick={() => navigate('/history')} type="button">
                全部 <ChevronRight size={16} />
              </button>
            </div>
            {recentSessions.length ? (
              <div className="recent-list">
                {recentSessions.map((session) => (
                  <button
                    key={session.id}
                    className="recent-item"
                    onClick={() =>
                      navigate(
                        session.status === 'completed'
                          ? `/review/${session.id}`
                          : `/interview/${session.id}`
                      )
                    }
                    type="button"
                  >
                    <span className={cx('recent-item__score', session.status !== 'completed' && 'is-draft')}>
                      {session.overallReview ? Math.round(session.overallReview.totalScore) : '…'}
                    </span>
                    <span className="recent-item__body">
                      <strong>{session.title}</strong>
                      <small>
                        {formatDateTime(session.startedAt)} · {session.items.length} 题
                      </small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="empty-mini">
                <p>还没有练习记录。</p>
                <span>完成第一场后，会自动存档在这里。</span>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
