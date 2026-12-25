import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  MessageCircleMore,
  RotateCcw,
  Volume2,
  VolumeX,
  X
} from 'lucide-react'
import { AnswerComposer, type AnswerSubmission } from '../components/AnswerComposer'
import { DOMAIN_MAP, TYPE_LABEL } from '../data/domains'
import { useQuestionSpeech } from '../hooks/useQuestionSpeech'
import { putAudio } from '../lib/audioStore'
import { makeId } from '../lib/format'
import { pickNextFollowUp } from '../lib/followUp'
import { evaluateSession } from '../lib/sessionEvaluation'
import { useAppStore } from '../store/appStore'
import type {
  AnswerAttempt,
  FollowUpAttempt,
  InterviewQuestion,
  PracticeSession,
  SessionItem
} from '../types'

function findActiveIndex(session: PracticeSession): number {
  const index = session.items.findIndex(
    (item) => !item.mainAnswer || Boolean(item.pendingFollowUp)
  )
  return index === -1 ? session.items.length : index
}

function countUsedFollowUps(session: PracticeSession): number {
  return session.items.reduce((sum, item) => sum + item.followUps.length, 0)
}

export function InterviewPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const session = useAppStore((state) =>
    state.sessions.find((candidate) => candidate.id === sessionId)
  )
  const settings = useAppStore((state) => state.settings)
  const saveSession = useAppStore((state) => state.saveSession)
  const showToast = useAppStore((state) => state.showToast)

  const [activeIndex, setActiveIndex] = useState(() => (session ? findActiveIndex(session) : 0))
  const [evaluating, setEvaluating] = useState(false)
  const initializedSessionRef = useRef<string | null>(null)
  const speech = useQuestionSpeech()

  useEffect(() => {
    if (!session || initializedSessionRef.current === session.id) return
    initializedSessionRef.current = session.id
    setActiveIndex(findActiveIndex(session))
  }, [session])

  useEffect(() => {
    speech.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex])

  useEffect(() => {
    return () => speech.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!session) {
    return (
      <div className="page centered-state">
        <div className="empty-card card">
          <X size={26} />
          <h1>没有找到这场练习</h1>
          <p>它可能已经被删除，或当前设备还没有完成同步。</p>
          <button className="button button--primary" onClick={() => navigate('/')} type="button">
            回到今日练习
          </button>
        </div>
      </div>
    )
  }

  if (session.status === 'completed') {
    return <Navigate to={`/review/${session.id}`} replace />
  }

  const allAnswered = session.items.every(
    (item) => Boolean(item.mainAnswer) && !item.pendingFollowUp
  )
  const currentItem = !allAnswered && activeIndex < session.items.length ? session.items[activeIndex] : null
  const stage = currentItem?.pendingFollowUp ? 'followup' : 'main'
  const answeredCount = session.items.filter((item) => Boolean(item.mainAnswer)).length

  async function createAttempt(
    submission: AnswerSubmission
  ): Promise<{ transcript: string; durationMs: number; durationEstimated: boolean; audioId?: string }> {
    let audioId: string | undefined
    if (submission.blob && settings.retainAudio) {
      audioId = makeId('audio')
      const saved = await putAudio(audioId, submission.blob)
      if (!saved) audioId = undefined
    }
    return {
      transcript: submission.transcript,
      durationMs: submission.durationMs,
      durationEstimated: submission.durationEstimated,
      audioId
    }
  }

  function replaceItem(updated: PracticeSession, item: SessionItem): PracticeSession {
    return {
      ...updated,
      items: updated.items.map((candidate) => (candidate.id === item.id ? item : candidate)),
      updatedAt: Date.now()
    }
  }

  function advanceFrom(updated: PracticeSession, fromIndex: number) {
    const nextIndex = updated.items.findIndex(
      (item, index) => index > fromIndex && (!item.mainAnswer || Boolean(item.pendingFollowUp))
    )
    setActiveIndex(nextIndex === -1 ? updated.items.length : nextIndex)
  }

  async function handleMainSubmit(submission: AnswerSubmission) {
    if (!currentItem || !session) return
    const attemptData = await createAttempt(submission)
    const attempt: AnswerAttempt = {
      id: makeId('answer'),
      ...attemptData,
      recordedAt: new Date().toISOString(),
      inputMode: submission.inputMode
    }
    const usedFollowUps = countUsedFollowUps(session)
    const pendingFollowUp = pickNextFollowUp(
      currentItem.question,
      submission.transcript,
      [],
      {
        remainingBudget: session.config.questionCount - usedFollowUps,
        remainingQuestionLimit: session.config.followUpLimit
      }
    )
    const updatedItem: SessionItem = {
      ...currentItem,
      mainAnswer: attempt,
      pendingFollowUp
    }
    const updated = replaceItem(session, updatedItem)
    const saved = saveSession(updated)
    if (pendingFollowUp) {
      setActiveIndex(activeIndex)
    } else {
      advanceFrom(saved, activeIndex)
    }
  }

  async function handleFollowUpSubmit(submission: AnswerSubmission) {
    if (!currentItem?.pendingFollowUp || !currentItem.mainAnswer || !session) return
    const pending = currentItem.pendingFollowUp
    const attemptData = await createAttempt(submission)
    const followUp: FollowUpAttempt = {
      id: makeId('followup'),
      prompt: pending.prompt,
      keyPointId: pending.keyPointId,
      ...attemptData,
      recordedAt: new Date().toISOString(),
      inputMode: submission.inputMode
    }
    const nextFollowUps = [...currentItem.followUps, followUp]
    const usedBefore = countUsedFollowUps(session)
    const nextPending = pickNextFollowUp(
      currentItem.question,
      currentItem.mainAnswer.transcript,
      nextFollowUps,
      {
        remainingBudget: session.config.questionCount - (usedBefore + 1),
        remainingQuestionLimit: session.config.followUpLimit - nextFollowUps.length
      }
    )
    const updatedItem: SessionItem = {
      ...currentItem,
      followUps: nextFollowUps,
      pendingFollowUp: nextPending
    }
    const updated = replaceItem(session, updatedItem)
    const saved = saveSession(updated)
    if (nextPending) {
      setActiveIndex(activeIndex)
    } else {
      advanceFrom(saved, activeIndex)
    }
  }

  function handleSkipFollowUp() {
    if (!currentItem?.pendingFollowUp || !session) return
    const pending = currentItem.pendingFollowUp
    const skipped: FollowUpAttempt = {
      id: makeId('followup'),
      prompt: pending.prompt,
      keyPointId: pending.keyPointId,
      transcript: '',
      durationMs: 0,
      durationEstimated: true,
      recordedAt: new Date().toISOString(),
      inputMode: 'text',
      skipped: true
    }
    const updatedItem: SessionItem = {
      ...currentItem,
      followUps: [...currentItem.followUps, skipped],
      pendingFollowUp: null
    }
    const saved = saveSession(replaceItem(session, updatedItem))
    advanceFrom(saved, activeIndex)
  }

  async function handleFinish() {
    if (evaluating || !session) return
    setEvaluating(true)
    try {
      // 留出一点交卷节奏，避免结果一闪而过
      await new Promise((resolve) => window.setTimeout(resolve, 350))
      const completed = await evaluateSession(session, settings)
      saveSession(completed)
      navigate(`/review/${completed.id}`, { replace: true })
    } catch (error) {
      setEvaluating(false)
      showToast(error instanceof Error ? error.message : '生成诊断失败，请重试。', 'error')
    }
  }

  function handleExit() {
    showToast('进度已自动存档，可随时回来继续。', 'info')
    navigate('/')
  }

  const progressNodes = session.items.map((item, index) => {
    const done = Boolean(item.mainAnswer) && !item.pendingFollowUp
    return (
      <span
        key={item.id}
        className={`progress-node ${done ? 'is-done' : ''} ${
          index === activeIndex && !allAnswered ? 'is-current' : ''
        }`}
      >
        {done ? <Check size={12} strokeWidth={3} /> : index + 1}
      </span>
    )
  })

  return (
    <div className="page interview-page">
      <header className="interview-topbar">
        <button className="button button--ghost button--small" onClick={handleExit} type="button">
          <ArrowLeft size={16} />
          暂存退出
        </button>
        <div className="interview-progress" aria-label={`已完成 ${answeredCount}/${session.items.length} 题`}>
          <div className="interview-progress__nodes">{progressNodes}</div>
          <span>
            {allAnswered ? '全部作答完成' : `第 ${Math.min(activeIndex + 1, session.items.length)} / ${session.items.length} 题`}
          </span>
        </div>
        <span className="interview-budget">
          <Clock3 size={15} />
          追问预算 {countUsedFollowUps(session)}/{session.config.questionCount}
        </span>
      </header>

      {allAnswered && !currentItem ? (
        <SubmitGate
          session={session}
          evaluating={evaluating}
          onFinish={() => void handleFinish()}
          onExit={handleExit}
        />
      ) : currentItem ? (
        <div className="interview-layout">
          <QuestionPanel
            item={currentItem}
            stage={stage}
            speaking={speech.speaking}
            speechSupported={speech.supported}
            onRead={() => speech.speak(stage === 'followup' && currentItem.pendingFollowUp ? currentItem.pendingFollowUp.prompt : currentItem.question.prompt)}
            onStopRead={speech.stop}
            questionNumber={activeIndex + 1}
            total={session.items.length}
          />

          <section className="card answer-card">
            <div className="answer-card__heading">
              <div>
                <span className="eyebrow">
                  {stage === 'followup'
                    ? `追问 ${currentItem.followUps.length + 1}/${session.config.followUpLimit}`
                    : '轮到你回答'}
                </span>
                <h2>
                  {stage === 'followup' ? '接着刚才的回答，补一句关键的。' : '开口说，像真面试一样。'}
                </h2>
              </div>
              <span className="no-feedback-badge">只问不评</span>
            </div>

            {stage === 'followup' ? (
              <AnswerComposer
                key={`followup-${currentItem.id}-${currentItem.followUps.length}`}
                submitLabel="回答追问"
                onSubmit={handleFollowUpSubmit}
                onSkip={handleSkipFollowUp}
                skipLabel="跳过追问，直接进入下一题"
              />
            ) : (
              <AnswerComposer
                key={`main-${currentItem.id}`}
                submitLabel="提交回答"
                onSubmit={handleMainSubmit}
              />
            )}
          </section>
        </div>
      ) : (
        <div className="centered-state">
          <LoaderCircle className="spin" size={28} />
          <p>正在恢复练习进度…</p>
        </div>
      )}
    </div>
  )
}

interface QuestionPanelProps {
  item: SessionItem
  stage: 'main' | 'followup'
  questionNumber: number
  total: number
  speaking: boolean
  speechSupported: boolean
  onRead: () => void
  onStopRead: () => void
}

function QuestionPanel({
  item,
  stage,
  questionNumber,
  total,
  speaking,
  speechSupported,
  onRead,
  onStopRead
}: QuestionPanelProps) {
  const question: InterviewQuestion = item.question
  return (
    <section className="card question-panel">
      <div className="question-panel__meta">
        <span className="domain-badge">{DOMAIN_MAP[question.domain].name}</span>
        <span className="meta-dot" />
        <span>{question.difficulty}</span>
        <span className="meta-dot" />
        <span>{question.type === 'coding' ? '手写 / 口述' : TYPE_LABEL[question.type]}</span>
      </div>

      <div className="question-number">
        <span>{String(questionNumber).padStart(2, '0')}</span>
        <small>/ {String(total).padStart(2, '0')}</small>
      </div>

      {stage === 'followup' && item.mainAnswer ? (
        <>
          <div className="original-question original-question--muted">
            <span>原题</span>
            <p>{question.prompt}</p>
          </div>
          <div className="interviewer-bubble interviewer-bubble--followup">
            <div className="interviewer-avatar">
              <MessageCircleMore size={18} />
            </div>
            <div>
              <span className="eyebrow">面试官追问</span>
              <h1>{item.pendingFollowUp?.prompt}</h1>
              <p>只追一个缺失要点，答完或跳过后就收。</p>
            </div>
          </div>
        </>
      ) : (
        <div className="interviewer-bubble">
          <div className="interviewer-avatar">
            <MessageCircleMore size={19} />
          </div>
          <div>
            <span className="eyebrow">面试官提问</span>
            <h1>{question.prompt}</h1>
            <p>没有倒计时。可以先想 5 秒，再开口。</p>
          </div>
        </div>
      )}

      <div className="question-panel__footer">
        <button
          className="button button--ghost button--small"
          onClick={speaking ? onStopRead : onRead}
          disabled={!speechSupported}
          type="button"
          title={speechSupported ? '用系统语音朗读题目' : '当前浏览器不支持听题'}
        >
          {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
          {speaking ? '停止朗读' : '听题'}
        </button>
        <span>本题不显示分数、提示或对错</span>
      </div>
    </section>
  )
}

function SubmitGate({
  session,
  evaluating,
  onFinish,
  onExit
}: {
  session: PracticeSession
  evaluating: boolean
  onFinish: () => void
  onExit: () => void
}) {
  if (evaluating) {
    return (
      <section className="card submit-gate submit-gate--evaluating">
        <div className="evaluating-orbit">
          <LoaderCircle size={30} className="spin" />
        </div>
        <span className="eyebrow">正在核对</span>
        <h1>把每一句原话对回标准</h1>
        <p>正在生成四轨评分、关键失分点、口语速览和术语命中。最多约 1 分钟。</p>
        <div className="evaluating-steps">
          <span className="is-done">✓ 回答已收齐</span>
          <span className="is-active">正在逐条核对要点</span>
          <span>整理下一步动作</span>
        </div>
      </section>
    )
  }

  return (
    <section className="card submit-gate">
      <div className="submit-gate__icon">
        <CheckCircle2 size={34} />
      </div>
      <span className="eyebrow">面试结束</span>
      <h1>{session.items.length} 题都答完了。</h1>
      <p>
        现在交卷，才会生成分数和点评。交卷后会给出：四轨评分、开头 30 秒、口语速览、术语命中，以及最该重练的一题。
      </p>
      <div className="submit-gate__questions">
        {session.items.map((item, index) => (
          <div key={item.id}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <p>{item.question.prompt}</p>
            <small>{item.followUps.length ? `追问 ${item.followUps.length} 次` : '未追问'}</small>
          </div>
        ))}
      </div>
      <div className="submit-gate__actions">
        <button className="button button--ghost" onClick={onExit} type="button">
          先回首页
        </button>
        <button className="button button--primary button--large" onClick={onFinish} type="button">
          <Check size={18} />
          交卷并生成诊断
        </button>
      </div>
      <small className="submit-gate__note">交卷后仍可修正转写，并重新生成同一场点评。</small>
    </section>
  )
}
