import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Filter,
  History,
  Play,
  Plus,
  Search,
  Trash2,
  Trophy,
  X
} from 'lucide-react'
import { Modal } from '../components/Modal'
import { DOMAIN_MAP } from '../data/domains'
import { useAppStore } from '../store/appStore'
import type { PracticeSession } from '../types'
import {
  cx,
  formatDateTime,
  isThisWeek,
  relativeDay,
  scoreTone
} from '../lib/format'

type StatusFilter = 'all' | 'completed' | 'in_progress'
type ScoreFilter = 'all' | 'high' | 'mid' | 'low'

export function HistoryPage() {
  const navigate = useNavigate()
  const sessions = useAppStore((state) => state.sessions)
  const deleteSession = useAppStore((state) => state.deleteSession)
  const showToast = useAppStore((state) => state.showToast)

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [scoreFilter, setScoreFilter] = useState<ScoreFilter>('all')
  const [pendingDelete, setPendingDelete] = useState<PracticeSession | null>(null)

  const completed = sessions.filter((session) => session.status === 'completed' && session.overallReview)
  const averageScore = completed.length
    ? completed.reduce((sum, session) => sum + (session.overallReview?.totalScore ?? 0), 0) /
      completed.length
    : 0
  const bestScore = completed.length
    ? Math.max(...completed.map((session) => session.overallReview?.totalScore ?? 0))
    : 0
  const weekCount = completed.filter((session) =>
    isThisWeek(session.completedAt ?? session.startedAt)
  ).length

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return sessions.filter((session) => {
      if (statusFilter !== 'all' && session.status !== statusFilter) return false
      if (scoreFilter !== 'all') {
        if (session.status !== 'completed' || !session.overallReview) return false
        const score = session.overallReview.totalScore
        if (scoreFilter === 'high' && score < 85) return false
        if (scoreFilter === 'mid' && (score < 60 || score >= 85)) return false
        if (scoreFilter === 'low' && score >= 60) return false
      }
      if (!keyword) return true
      const haystack = [
        session.title,
        ...session.items.flatMap((item) => [
          item.question.prompt,
          DOMAIN_MAP[item.question.domain].name,
          item.mainAnswer?.transcript ?? '',
          ...item.followUps.map((followUp) => followUp.transcript)
        ])
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(keyword)
    })
  }, [sessions, query, statusFilter, scoreFilter])

  const grouped = useMemo(() => {
    const map = new Map<string, PracticeSession[]>()
    for (const session of filtered) {
      const key = relativeDay(session.startedAt)
      map.set(key, [...(map.get(key) ?? []), session])
    }
    return Array.from(map.entries())
  }, [filtered])

  const hasFilters = Boolean(query.trim()) || statusFilter !== 'all' || scoreFilter !== 'all'

  async function confirmDelete() {
    if (!pendingDelete) return
    await deleteSession(pendingDelete.id)
    showToast('这场练习及其录音已彻底删除。', 'success')
    setPendingDelete(null)
  }

  function clearFilters() {
    setQuery('')
    setStatusFilter('all')
    setScoreFilter('all')
  }

  return (
    <div className="page history-page">
      <header className="page-header page-header--split">
        <div>
          <span className="eyebrow">练过必留痕</span>
          <h1>历史记录</h1>
          <p>每一场自动存档。可以搜原话、看完整点评、重练同题，也可以彻底删除。</p>
        </div>
        <button className="button button--primary" onClick={() => navigate('/')} type="button">
          <Plus size={17} />
          开始新练习
        </button>
      </header>

      <section className="history-stats">
        <div className="stat-card">
          <span className="stat-card__icon"><History size={19} /></span>
          <div>
            <strong>{sessions.length}</strong>
            <small>累计场次</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--green"><Trophy size={19} /></span>
          <div>
            <strong>{averageScore ? averageScore.toFixed(1) : '—'}</strong>
            <small>平均总分</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--amber"><CalendarDays size={19} /></span>
          <div>
            <strong>{weekCount}</strong>
            <small>本周完成</small>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--blue"><Trophy size={19} /></span>
          <div>
            <strong>{bestScore ? bestScore.toFixed(1) : '—'}</strong>
            <small>目前最高</small>
          </div>
        </div>
      </section>

      <section className="history-toolbar card">
        <label className="search-box">
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜题目、原话或能力域…"
            aria-label="搜索历史记录"
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="清空搜索" type="button">
              <X size={15} />
            </button>
          )}
        </label>

        <div className="toolbar-group">
          <Filter size={15} />
          <div className="segmented segmented--small">
            {(['all', 'completed', 'in_progress'] as StatusFilter[]).map((value) => (
              <button
                key={value}
                className={cx(statusFilter === value && 'is-active')}
                onClick={() => setStatusFilter(value)}
                type="button"
              >
                {value === 'all' ? '全部' : value === 'completed' ? '已交卷' : '进行中'}
              </button>
            ))}
          </div>
          <select
            className="select-control"
            value={scoreFilter}
            onChange={(event) => setScoreFilter(event.target.value as ScoreFilter)}
            aria-label="按分数筛选"
          >
            <option value="all">全部分数</option>
            <option value="high">85 分以上</option>
            <option value="mid">60–84 分</option>
            <option value="low">60 分以下</option>
          </select>
        </div>
      </section>

      {grouped.length ? (
        <div className="history-groups">
          {grouped.map(([day, daySessions]) => (
            <section key={day} className="history-group">
              <div className="history-group__heading">
                <h2>{day}</h2>
                <span>{daySessions.length} 场</span>
              </div>
              <div className="history-list">
                {daySessions.map((session) => (
                  <HistoryRow
                    key={session.id}
                    session={session}
                    onOpen={() =>
                      navigate(
                        session.status === 'completed'
                          ? `/review/${session.id}`
                          : `/interview/${session.id}`
                      )
                    }
                    onDelete={() => setPendingDelete(session)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section className="card empty-history">
          {hasFilters ? (
            <>
              <Search size={28} />
              <h2>没有符合条件的记录</h2>
              <p>换个关键词或清空筛选条件看看。</p>
              <button className="button button--ghost" onClick={clearFilters} type="button">
                清空筛选
              </button>
            </>
          ) : (
            <>
              <History size={28} />
              <h2>还没有练习记录</h2>
              <p>完成第一场模拟面试后，题目、原话、点评和录音会自动存档在这里。</p>
              <button className="button button--primary" onClick={() => navigate('/')} type="button">
                开始第一场
              </button>
            </>
          )}
        </section>
      )}

      <Modal
        open={Boolean(pendingDelete)}
        title="彻底删除这场练习？"
        description={
          pendingDelete
            ? `「${pendingDelete.title}」的文字、评分、点评和本机录音都会删除，且无法恢复。`
            : undefined
        }
        confirmLabel="删除这场练习"
        cancelLabel="先留着"
        danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}

function HistoryRow({
  session,
  onOpen,
  onDelete
}: {
  session: PracticeSession
  onOpen: () => void
  onDelete: () => void
}) {
  const score = session.overallReview?.totalScore
  const domains = Array.from(new Set(session.items.map((item) => item.question.domain)))
  const previewQuestion = session.items[0]?.question.prompt ?? ''
  const isCompleted = session.status === 'completed'

  return (
    <article className="history-row" onClick={onOpen} role="button" tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onOpen()
      }}
    >
      <div className={cx('history-score', score !== undefined ? `score-tone--${scoreTone(score)}` : 'is-draft')}>
        {score !== undefined ? (
          <>
            <strong>{score.toFixed(1)}</strong>
            <span>分</span>
          </>
        ) : (
          <>
            <strong>···</strong>
            <span>进行中</span>
          </>
        )}
      </div>

      <div className="history-row__main">
        <div className="history-row__title">
          <h3>{session.title}</h3>
          {isCompleted ? (
            <span className="status-badge status-badge--done">已交卷</span>
          ) : (
            <span className="status-badge status-badge--draft">进行中</span>
          )}
          {session.retryContext && <span className="retry-badge">同题重练</span>}
        </div>
        <p className="history-row__question">{previewQuestion}</p>
        <div className="history-row__meta">
          <span>{formatDateTime(session.startedAt)}</span>
          <span>{session.items.length} 题</span>
          {domains.slice(0, 3).map((domain) => (
            <span key={domain} className="domain-tag">
              {DOMAIN_MAP[domain].shortName}
            </span>
          ))}
          {domains.length > 3 && <span>+{domains.length - 3}</span>}
        </div>
      </div>

      <div className="history-row__actions">
        <button
          className="button button--ghost button--small"
          onClick={(event) => {
            event.stopPropagation()
            onOpen()
          }}
          type="button"
        >
          {isCompleted ? '看报告' : (
            <>
              <Play size={14} fill="currentColor" />
              继续
            </>
          )}
          <ChevronRight size={15} />
        </button>
        <button
          className="icon-button icon-button--danger icon-button--small"
          onClick={(event) => {
            event.stopPropagation()
            onDelete()
          }}
          title="删除这场练习"
          type="button"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </article>
  )
}
