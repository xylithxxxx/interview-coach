import type { EvidenceRef, KeyPoint, SpeechSummary } from '../types'

export const FILLER_WORDS = ['呃', '嗯', '然后', '就是', '那个'] as const

const DEFAULT_UNITS_PER_MINUTE = 245

export function countSpokenUnits(text: string): number {
  if (!text.trim()) return 0
  const cjk = text.match(/[\u3400-\u9fff]/g)?.length ?? 0
  const latin = text.match(/[A-Za-z0-9]+(?:[._-][A-Za-z0-9]+)*/g)?.length ?? 0
  return cjk + latin
}

export function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return []
  let sentences = cleaned
    .split(/[。！？!?；;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)

  if (sentences.length === 1 && cleaned.length > 70) {
    const clauses = cleaned
      .split(/[，,、]+/)
      .map((part) => part.trim())
      .filter(Boolean)
    if (clauses.length > 1) {
      sentences = []
      let buffer = ''
      for (const clause of clauses) {
        const next = buffer ? `${buffer}，${clause}` : clause
        if (next.length >= 22 || buffer.length >= 30) {
          sentences.push(buffer || clause)
          buffer = ''
        } else {
          buffer = next
        }
      }
      if (buffer) sentences.push(buffer)
    }
  }

  return sentences.filter(Boolean)
}

export function estimateDurationMs(text: string): number {
  const units = countSpokenUnits(text)
  if (!units) return 0
  return Math.round((units / DEFAULT_UNITS_PER_MINUTE) * 60_000)
}

export function calculateSpeechSummary(
  transcript: string,
  durationMs: number,
  durationEstimated: boolean
): SpeechSummary {
  const spokenUnits = countSpokenUnits(transcript)
  const effectiveDuration = durationMs > 0 ? durationMs : estimateDurationMs(transcript)
  const estimated = durationEstimated || durationMs <= 0
  const fillers = FILLER_WORDS.map((word) => ({
    word,
    count: countOccurrences(transcript, word)
  })).filter((item) => item.count > 0)
  const fillerCount = fillers.reduce((sum, item) => sum + item.count, 0)
  const wordsPerMinute =
    effectiveDuration > 0 && spokenUnits > 0
      ? Math.round(spokenUnits / (effectiveDuration / 60_000))
      : null

  return {
    durationMs: effectiveDuration,
    durationEstimated: estimated,
    spokenUnits,
    wordsPerMinute,
    fillerCount,
    fillers
  }
}

export function countOccurrences(text: string, word: string): number {
  if (!text || !word) return 0
  let count = 0
  let index = 0
  while (index < text.length) {
    const found = text.indexOf(word, index)
    if (found === -1) break
    count += 1
    index = found + word.length
  }
  return count
}

export function keywordMatches(text: string, keyword: string): boolean {
  if (!text || !keyword) return false
  try {
    return new RegExp(`(?:${keyword})`, 'i').test(text)
  } catch {
    return text.toLowerCase().includes(keyword.toLowerCase())
  }
}

export function getKeywordDiagnostics(text: string, keyPoint: KeyPoint) {
  const hit: string[] = []
  const missed: string[] = []
  for (const keyword of keyPoint.keywords) {
    if (keywordMatches(text, keyword)) hit.push(keyword)
    else missed.push(keyword)
  }
  return { hit, missed }
}

export function requiredKeywordHits(keyPoint: KeyPoint): number {
  if (keyPoint.minHits !== undefined) return keyPoint.minHits
  return Math.max(1, Math.min(2, Math.ceil(keyPoint.keywords.length / 2)))
}

export function keyPointStatus(text: string, keyPoint: KeyPoint): 'correct' | 'partial' | 'missing' {
  const { hit } = getKeywordDiagnostics(text, keyPoint)
  if (hit.length >= requiredKeywordHits(keyPoint)) return 'correct'
  if (hit.length > 0) return 'partial'
  return 'missing'
}

export function buildSentenceRefs(
  transcript: string,
  durationMs: number,
  durationEstimated: boolean,
  attemptId?: string,
  limit = 3
): EvidenceRef[] {
  const sentences = splitSentences(transcript).slice(0, limit)
  const totalChars = Math.max(1, transcript.length)
  const effectiveDuration =
    durationMs > 0 ? durationMs : durationEstimated ? estimateDurationMs(transcript) : 0
  let cursor = 0
  return sentences.map((sentence) => {
    const index = transcript.indexOf(sentence, cursor)
    const start = index >= 0 ? index : cursor
    cursor = start + sentence.length
    return {
      quote: sentence,
      timestampMs:
        effectiveDuration > 0 ? Math.round((start / totalChars) * effectiveDuration) : null,
      attemptId
    }
  })
}

export function findEvidenceByKeywords(
  attempts: Array<{ id: string; transcript: string; durationMs: number; durationEstimated: boolean }>,
  keywords: string[]
): EvidenceRef | null {
  for (const attempt of attempts) {
    if (!attempt.transcript.trim()) continue
    const sentences = splitSentences(attempt.transcript)
    const totalChars = Math.max(1, attempt.transcript.length)
    const duration =
      attempt.durationMs > 0 ? attempt.durationMs : estimateDurationMs(attempt.transcript)
    let cursor = 0
    for (const sentence of sentences) {
      const index = attempt.transcript.indexOf(sentence, cursor)
      const start = index >= 0 ? index : cursor
      cursor = start + sentence.length
      if (keywords.some((keyword) => keywordMatches(sentence, keyword))) {
        return {
          quote: sentence,
          timestampMs: Math.round((start / totalChars) * duration),
          attemptId: attempt.id
        }
      }
    }
  }
  return null
}

export function findEvidenceByFiller(
  attempts: Array<{ id: string; transcript: string; durationMs: number; durationEstimated: boolean }>
): EvidenceRef | null {
  const terms = FILLER_WORDS.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return findEvidenceByKeywords(attempts, terms)
}

export function findEvidenceByPattern(
  attempts: Array<{ id: string; transcript: string; durationMs: number; durationEstimated: boolean }>,
  pattern: string
): EvidenceRef | null {
  return findEvidenceByKeywords(attempts, [pattern])
}

export function termDisplayLabel(keyword: string): string {
  const overrides: Record<string, string> = {
    '\\d+[%％万千百倍]|提升|降低|缩短|增长': '量化结果',
    '\\d+[%％万倍]|提升|降低|从.*到': '量化结果',
    '\\d+[%％万千百倍]': '量化结果',
    '\\d+年|经验|前端|工程师': '经验年限',
    '\\d+年|经验|工程师': '经验年限',
    '\\d+[%％万倍]|提升|降低': '量化结果',
    'O\\(1\\)|O\\(1\\)': 'O(1)',
    '2\\.5|2.5': '≤2.5s',
    '0\\.1|0.1': '≤0.1',
    '200|主线程|长任务|阻塞': '200ms / 主线程',
    'type.*module|type': 'type 字段',
    'HTML.*no-cache|no-cache|no-store': 'no-cache',
    'position.*z-index|定位.*z-index|z-index': 'z-index',
    'try\\s*\\/?\\s*catch|try catch': 'try/catch',
    'Content-Type.*application\/json|自定义请求头|Authorization|PUT|DELETE': 'JSON / 自定义头',
    'Access-Control-Allow-Methods|Allow-Headers': 'Allow-Methods / Headers',
    'credentials|withCredentials|Cookie': 'credentials / Cookie',
    'Allow-Credentials|精确来源|不能.*\\*|不能是.*星': 'Allow-Credentials'
  }
  if (Object.prototype.hasOwnProperty.call(overrides, keyword)) return overrides[keyword]
  const candidates = keyword.split('|').map((part) => part.trim()).filter(Boolean)
  const readable = candidates.map((candidate) => {
    if (/^\\d\+|\\d\+\[|\.\*|\\s|\\\(/.test(candidate)) return ''
    const cleaned = candidate
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\./g, '.')
      .replace(/\\\//g, '/')
      .replace(/\.\*/g, '…')
    if (/^[\w\u3400-\u9fff.()/ +\-]{1,18}$/.test(cleaned)) return cleaned
    return ''
  })
  return readable.find(Boolean) || candidates[0]?.replace(/[\\+?*(){}[\]]/g, '') || keyword
}
