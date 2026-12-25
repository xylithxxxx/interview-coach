import type { AttemptComparison, Evaluation, PracticeSession } from '../types'
import { compareWithPrevious } from './overallReview'

export function findPreviousAttempt(
  sessions: PracticeSession[],
  currentSession: PracticeSession,
  questionId: string
): { sessionId: string; evaluation: Evaluation } | null {
  const candidates = sessions
    .filter(
      (session) =>
        session.id !== currentSession.id &&
        session.status === 'completed' &&
        session.startedAt < currentSession.startedAt
    )
    .sort((a, b) => b.startedAt - a.startedAt)

  for (const session of candidates) {
    const item = session.items.find(
      (candidate) => candidate.question.id === questionId && candidate.evaluation
    )
    if (item?.evaluation) {
      return { sessionId: session.id, evaluation: item.evaluation }
    }
  }
  return null
}

export function getItemComparison(
  sessions: PracticeSession[],
  session: PracticeSession,
  itemId: string
): AttemptComparison | null {
  const item = session.items.find((candidate) => candidate.id === itemId)
  if (!item?.evaluation) return null
  const previous = findPreviousAttempt(sessions, session, item.question.id)
  if (!previous) return null
  return compareWithPrevious(previous.evaluation, item.evaluation, previous.sessionId)
}

export function findPreviousSessionScore(
  sessions: PracticeSession[],
  currentSession: PracticeSession
): { sessionId: string; score: number } | null {
  const previous = sessions
    .filter(
      (session) =>
        session.id !== currentSession.id &&
        session.status === 'completed' &&
        session.startedAt < currentSession.startedAt &&
        typeof session.overallReview?.totalScore === 'number'
    )
    .sort((a, b) => b.startedAt - a.startedAt)[0]
  if (!previous?.overallReview) return null
  return { sessionId: previous.id, score: previous.overallReview.totalScore }
}

export function findLatestCompletedSession(sessions: PracticeSession[]): PracticeSession | null {
  return (
    sessions
      .filter((session) => session.status === 'completed' && session.overallReview)
      .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))[0] ?? null
  )
}
