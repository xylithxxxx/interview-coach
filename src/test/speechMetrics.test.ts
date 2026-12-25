import { describe, expect, it } from 'vitest'
import {
  calculateSpeechSummary,
  countSpokenUnits,
  keywordMatches,
  splitSentences,
  termDisplayLabel
} from '../lib/speechMetrics'

describe('speech metrics', () => {
  it('splits Chinese sentences and counts spoken units', () => {
    expect(splitSentences('第一句话。第二句话？第三句话！')).toEqual([
      '第一句话',
      '第二句话',
      '第三句话'
    ])
    expect(countSpokenUnits('前端 2 年 O(1)')).toBeGreaterThanOrEqual(6)
  })

  it('calculates filler count and words per minute', () => {
    const summary = calculateSpeechSummary('呃，然后这里就是事件循环。', 10_000, false)
    expect(summary.fillerCount).toBe(3)
    expect(summary.fillers.map((item) => item.word)).toEqual(['呃', '然后', '就是'])
    expect(summary.wordsPerMinute).toBeGreaterThan(0)
    expect(summary.durationEstimated).toBe(false)
  })

  it('matches regex-backed rubric keywords and makes readable labels', () => {
    expect(keywordMatches('时间复杂度是 O(1)', 'O\\(1\\)')).toBe(true)
    expect(keywordMatches('方案用了 type: module', 'type.*module|type')).toBe(true)
    expect(termDisplayLabel('O\\(1\\)|O\\(1\\)')).toBe('O(1)')
    expect(termDisplayLabel('__proto__')).toBe('__proto__')
    expect(termDisplayLabel('\\d+[%％万千百倍]|提升|降低|缩短|增长')).toBe('量化结果')
  })
})
