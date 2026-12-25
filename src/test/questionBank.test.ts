import { describe, expect, it } from 'vitest'
import { DOMAINS } from '../data/domains'
import { QUESTION_BANK } from '../data/questionBank'

describe('question bank', () => {
  it('covers all 10 Web frontend domains with at least 30 questions', () => {
    expect(DOMAINS).toHaveLength(10)
    expect(QUESTION_BANK.length).toBeGreaterThanOrEqual(30)
    for (const domain of DOMAINS) {
      expect(QUESTION_BANK.filter((q) => q.domain === domain.id).length).toBeGreaterThanOrEqual(3)
    }
  })

  it('each question has a complete rubric', () => {
    const ids = new Set<string>()
    for (const question of QUESTION_BANK) {
      expect(ids.has(question.id), `duplicate id: ${question.id}`).toBe(false)
      ids.add(question.id)
      expect(question.prompt.length).toBeGreaterThan(8)
      expect(question.keyPoints.length).toBeGreaterThanOrEqual(3)
      expect(question.skeleton.length).toBeGreaterThanOrEqual(3)
      for (const point of question.keyPoints) {
        expect(point.id.length).toBeGreaterThan(2)
        expect(point.keywords.length).toBeGreaterThanOrEqual(2)
        expect(point.explanation.length).toBeGreaterThan(10)
        expect(point.followUp.length).toBeGreaterThan(4)
      }
    }
  })

  it('keeps follow-up questions short enough to ask in one breath', () => {
    for (const question of QUESTION_BANK) {
      for (const point of question.keyPoints) {
        expect(point.followUp.length, `${question.id}/${point.id}: ${point.followUp}`).toBeLessThanOrEqual(30)
      }
    }
  })
})
