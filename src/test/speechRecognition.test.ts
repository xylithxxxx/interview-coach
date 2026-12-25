import { describe, expect, it } from 'vitest'
import {
  canInstallLocalSpeech,
  chooseSpeechEngine,
  decideSpeechError,
  describeSpeechFailure,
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
