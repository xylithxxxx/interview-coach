import type { FollowUpAttempt, InterviewQuestion, PendingFollowUp } from '../types'
import { keyPointStatus } from './speechMetrics'
import { truncate } from './format'

const UNKNOWN_PATTERN = /(不知道|没想好|不清楚|不会|跳过|先跳过)/

export function pickNextFollowUp(
  question: InterviewQuestion,
  mainTranscript: string,
  followUps: FollowUpAttempt[],
  options: { remainingBudget: number; remainingQuestionLimit: number }
): PendingFollowUp | null {
  if (options.remainingBudget <= 0 || options.remainingQuestionLimit <= 0) return null
  if (followUps.some((item) => item.skipped)) return null

  const main = mainTranscript.trim()
  if (!main) return null
  if (UNKNOWN_PATTERN.test(main) && main.length <= 45) return null

  const askedIds = new Set(followUps.map((item) => item.keyPointId))
  const missing = question.keyPoints
    .filter((point) => !askedIds.has(point.id))
    .filter((point) => keyPointStatus(main, point) === 'missing')
    .sort((a, b) => (b.importance ?? 2) - (a.importance ?? 2))

  const target = missing[0]
  if (!target) return null

  const prompt = truncate(target.followUp.trim(), 30)
  return {
    prompt,
    keyPointId: target.id,
    reason: `主答没有覆盖「${target.label}」`
  }
}

export function sessionFollowUpBudget(questionCount: number, usedCount: number): number {
  return Math.max(0, questionCount - usedCount)
}
