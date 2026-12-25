import { describe, expect, it } from 'vitest'
import { getQuestionById } from '../data/questionBank'
import { evaluateAnswerLocally } from '../lib/evaluator'
import type { AnswerAttempt, FollowUpAttempt } from '../types'

const closureQuestion = getQuestionById('js-closure')!
const startedAt = '2026-12-23T10:00:00.000Z'

function attempt(transcript: string, durationMs = 70_000): AnswerAttempt {
  return {
    id: 'answer-1',
    transcript,
    durationMs,
    durationEstimated: false,
    recordedAt: startedAt,
    inputMode: 'speech'
  }
}

const strongAnswer =
  '闭包是函数和词法作用域的组合。第一，函数在定义时记住外层作用域变量，所以外层函数返回后仍然可以访问。第二，被引用的变量生命周期会延长，不会自动回收，因此滥用可能造成内存泄漏。比如我在项目里用闭包保存回调函数并封装私有状态，把重复请求减少 30%。不需要时手动置空解除引用。'

describe('local evaluator', () => {
  it('scores a complete, structured answer highly and deterministically', () => {
    const first = evaluateAnswerLocally(closureQuestion, attempt(strongAnswer))
    const second = evaluateAnswerLocally(closureQuestion, attempt(strongAnswer))

    expect(first.overallScore).toBeGreaterThanOrEqual(80)
    expect(first.tracks.content.score).toBeGreaterThanOrEqual(4)
    expect(first.tracks.structure.score).toBeGreaterThanOrEqual(4)
    expect(first.tracks.impact.score).toBeGreaterThanOrEqual(4)
    expect(first.opening30s.conclusionFirst).toBe(true)
    expect(first.opening30s.sentences).toHaveLength(3)
    expect(first.speechSummary.fillerCount).toBe(0)
    expect(first.knowledgeCheck.every((check) => check.status === 'correct')).toBe(true)
    expect(first.termHitRate).toBeGreaterThanOrEqual(0.7)

    expect(second.tracks.content.score).toBe(first.tracks.content.score)
    expect(second.tracks.structure.score).toBe(first.tracks.structure.score)
    expect(second.tracks.clarity.score).toBe(first.tracks.clarity.score)
    expect(second.tracks.impact.score).toBe(first.tracks.impact.score)
    expect(second.overallScore).toBe(first.overallScore)
  })

  it('diagnoses a weak filler-heavy answer without exceeding product limits', () => {
    const transcript =
      '呃闭包就是那个函数，然后里面有个东西，嗯我也说不清楚，然后应该就是能访问吧，然后就是那个。'
    const result = evaluateAnswerLocally(closureQuestion, attempt(transcript, 24_000))

    expect(result.overallScore).toBeLessThan(60)
    expect(result.tracks.content.score).toBeLessThan(2.5)
    expect(result.speechSummary.fillerCount).toBeGreaterThanOrEqual(4)
    expect(result.keyLosses.length).toBeGreaterThanOrEqual(1)
    expect(result.keyLosses.length).toBeLessThanOrEqual(3)
    expect(result.nextActions.length).toBeLessThanOrEqual(3)
    expect(result.summary.length).toBeLessThanOrEqual(30)
    expect(result.opening30s.conclusionFirst).toBe(false)
  })

  it('records a key point as follow-up half credit when it is rescued after probing', () => {
    const main = attempt(
      '闭包是函数和词法作用域的组合。第一，函数定义时记住外层作用域变量，所以外层函数返回后仍可访问。第二，我在项目里用闭包封装私有状态、保存回调函数。'
    )
    const followUp: FollowUpAttempt = {
      id: 'follow-up-1',
      prompt: '这些变量执行完后会怎样？',
      keyPointId: 'closure-lifecycle',
      transcript: '变量生命周期会被延长，会一直保留在内存里，不手动释放可能造成内存泄漏。',
      durationMs: 12_000,
      durationEstimated: false,
      recordedAt: startedAt,
      inputMode: 'speech'
    }

    const result = evaluateAnswerLocally(closureQuestion, main, [followUp])
    const lifecycle = result.knowledgeCheck.find((check) => check.keyPointId === 'closure-lifecycle')
    expect(lifecycle?.status).toBe('follow_up')
    expect(result.followUpReview.asked).toBe(true)
    expect(result.followUpReview.items[0].assessment).toContain('半对')
    expect(result.termHits.some((term) => term.viaFollowUp && term.hit)).toBe(true)
  })

  it('handles custom questions without a rubric through generic structural signals', () => {
    const custom = {
      id: 'custom-1',
      domain: 'project' as const,
      type: 'project' as const,
      difficulty: '进阶' as const,
      prompt: '讲讲你做过的一个项目。',
      keyPoints: [],
      skeleton: ['背景', '动作', '结果']
    }
    const result = evaluateAnswerLocally(
      custom,
      attempt(
        '我负责一个性能优化项目。先定位瓶颈，再拆分首屏代码，最后把 LCP 从 4.2 秒降到 2.1 秒。第一，做了代码分割；第二，补了图片懒加载。通过监控验证，线上 P75 提升 35%。'
      )
    )
    expect(result.knowledgeCheck).toHaveLength(0)
    expect(result.overallScore).toBeGreaterThan(60)
    expect(result.tracks.structure.score).toBeGreaterThan(3)
    expect(result.nextActions.length).toBeGreaterThan(0)
  })
})
