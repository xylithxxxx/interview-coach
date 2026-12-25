import { describe, expect, it } from 'vitest'
import { buildBackup, parseBackup } from '../lib/backup'
import { DEFAULT_SETTINGS } from '../lib/storage'
import type { PracticeSession } from '../types'

const session: PracticeSession = {
  id: 'session-1',
  title: '测试',
  config: {
    role: 'web-frontend',
    roleName: 'Web 前端工程师',
    questionTypes: [],
    questionCount: 1,
    followUpLimit: 1,
    questionSource: 'system'
  },
  status: 'completed',
  startedAt: 1,
  updatedAt: 2,
  items: []
}

describe('backup format', () => {
  it('redacts the API key and round-trips sessions', () => {
    const backup = buildBackup([session], {
      ...DEFAULT_SETTINGS,
      ai: { ...DEFAULT_SETTINGS.ai, apiKey: 'sk-secret' }
    })
    expect(JSON.stringify(backup)).not.toContain('sk-secret')
    expect('apiKey' in backup.settings.ai).toBe(false)

    const parsed = parseBackup(JSON.stringify(backup))
    expect(parsed.sessions).toHaveLength(1)
    expect(parsed.sessions[0].id).toBe('session-1')
    expect(parsed.settings?.ai?.apiKey).toBe('')
  })

  it('rejects files that are not interview-coach backups', () => {
    expect(() => parseBackup('{"app":"other","sessions":[]}')).toThrow('不是「面试教练」的备份文件')
    expect(() => parseBackup('not json')).toThrow('有效的 JSON')
  })
})
