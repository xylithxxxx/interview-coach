import { create } from 'zustand'
import type {
  AppSettings,
  PracticeSession,
  SessionConfig,
  SyncState
} from '../types'
import { clearAudioStore, collectSessionAudioIds, deleteAudio } from '../lib/audioStore'
import { buildBackup, parseBackup } from '../lib/backup'
import { makeId } from '../lib/format'
import { getQuestionById } from '../data/questionBank'
import {
  createRetrySession as createRetryFromSource,
  createQuestionSession,
  createSessionFromConfig,
  type SessionDraftConfig
} from '../lib/sessionFactory'
import { loadLocalDb, loadSettings, mergeSettings, saveLocalDb, saveSettings } from '../lib/storage'
import { mergeSnapshots, syncWithServer } from '../lib/sync'

export interface ToastMessage {
  id: string
  message: string
  tone: 'info' | 'success' | 'warning' | 'error'
}

interface AppState {
  hydrated: boolean
  sessions: PracticeSession[]
  deletions: Record<string, number>
  settings: AppSettings
  syncState: SyncState
  syncError?: string
  toast?: ToastMessage
  initialize: () => Promise<void>
  createSession: (draft: SessionDraftConfig) => PracticeSession
  createRetrySession: (sourceSessionId: string, sourceItemId: string) => PracticeSession | null
  createQuestionPractice: (questionId: string) => PracticeSession | null
  saveSession: (session: PracticeSession) => PracticeSession
  deleteSession: (sessionId: string) => Promise<void>
  updateSettings: (settings: AppSettings) => void
  importBackup: (text: string) => Promise<number>
  exportBackupText: () => string
  clearAllData: () => Promise<void>
  syncNow: () => Promise<void>
  showToast: (message: string, tone?: ToastMessage['tone']) => void
  dismissToast: () => void
}

let syncTimer: number | undefined

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  sessions: [],
  deletions: {},
  settings: loadSettings(),
  syncState: 'idle',

  initialize: async () => {
    if (get().hydrated) return
    const db = loadLocalDb()
    set({
      hydrated: true,
      sessions: db.sessions.sort((a, b) => b.startedAt - a.startedAt),
      deletions: db.deletions,
      settings: loadSettings()
    })
    void get().syncNow()
  },

  createSession: (draft: SessionDraftConfig) => {
    const session = createSessionFromConfig(draft)
    return get().saveSession(session)
  },

  createRetrySession: (sourceSessionId: string, sourceItemId: string) => {
    const source = get().sessions.find((session) => session.id === sourceSessionId)
    const item = source?.items.find((candidate) => candidate.id === sourceItemId)
    if (!source || !item) return null
    const session = createRetryFromSource(source, item)
    return get().saveSession(session)
  },

  createQuestionPractice: (questionId: string) => {
    const question = getQuestionById(questionId)
    if (!question) return null
    const session = createQuestionSession(question, get().settings.defaultFollowUpLimit)
    return get().saveSession(session)
  },

  saveSession: (session: PracticeSession) => {
    const updated = { ...session, updatedAt: Date.now() }
    set((state) => {
      const exists = state.sessions.some((item) => item.id === updated.id)
      const sessions = exists
        ? state.sessions.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...state.sessions]
      sessions.sort((a, b) => b.startedAt - a.startedAt)
      saveLocalDb({ sessions, deletions: state.deletions })
      return { sessions }
    })
    scheduleSync(get)
    return updated
  },

  deleteSession: async (sessionId: string) => {
    const target = get().sessions.find((session) => session.id === sessionId)
    if (!target) return
    const audioIds = collectSessionAudioIds(target)
    await Promise.all(audioIds.map((id) => deleteAudio(id)))
    set((state) => {
      const sessions = state.sessions.filter((session) => session.id !== sessionId)
      const deletions = { ...state.deletions, [sessionId]: Date.now() }
      saveLocalDb({ sessions, deletions })
      return { sessions, deletions }
    })
    scheduleSync(get)
  },

  updateSettings: (settings: AppSettings) => {
    saveSettings(settings)
    set({ settings })
  },

  importBackup: async (text: string) => {
    const incoming = parseBackup(text)
    const state = get()
    const merged = mergeSnapshots(
      { sessions: state.sessions, deletions: state.deletions },
      { sessions: incoming.sessions, deletions: {} }
    )
    let nextSettings = state.settings
    if (incoming.settings) {
      nextSettings = mergeSettings(state.settings, {
        ...incoming.settings,
        ai: { ...state.settings.ai, ...(incoming.settings.ai ?? {}), apiKey: state.settings.ai.apiKey }
      })
      saveSettings(nextSettings)
    }
    set({ sessions: merged.sessions, deletions: merged.deletions, settings: nextSettings })
    saveLocalDb({ sessions: merged.sessions, deletions: merged.deletions })
    await get().syncNow()
    return incoming.sessions.length
  },

  exportBackupText: () => {
    const { sessions, settings } = get()
    return JSON.stringify(buildBackup(sessions, settings), null, 2)
  },

  clearAllData: async () => {
    const state = get()
    const deletions = { ...state.deletions }
    const now = Date.now()
    for (const session of state.sessions) {
      deletions[session.id] = now
    }
    await clearAudioStore()
    set({ sessions: [], deletions })
    saveLocalDb({ sessions: [], deletions })
    await get().syncNow()
  },

  syncNow: async () => {
    if (get().syncState === 'syncing') return
    set({ syncState: 'syncing', syncError: undefined })
    try {
      const current = get()
      const remote = await syncWithServer({
        sessions: current.sessions,
        deletions: current.deletions
      })
      const latest = get()
      const merged = mergeSnapshots(
        { sessions: latest.sessions, deletions: latest.deletions },
        remote
      )
      saveLocalDb(merged)
      set({ sessions: merged.sessions, deletions: merged.deletions, syncState: 'synced' })
    } catch (error) {
      set({
        syncState: 'offline',
        syncError: error instanceof Error ? error.message : '同步服务不可用'
      })
    }
  },

  showToast: (message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = makeId('toast')
    set({ toast: { id, message, tone } })
    window.setTimeout(() => {
      if (get().toast?.id === id) set({ toast: undefined })
    }, 3200)
  },

  dismissToast: () => set({ toast: undefined })
}))

function scheduleSync(get: () => AppState) {
  if (syncTimer) window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    void get().syncNow()
  }, 600)
}

export type { SessionConfig }
