const DB_NAME = 'interview-coach-audio'
const STORE_NAME = 'audio'
const DB_VERSION = 1

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })
}

export async function putAudio(id: string, blob: Blob): Promise<boolean> {
  const db = await openAudioDb()
  if (!db) return false
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(blob, id)
    tx.oncomplete = () => {
      db.close()
      resolve(true)
    }
    tx.onerror = () => {
      db.close()
      resolve(false)
    }
  })
}

export async function getAudio(id: string): Promise<Blob | null> {
  const db = await openAudioDb()
  if (!db) return null
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const request = tx.objectStore(STORE_NAME).get(id)
    request.onsuccess = () => {
      db.close()
      resolve(request.result instanceof Blob ? request.result : null)
    }
    request.onerror = () => {
      db.close()
      resolve(null)
    }
  })
}

export async function deleteAudio(id: string): Promise<void> {
  const db = await openAudioDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(id)
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      resolve()
    }
  })
}

export async function clearAudioStore(): Promise<void> {
  const db = await openAudioDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).clear()
    tx.oncomplete = () => {
      db.close()
      resolve()
    }
    tx.onerror = () => {
      db.close()
      resolve()
    }
  })
}

export function collectSessionAudioIds(session: {
  items: Array<{
    mainAnswer?: { audioId?: string | null }
    followUps?: Array<{ audioId?: string | null }>
  }>
}): string[] {
  const ids = new Set<string>()
  for (const item of session.items) {
    if (item.mainAnswer?.audioId) ids.add(item.mainAnswer.audioId)
    for (const followUp of item.followUps ?? []) {
      if (followUp.audioId) ids.add(followUp.audioId)
    }
  }
  return Array.from(ids)
}
