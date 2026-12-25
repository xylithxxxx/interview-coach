import { useEffect, useState } from 'react'
import type { PracticeSession } from '../types'
import { getAudio } from '../lib/audioStore'

export function useAudioUrls(session: PracticeSession | null | undefined): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!session) {
      setUrls({})
      return
    }
    let cancelled = false
    const created: string[] = []
    const audioIds = new Set<string>()
    for (const item of session.items) {
      if (item.mainAnswer?.audioId) audioIds.add(item.mainAnswer.audioId)
      for (const followUp of item.followUps) {
        if (followUp.audioId) audioIds.add(followUp.audioId)
      }
    }

    void (async () => {
      const entries: Array<[string, string]> = []
      for (const id of audioIds) {
        const blob = await getAudio(id)
        if (!blob || cancelled) continue
        const url = URL.createObjectURL(blob)
        created.push(url)
        entries.push([id, url])
      }
      if (!cancelled) setUrls(Object.fromEntries(entries))
    })()

    return () => {
      cancelled = true
      created.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [session])

  return urls
}
