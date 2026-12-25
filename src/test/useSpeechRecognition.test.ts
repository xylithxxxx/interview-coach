// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import { describeSpeechFailure, type LocalSpeechAvailability } from '../lib/speechRecognition'

type FakeResult = { isFinal: boolean; 0: { transcript: string } }

/** 对齐真实 SpeechRecognitionResult 的形状：`result[0].transcript` + `result.isFinal`。 */
const res = (transcript: string, isFinal: boolean): FakeResult => ({ isFinal, 0: { transcript } })

/**
 * 假 SpeechRecognition：行为对齐 Chrome 159。
 * 每个实例记录 start() 时的 processLocally，测试可以手动派发 onstart/onspeechstart/onresult/onerror/onend。
 */
class FakeSpeechRecognition {
  static instances: FakeSpeechRecognition[] = []
  static availability: LocalSpeechAvailability | null = 'available'
  static available = vi.fn(async () =>
    FakeSpeechRecognition.availability === null ? 'unavailable' : FakeSpeechRecognition.availability
  )

  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 1
  processLocally?: boolean
  onstart: (() => void) | null = null
  onspeechstart: (() => void) | null = null
  onresult: ((event: { resultIndex: number; results: FakeResult[] }) => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  /** 每次 start() 用的引擎（true=端侧，false=云端）。 */
  starts: boolean[] = []
  aborts = 0

  constructor() {
    FakeSpeechRecognition.instances.push(this)
  }

  start = vi.fn(() => {
    this.starts.push(Boolean(this.processLocally))
  })

  stop = vi.fn()

  abort = vi.fn(() => {
    this.aborts += 1
    // Chrome 的 abort() 会先派发 aborted，再派发 end。
    this.onerror?.({ error: 'aborted' })
    this.onend?.()
  })

  /** 模拟一次 onresult：把整个 results 列表交出去（和 Chrome 一致）。 */
  emitResult(results: FakeResult[], resultIndex = 0) {
    this.onresult?.({ resultIndex, results })
  }

  emitSpeechStart() {
    this.onspeechstart?.()
  }

  emitStart() {
    this.onstart?.()
  }

  emitEnd() {
    this.onend?.()
  }
}

const LONG_ENOUGH = '我觉得这个问题可以从业务目标和技术方案两方面来看'

function installFakeSpeech(availability: LocalSpeechAvailability | null = 'available') {
  FakeSpeechRecognition.instances = []
  FakeSpeechRecognition.availability = availability
  FakeSpeechRecognition.available = vi.fn(async () => availability ?? 'unavailable')
  ;(window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = FakeSpeechRecognition
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

async function renderSpeech() {
  const hook = renderHook(() => useSpeechRecognition())
  await flush() // SpeechRecognition.available() 的探测结果回来
  return hook
}

describe('useSpeechRecognition · 转写成文', () => {
  beforeEach(() => {
    installFakeSpeech('available')
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition
  })

  it('把「只拿到 interim、随后 onend」的字幕保留成最终文本（录音成功但转写为空的回归）', async () => {
    const { result } = await renderSpeech()
    act(() => result.current.start())

    const rec = FakeSpeechRecognition.instances[0]
    expect(rec.starts).toEqual([true]) // 端侧语言包可用 → 用端侧识别

    act(() => {
      rec.emitStart()
      rec.emitResult([res(LONG_ENOUGH, false)])
    })
    expect(result.current.interimText).toBe(LONG_ENOUGH)
    expect(result.current.finalText).toBe('')

    // 用户点「答完了」：浏览器只补了 onend，没给 isFinal。
    act(() => result.current.stop())
    act(() => rec.emitEnd())

    expect(result.current.finalText).toBe(LONG_ENOUGH)
    expect(result.current.interimText).toBe('')
  })

  it('会话被浏览器提前结束时先落袋，重启后的新结果继续往后拼', async () => {
    const { result } = await renderSpeech()
    act(() => result.current.start())

    const rec = FakeSpeechRecognition.instances[0]
    act(() => {
      rec.emitStart()
      rec.emitResult([res('第一句', false)])
      rec.emitEnd() // Chrome 静音自动 end，不会补 final
    })
    expect(result.current.finalText).toBe('第一句')

    act(() => {
      rec.emitStart()
      rec.emitResult([res('第二句', true)])
    })
    expect(result.current.finalText).toBe('第一句第二句')
    expect(result.current.interimText).toBe('')

    act(() => result.current.stop())
    act(() => rec.emitEnd())
    expect(result.current.finalText).toBe('第一句第二句')
  })

  it('端侧引擎有在听但一条字幕都不出时，自动切到浏览器默认识别', async () => {
    vi.useFakeTimers()
    const { result } = await renderSpeech()
    act(() => result.current.start())

    const rec = FakeSpeechRecognition.instances[0]
    act(() => {
      rec.emitStart()
      rec.emitSpeechStart() // 检测到人声
    })
    // 端侧识别像 Chrome 159 那样只触发 speechstart、不派发 result
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(result.current.engine).toBe('cloud')
    expect(result.current.notice).toContain('端侧语音识别没有返回字幕')
    expect(rec.aborts).toBeGreaterThan(0)

    // abort → onend → 160ms 后按新引擎重启
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(rec.starts).toEqual([true, false]) // 第二次 start() 换成云端
  })

  it('两个引擎都没出字幕时停下并说明录音仍在，而不是继续干等', async () => {
    vi.useFakeTimers()
    const { result } = await renderSpeech()
    act(() => result.current.start())

    const rec = FakeSpeechRecognition.instances[0]
    act(() => {
      rec.emitStart()
      rec.emitSpeechStart()
    })
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    act(() => {
      vi.advanceTimersByTime(200)
    })
    act(() => {
      rec.emitStart()
      rec.emitSpeechStart()
    })
    act(() => {
      vi.advanceTimersByTime(4000)
    })

    expect(result.current.error).toBe(describeSpeechFailure('silent'))
    expect(result.current.listening).toBe(false)
    expect(rec.starts).toEqual([true, false])
  })

  it('云端 network 失败且端侧已经试过（没字幕）时，给出「两边都没结果」的说明', async () => {
    vi.useFakeTimers()
    const { result } = await renderSpeech()
    act(() => result.current.start())

    const rec = FakeSpeechRecognition.instances[0]
    act(() => {
      rec.emitStart()
      rec.emitSpeechStart()
    })
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    act(() => {
      vi.advanceTimersByTime(200)
    })
    act(() => {
      rec.emitStart()
      rec.onerror?.({ error: 'network' })
    })
    act(() => {
      vi.advanceTimersByTime(1000) // 云端 network 重试 1 次
    })
    act(() => {
      rec.emitStart()
      rec.onerror?.({ error: 'network' })
    })

    expect(result.current.error).toBe(describeSpeechFailure('silent'))
    expect(result.current.listening).toBe(false)
  })
})
