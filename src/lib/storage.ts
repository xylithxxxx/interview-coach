import type { AppSettings, PracticeSession } from '../types'

const DB_KEY = 'interview-coach:v1:db'
const SETTINGS_KEY = 'interview-coach:v1:settings'

export interface LocalDb {
  sessions: PracticeSession[]
  deletions: Record<string, number>
}

export const DEFAULT_SETTINGS: AppSettings = {
  retainAudio: true,
  defaultFollowUpLimit: 1,
  ai: {
    provider: 'local',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    apiKey: ''
  }
}

export function loadLocalDb(): LocalDb {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (!raw) return { sessions: [], deletions: {} }
    const parsed = JSON.parse(raw)
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      deletions:
        parsed.deletions && typeof parsed.deletions === 'object' ? parsed.deletions : {}
    }
  } catch {
    return { sessions: [], deletions: {} }
  }
}

export function saveLocalDb(db: LocalDb): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  } catch (error) {
    console.warn('本地数据保存失败', error)
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw)
    return mergeSettings(DEFAULT_SETTINGS, parsed)
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch (error) {
    console.warn('设置保存失败', error)
  }
}

export function mergeSettings(base: AppSettings, incoming?: Partial<AppSettings>): AppSettings {
  return {
    ...base,
    ...incoming,
    ai: {
      ...base.ai,
      ...(incoming?.ai ?? {})
    }
  }
}
