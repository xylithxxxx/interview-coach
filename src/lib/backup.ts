import type { AppSettings, PracticeSession } from '../types'
import { DEFAULT_SETTINGS, mergeSettings } from './storage'

export interface BackupFile {
  app: 'interview-coach'
  version: 1
  exportedAt: number
  sessions: PracticeSession[]
  settings: Omit<AppSettings, 'ai'> & {
    ai: Omit<AppSettings['ai'], 'apiKey'>
  }
}

export function buildBackup(sessions: PracticeSession[], settings: AppSettings): BackupFile {
  const { apiKey: _apiKey, ...safeAi } = settings.ai
  return {
    app: 'interview-coach',
    version: 1,
    exportedAt: Date.now(),
    sessions,
    settings: {
      retainAudio: settings.retainAudio,
      defaultFollowUpLimit: settings.defaultFollowUpLimit,
      ai: safeAi
    }
  }
}

export function parseBackup(text: string): {
  sessions: PracticeSession[]
  settings?: Partial<AppSettings>
} {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('备份文件不是有效的 JSON')
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('备份文件内容为空')
  const data = parsed as Partial<BackupFile>
  if (data.app !== 'interview-coach') throw new Error('不是「面试教练」的备份文件')
  if (!Array.isArray(data.sessions)) throw new Error('备份文件缺少会话数据')

  const sessions = data.sessions.filter((session): session is PracticeSession => {
    return Boolean(
      session &&
        typeof session === 'object' &&
        typeof (session as PracticeSession).id === 'string' &&
        Array.isArray((session as PracticeSession).items)
    )
  })

  let settings: Partial<AppSettings> | undefined
  if (data.settings && typeof data.settings === 'object') {
    const merged = mergeSettings(DEFAULT_SETTINGS, data.settings as Partial<AppSettings>)
    settings = { ...merged, ai: { ...merged.ai, apiKey: '' } }
  }

  return { sessions, settings }
}
