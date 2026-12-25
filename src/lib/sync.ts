import type { PracticeSession } from '../types'

export interface SyncSnapshot {
  sessions: PracticeSession[]
  deletions: Record<string, number>
}

export async function syncWithServer(snapshot: SyncSnapshot): Promise<SyncSnapshot> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('当前离线')
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8_000)
  try {
    const response = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(snapshot),
      signal: controller.signal
    })
    if (!response.ok) throw new Error(`同步服务返回 HTTP ${response.status}`)
    const data = await response.json()
    return {
      sessions: Array.isArray(data.sessions) ? data.sessions : [],
      deletions: data.deletions && typeof data.deletions === 'object' ? data.deletions : {}
    }
  } finally {
    clearTimeout(timeout)
  }
}

export function mergeSnapshots(local: SyncSnapshot, remote: SyncSnapshot): SyncSnapshot {
  const sessionMap = new Map<string, PracticeSession>()
  for (const session of local.sessions) sessionMap.set(session.id, session)
  for (const session of remote.sessions) {
    const existing = sessionMap.get(session.id)
    if (!existing || Number(session.updatedAt) > Number(existing.updatedAt)) {
      sessionMap.set(session.id, session)
    }
  }

  const deletions: Record<string, number> = { ...local.deletions }
  for (const [id, deletedAt] of Object.entries(remote.deletions ?? {})) {
    deletions[id] = Math.max(Number(deletions[id] || 0), Number(deletedAt) || 0)
  }

  for (const [id, deletedAt] of Object.entries(deletions)) {
    const session = sessionMap.get(id)
    if (!session) continue
    if (Number(session.updatedAt) <= deletedAt) {
      sessionMap.delete(id)
    } else {
      delete deletions[id]
    }
  }

  return {
    sessions: Array.from(sessionMap.values()).sort((a, b) => b.startedAt - a.startedAt),
    deletions
  }
}

export function mergeSessionLists(
  localSessions: PracticeSession[],
  incomingSessions: PracticeSession[],
  localDeletions: Record<string, number>
): { sessions: PracticeSession[]; deletions: Record<string, number> } {
  return mergeSnapshots(
    { sessions: localSessions, deletions: localDeletions },
    { sessions: incomingSessions, deletions: {} }
  )
}
