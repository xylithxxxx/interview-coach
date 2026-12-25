import { describe, expect, it } from 'vitest'
import { getQuestionById } from '../data/questionBank'
import { evaluateAnswerLocally } from '../lib/evaluator'
import { buildOverallReview, compareWithPrevious } from '../lib/overallReview'
import type { PracticeSession, SessionItem } from '../types'

const strongClosure =
  '闭包是函数和词法作用域的组合。第一，函数在定义时记住外层作用域变量，所以外层函数返回后仍可访问。第二，被引用的变量生命周期会延长，不会自动回收，因此滥用可能造成内存泄漏。比如我在项目里用闭包保存回调函数并封装私有状态，把重复请求减少 30%。不需要时手动置空解除引用。'

const weakClosure = '呃闭包就是那个函数，然后里面有个东西，嗯我也说不清楚，然后应该就是能访问吧。'

function makeSession(): { session: PracticeSession; first: SessionItem; second: SessionItem } {
  const q1 = getQuestionById('js-closure')!
  const q2 = getQuestionById('js-event-loop')!
  const main1 = {
    id: 'a1',
    transcript: strongClosure,
    durationMs: 72_000,
    durationEstimated: false,
    recordedAt: new Date().toISOString(),
    inputMode: 'speech' as const
  }
  const main2 = {
    id: 'a2',
    transcript: '事件循环就是先执行同步代码，然后执行宏任务，再执行微任务。一般就是这样。',
    durationMs: 15_000,
    durationEstimated: false,
    recordedAt: new Date().toISOString(),
    inputMode: 'speech' as const
  }
  const first: SessionItem = {
    id: 'item-1',
    order: 0,
    question: q1,
    mainAnswer: main1,
    followUps: [],
    evaluation: evaluateAnswerLocally(q1, main1, [])
  }
  const second: SessionItem = {
    id: 'item-2',
    order: 1,
    question: q2,
    mainAnswer: main2,
    followUps: [],
    evaluation: evaluateAnswerLocally(q2, main2, [])
  }
  return {
    first,
    second,
    session: {
      id: 'session-1',
      title: '测试场',
      config: {
        role: 'web-frontend',
        roleName: 'Web 前端工程师',
        questionTypes: [],
        questionCount: 2,
        followUpLimit: 1,
        questionSource: 'system'
      },
      status: 'completed',
      startedAt: Date.now(),
      updatedAt: Date.now(),
      completedAt: Date.now(),
      items: [first, second]
    }
  }
}

describe('overall review', () => {
  it('aggregates tracks, finds the weakest item, and recommends unseen questions', () => {
    const { session } = makeSession()
    const overall = buildOverallReview(session)

    expect(overall.totalScore).toBeGreaterThan(0)
    expect(overall.knowledge.total).toBe(8)
    expect(overall.weakestItemId).toBe('item-2')
    expect(overall.commonIssues.length).toBeGreaterThan(0)
    expect(overall.recommendations.length).toBeLessThanOrEqual(3)
    expect(overall.recommendations.some((item) => item.questionId === 'js-closure')).toBe(false)
    expect(overall.nextHabit.length).toBeGreaterThan(6)
  })

  it('compares a retried answer across all four tracks and speech metrics', () => {
    const q = getQuestionById('js-closure')!
    const previous = evaluateAnswerLocally(q, {
      id: 'prev',
      transcript: weakClosure,
      durationMs: 22_000,
      durationEstimated: false,
      recordedAt: new Date().toISOString(),
      inputMode: 'speech'
    })
    const current = evaluateAnswerLocally(q, {
      id: 'curr',
      transcript: strongClosure,
      durationMs: 70_000,
      durationEstimated: false,
      recordedAt: new Date().toISOString(),
      inputMode: 'speech'
    })
    const comparison = compareWithPrevious(previous, current, 'session-old')

    expect(comparison.delta).toBeGreaterThan(10)
    expect(comparison.trackDeltas.content).toBeGreaterThan(1)
    expect(comparison.trackDeltas.structure).toBeGreaterThan(0)
    expect(comparison.speech.fillerDelta).toBeLessThan(0)
    expect(comparison.improvements).toContain('口头禅减少')
  })
})
