import type { AppSettings, Evaluation, PracticeSession } from '../types'
import { evaluateAnswerWithAI, hasAIConfigured } from './aiEvaluator'
import { evaluateAnswerLocally } from './evaluator'
import { buildOverallReview } from './overallReview'

function fnv1a(input: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

function buildSignatures(
  item: PracticeSession['items'][number],
  settings: AppSettings
): { local: string; ai?: string } {
  if (!item.mainAnswer) return { local: 'empty' }
  const base = [
    item.question.id,
    item.mainAnswer.transcript,
    String(item.mainAnswer.durationMs),
    item.mainAnswer.durationEstimated ? 'e' : 'r',
    ...item.followUps.map(
      (followUp) =>
        `${followUp.keyPointId}:${followUp.skipped ? 'skip' : followUp.transcript}:${followUp.durationMs}`
    )
  ].join('|')
  const digest = fnv1a(base)
  const local = `local:${digest}`
  const ai = hasAIConfigured(settings.ai)
    ? `ai:${settings.ai.baseUrl.trim()}|${settings.ai.model.trim()}:${digest}`
    : undefined
  return { local, ai }
}

export async function evaluateSession(
  session: PracticeSession,
  settings: AppSettings
): Promise<PracticeSession> {
  const items = await Promise.all(
    session.items.map(async (item) => {
      if (!item.mainAnswer) return item
      const signatures = buildSignatures(item, settings)
      const targetSignature = signatures.ai ?? signatures.local
      if (item.evaluation?.inputSignature === targetSignature) {
        return { ...item, pendingFollowUp: null }
      }
      const baseline = evaluateAnswerLocally(item.question, item.mainAnswer, item.followUps)
      let evaluation: Evaluation = baseline
      if (hasAIConfigured(settings.ai)) {
        evaluation = await evaluateAnswerWithAI(
          settings.ai,
          item.question,
          item.mainAnswer,
          item.followUps,
          baseline
        )
      }
      const finalSignature = evaluation.engine === 'ai' ? signatures.ai ?? signatures.local : signatures.local
      return {
        ...item,
        evaluation: { ...evaluation, inputSignature: finalSignature },
        pendingFollowUp: null
      }
    })
  )

  const completed: PracticeSession = {
    ...session,
    items,
    status: 'completed',
    completedAt: session.completedAt ?? Date.now(),
    updatedAt: Date.now()
  }
  return {
    ...completed,
    overallReview: buildOverallReview(completed)
  }
}

export function updateMainTranscript(
  session: PracticeSession,
  itemId: string,
  transcript: string
): PracticeSession {
  return {
    ...session,
    updatedAt: Date.now(),
    items: session.items.map((item) => {
      if (item.id !== itemId || !item.mainAnswer) return item
      return {
        ...item,
        mainAnswer: {
          ...item.mainAnswer,
          transcript
        }
      }
    })
  }
}

export function updateFollowUpTranscript(
  session: PracticeSession,
  itemId: string,
  followUpId: string,
  transcript: string
): PracticeSession {
  return {
    ...session,
    updatedAt: Date.now(),
    items: session.items.map((item) => {
      if (item.id !== itemId) return item
      return {
        ...item,
        followUps: item.followUps.map((followUp) =>
          followUp.id === followUpId ? { ...followUp, transcript, skipped: false } : followUp
        )
      }
    })
  }
}
