import { describe, expect, it } from 'vitest'
import { getQuestionById } from '../data/questionBank'
import { pickNextFollowUp } from '../lib/followUp'
import type { FollowUpAttempt } from '../types'

const question = getQuestionById('js-closure')!

const shallowMain =
  '闭包是函数和词法作用域的组合。第一，函数定义时记住外层作用域变量，所以外层函数返回后仍可访问。第二，我在项目里用闭包封装私有状态、保存回调函数。'

describe('follow-up policy', () => {
  it('asks one highest-value missing key point without exceeding the limit', () => {
    const pending = pickNextFollowUp(question, shallowMain, [], {
      remainingBudget: 3,
      remainingQuestionLimit: 1
    })
    expect(pending).not.toBeNull()
    expect(pending?.keyPointId).toBe('closure-lifecycle')
    expect(pending?.prompt.length).toBeLessThanOrEqual(30)
    expect(pending?.reason).toContain('主答没有覆盖')
  })

  it('never asks when budget or per-question limit is exhausted', () => {
    expect(
      pickNextFollowUp(question, shallowMain, [], {
        remainingBudget: 0,
        remainingQuestionLimit: 1
      })
    ).toBeNull()
    expect(
      pickNextFollowUp(question, shallowMain, [], {
        remainingBudget: 3,
        remainingQuestionLimit: 0
      })
    ).toBeNull()
  })

  it('does not probe an explicit “I do not know” answer', () => {
    expect(
      pickNextFollowUp(question, '不知道，没想好。', [], {
        remainingBudget: 2,
        remainingQuestionLimit: 1
      })
    ).toBeNull()
  })

  it('respects skip and does not repeat an already asked key point', () => {
    const asked: FollowUpAttempt = {
      id: 'f1',
      prompt: '这些变量执行完后会怎样？',
      keyPointId: 'closure-lifecycle',
      transcript: '会一直保留在内存里。',
      durationMs: 4000,
      durationEstimated: false,
      recordedAt: new Date().toISOString(),
      inputMode: 'speech'
    }
    const next = pickNextFollowUp(question, shallowMain, [asked], {
      remainingBudget: 2,
      remainingQuestionLimit: 1
    })
    expect(next?.keyPointId).not.toBe('closure-lifecycle')

    const skipped: FollowUpAttempt = { ...asked, id: 'f2', skipped: true, transcript: '' }
    expect(
      pickNextFollowUp(question, shallowMain, [skipped], {
        remainingBudget: 2,
        remainingQuestionLimit: 2
      })
    ).toBeNull()
  })
})
