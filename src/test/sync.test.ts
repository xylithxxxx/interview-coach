import { describe, expect, it } from 'vitest'
import { mergeSnapshots, type SyncSnapshot } from '../lib/sync'
import type { PracticeSession } from '../types'

function session(id: string, updatedAt: number): PracticeSession {
  return {
    id,
    title: id,
    config: {
      role: 'web-frontend',
      roleName: 'Web 前端工程师',
      questionTypes: [],
      questionCount: 1,
      followUpLimit: 1,
      questionSource: 'system'
    },
    status: 'completed',
    startedAt: updatedAt - 10,
    updatedAt,
    items: []
  }
}

describe('sync merge', () => {
  it('keeps the newest session and honors newer tombstones', () => {
    const local: SyncSnapshot = {
      sessions: [session('a', 100), session('b', 200)],
      deletions: { b: 250, d: 500 }
    }
    const remote: SyncSnapshot = {
      sessions: [session('a', 300), session('c', 150), session('d', 400)],
      deletions: { e: 600 }
    }
    const merged = mergeSnapshots(local, remote)
    const ids = merged.sessions.map((item) => item.id)

    expect(ids).toEqual(expect.arrayContaining(['a', 'c']))
    expect(ids).not.toContain('b')
    expect(ids).not.toContain('d')
    expect(merged.sessions.find((item) => item.id === 'a')?.updatedAt).toBe(300)
    expect(merged.deletions.b).toBe(250)
    expect(merged.deletions.d).toBe(500)
    expect(merged.deletions.e).toBe(600)
  })

  it('does not resurrect a session updated after an older tombstone', () => {
    const merged = mergeSnapshots(
      { sessions: [session('new', 900)], deletions: {} },
      { sessions: [], deletions: { new: 500 } }
    )
    expect(merged.sessions.map((item) => item.id)).toContain('new')
    expect(merged.deletions.new).toBeUndefined()
  })
})
