import { describe, expect, it } from 'vitest'
import { getQuestionById } from '../data/questionBank'
import { DEFAULT_SETTINGS } from '../lib/storage'
import { evaluateSession, updateMainTranscript } from '../lib/sessionEvaluation'
import type { PracticeSession } from '../types'

function buildSession(): PracticeSession {
  const question = getQuestionById('js-closure')!
  return {
    id: 'session-eval',
    title: '评估缓存测试',
    config: {
      role: 'web-frontend',
      roleName: 'Web 前端工程师',
      questionTypes: ['js-core'],
      questionCount: 1,
      followUpLimit: 1,
      questionSource: 'system'
    },
    status: 'in_progress',
    startedAt: 1,
    updatedAt: 1,
    items: [
      {
        id: 'item-1',
        order: 0,
        question,
        followUps: [],
        mainAnswer: {
          id: 'answer-1',
          transcript:
            '闭包是函数和词法作用域的组合。第一，它能访问外层作用域变量；第二，变量生命周期会延长，滥用可能造成内存泄漏。比如我在项目里用闭包封装私有状态，减少重复请求 30%。',
          durationMs: 50_000,
          durationEstimated: false,
          recordedAt: new Date().toISOString(),
          inputMode: 'speech'
        }
      }
    ]
  }
}

describe('session evaluation cache', () => {
  it('reuses the exact same evaluation for unchanged input', async () => {
    const first = await evaluateSession(buildSession(), DEFAULT_SETTINGS)
    const second = await evaluateSession(first, DEFAULT_SETTINGS)
    expect(first.items[0].evaluation?.inputSignature).toBeTruthy()
    expect(second.items[0].evaluation?.generatedAt).toBe(first.items[0].evaluation?.generatedAt)
    expect(second.items[0].evaluation?.overallScore).toBe(first.items[0].evaluation?.overallScore)
  })

  it('invalidates the cache when the transcript changes', async () => {
    const first = await evaluateSession(buildSession(), DEFAULT_SETTINGS)
    const edited = updateMainTranscript(first, 'item-1', `${first.items[0].mainAnswer!.transcript} 补充一句边界条件。`)
    const second = await evaluateSession(edited, DEFAULT_SETTINGS)
    expect(second.items[0].evaluation?.inputSignature).not.toBe(first.items[0].evaluation?.inputSignature)
    // 不要用 generatedAt 断言重评：同一毫秒内两次评估的时间戳可能相等（CI 上曾 flaky）。
    // 用确定性派生字段证明确实按新转写重新评估了。
    expect(second.items[0].evaluation!.speechSummary.spokenUnits).toBeGreaterThan(
      first.items[0].evaluation!.speechSummary.spokenUnits
    )
  })
})
