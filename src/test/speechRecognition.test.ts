import { describe, expect, it } from 'vitest'
import {
  applySpeechResult,
  canInstallLocalSpeech,
  chooseSpeechEngine,
  commitSpeechTranscript,
  decideSilentEngine,
  decideSpeechError,
  describeSpeechFailure,
  EMPTY_SPEECH_TRANSCRIPT,
  MAX_CLOUD_NETWORK_RETRIES,
  SPEECH_NETWORK_RETRY_DELAY_MS,
  type LocalSpeechAvailability
} from '../lib/speechRecognition'

const local = (value: LocalSpeechAvailability | null) => value

describe('speech recognition strategy', () => {
  it('prefers on-device recognition only when the language pack is ready', () => {
    expect(chooseSpeechEngine('available')).toBe('local')
    expect(chooseSpeechEngine('downloadable')).toBe('cloud')
    expect(chooseSpeechEngine('downloading')).toBe('cloud')
    expect(chooseSpeechEngine('unavailable')).toBe('cloud')
    expect(chooseSpeechEngine(null)).toBe('cloud')
  })

  it('offers local install only for downloadable/downloading packs', () => {
    expect(canInstallLocalSpeech('downloadable')).toBe(true)
    expect(canInstallLocalSpeech('downloading')).toBe(true)
    expect(canInstallLocalSpeech('available')).toBe(false)
    expect(canInstallLocalSpeech('unavailable')).toBe(false)
    expect(canInstallLocalSpeech(null)).toBe(false)
  })

  it('ignores silence/abort and stops on permission or microphone errors', () => {
    const ctx = { engine: 'cloud' as const, local: null, networkRetries: 0 }
    expect(decideSpeechError('no-speech', ctx)).toEqual({ kind: 'ignore' })
    expect(decideSpeechError('aborted', ctx)).toEqual({ kind: 'ignore' })
    expect(decideSpeechError('not-allowed', ctx)).toMatchObject({
      kind: 'stop',
      reason: 'permission'
    })
    expect(decideSpeechError('service-not-allowed', ctx)).toMatchObject({
      kind: 'stop',
      reason: 'permission'
    })
    expect(decideSpeechError('audio-capture', ctx)).toMatchObject({
      kind: 'stop',
      reason: 'microphone'
    })
  })

  it('switches cloud network failures to on-device recognition when ready', () => {
    expect(
      decideSpeechError('network', { engine: 'cloud', local: 'available', networkRetries: 0 })
    ).toEqual({ kind: 'switch-to-local' })
  })

  it('retries cloud network failures once, then stops instead of looping forever', () => {
    const ctx = { engine: 'cloud' as const, local: null, networkRetries: 0 }
    expect(decideSpeechError('network', ctx)).toEqual({
      kind: 'retry',
      delayMs: SPEECH_NETWORK_RETRY_DELAY_MS
    })
    expect(decideSpeechError('network', { ...ctx, networkRetries: MAX_CLOUD_NETWORK_RETRIES }))
      .toMatchObject({ kind: 'stop', reason: 'network' })
    // 本地可下载时也不能无限重试：先停，交给用户点击「下载本地语言包」。
    expect(
      decideSpeechError('network', {
        engine: 'cloud',
        local: 'downloadable',
        networkRetries: MAX_CLOUD_NETWORK_RETRIES
      })
    ).toMatchObject({ kind: 'stop', reason: 'network' })
  })

  it('falls back to cloud when on-device language is unsupported, but not in a loop', () => {
    expect(
      decideSpeechError('language-not-supported', {
        engine: 'local',
        local: 'available',
        networkRetries: 0
      })
    ).toEqual({ kind: 'switch-to-cloud' })
    // 云端不认识该语言时直接停止，不再来回切换。
    expect(
      decideSpeechError('language-not-supported', {
        engine: 'cloud',
        local: 'available',
        networkRetries: 0
      })
    ).toMatchObject({ kind: 'stop', reason: 'generic' })
    // 端侧意外报 network → 退回云端。
    expect(
      decideSpeechError('network', { engine: 'local', local: 'available', networkRetries: 0 })
    ).toEqual({ kind: 'switch-to-cloud' })
  })

  it('describes failures without blaming the recording', () => {
    const installable = describeSpeechFailure('network', { canInstallLocal: true })
    expect(installable).toContain('录音已保留')
    expect(installable).toContain('本地语言包')

    const noInstall = describeSpeechFailure('network', { canInstallLocal: false })
    expect(noInstall).toContain('录音已保留')
    expect(noInstall).not.toContain('本地语言包')

    expect(describeSpeechFailure('generic', { code: 'bad-grammar' })).toContain('bad-grammar')
    expect(describeSpeechFailure('permission')).toContain('权限')
    expect(local('available')).toBe('available')
  })
})

describe('speech transcript accumulation', () => {
  const result = (transcript: string, isFinal: boolean) => ({
    isFinal,
    0: { transcript }
  })

  it('keeps interim text separate until a result is marked final', () => {
    let transcript = EMPTY_SPEECH_TRANSCRIPT
    transcript = applySpeechResult(transcript, {
      resultIndex: 0,
      results: [result('我觉得', false)]
    })
    expect(transcript).toEqual({ finalText: '', interimText: '我觉得' })

    transcript = applySpeechResult(transcript, {
      resultIndex: 0,
      results: [result('我觉得', true)]
    })
    expect(transcript).toEqual({ finalText: '我觉得', interimText: '' })
  })

  it('appends final segments and replaces interim text across events', () => {
    let transcript = EMPTY_SPEECH_TRANSCRIPT
    transcript = applySpeechResult(transcript, {
      resultIndex: 0,
      results: [result('首先', true), result('我们要', false)]
    })
    expect(transcript).toEqual({ finalText: '首先', interimText: '我们要' })

    transcript = applySpeechResult(transcript, {
      resultIndex: 1,
      results: [result('首先', true), result('我们要先看目标', false)]
    })
    expect(transcript).toEqual({ finalText: '首先', interimText: '我们要先看目标' })

    transcript = applySpeechResult(transcript, {
      resultIndex: 1,
      results: [result('首先', true), result('我们要先看目标。', true)]
    })
    expect(transcript).toEqual({ finalText: '首先我们要先看目标。', interimText: '' })
  })

  it('commits leftover interim text when the session ends (stop/onend)', () => {
    // 复现：说了一句话，浏览器只给了 interim（isFinal=false），然后 onend。
    // 旧实现会把它清空 → 「录音成功但转写是空的」。现在必须落成 finalText。
    let transcript = EMPTY_SPEECH_TRANSCRIPT
    transcript = applySpeechResult(transcript, {
      resultIndex: 0,
      results: [result('我觉得这个问题', false), result('可以从两方面看', false)]
    })
    expect(transcript.finalText).toBe('')

    transcript = commitSpeechTranscript(transcript)
    expect(transcript).toEqual({
      finalText: '我觉得这个问题可以从两方面看',
      interimText: ''
    })
    // 再提交一次不会重复追加。
    expect(commitSpeechTranscript(transcript)).toEqual(transcript)
  })

  it('keeps text that was final before the session ended', () => {
    let transcript = applySpeechResult(EMPTY_SPEECH_TRANSCRIPT, {
      resultIndex: 0,
      results: [result('第一段', true), result('第二段', false)]
    })
    transcript = commitSpeechTranscript(transcript)
    expect(transcript.finalText).toBe('第一段第二段')
    expect(transcript.interimText).toBe('')
  })
})

describe('silent engine watchdog', () => {
  it('falls back to the cloud engine when on-device recognition returns nothing', () => {
    expect(
      decideSilentEngine({ engine: 'local', local: 'available', tried: [] })
    ).toBe('switch-to-cloud')
  })

  it('falls back to on-device recognition when the cloud engine returns nothing', () => {
    expect(decideSilentEngine({ engine: 'cloud', local: 'available', tried: [] })).toBe(
      'switch-to-local'
    )
  })

  it('stops once both engines were given a chance', () => {
    expect(
      decideSilentEngine({ engine: 'cloud', local: 'available', tried: ['local'] })
    ).toBe('stop')
    expect(
      decideSilentEngine({ engine: 'local', local: 'available', tried: ['cloud'] })
    ).toBe('stop')
  })

  it('stops when the other engine cannot be used without a user gesture', () => {
    expect(decideSilentEngine({ engine: 'cloud', local: 'downloadable', tried: [] })).toBe('stop')
    expect(decideSilentEngine({ engine: 'cloud', local: null, tried: [] })).toBe('stop')
  })

  it('explains that nothing was transcribed and the recording is kept', () => {
    const copy = describeSpeechFailure('silent')
    expect(copy).toContain('录音已保留')
    expect(copy).toContain('端侧识别')
  })
})
