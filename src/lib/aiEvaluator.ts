import type {
  AIConfig,
  AnswerAttempt,
  Evaluation,
  ExpressionDiagnosis,
  FollowUpAttempt,
  InterviewQuestion,
  KeyLoss,
  KnowledgeCheck,
  KnowledgeStatus,
  TrackEvaluation,
  TrackKey
} from '../types'
import { clamp, round1, truncate } from './format'
import { estimateDurationMs, splitSentences } from './speechMetrics'

const TRACKS: TrackKey[] = ['content', 'structure', 'clarity', 'impact']
const VALID_STATUSES: KnowledgeStatus[] = ['correct', 'partial', 'missing', 'wrong', 'follow_up']
const TRACK_WEIGHT: Record<TrackKey, number> = {
  content: 40,
  structure: 25,
  clarity: 20,
  impact: 15
}

type Attempt = Pick<AnswerAttempt, 'id' | 'transcript' | 'durationMs' | 'durationEstimated'>

interface AIResponse {
  summary?: string
  opening30s?: { conclusionFirst?: boolean; comment?: string }
  tracks?: Partial<
    Record<
      TrackKey,
      {
        score?: number
        comment?: string
        evidenceQuotes?: string[]
        evidence?: Array<{ quote?: string; timestampMs?: number | null }>
      }
    >
  >
  knowledgeCheck?: Array<{
    keyPointId?: string
    status?: string
    explanation?: string
    evidenceQuotes?: string[]
  }>
  keyLosses?: Array<{
    category?: string
    title?: string
    quote?: string
    problem?: string
    better?: string
  }>
  expressionDiagnosis?: Array<{
    area?: string
    phenomenon?: string
    listenerEffect?: string
    rewrite?: string
  }>
  strengths?: string[]
  nextActions?: string[]
}

export async function evaluateAnswerWithAI(
  aiConfig: AIConfig,
  question: InterviewQuestion,
  main: AnswerAttempt,
  followUps: FollowUpAttempt[],
  baseline: Evaluation
): Promise<Evaluation> {
  try {
    if (!aiConfig.baseUrl.trim() || !aiConfig.model.trim()) {
      throw new Error('AI 接口地址或模型名称为空')
    }
    const messages = buildMessages(question, main, followUps)
    const response = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ config: aiConfig, messages })
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      throw new Error(payload?.error || `评估接口返回 HTTP ${response.status}`)
    }
    const content = String(payload?.content ?? '')
    const parsed = parseJsonObject(content)
    return mergeAIResult(parsed as AIResponse, question, main, followUps, baseline)
  } catch (error) {
    return {
      ...baseline,
      engine: 'local',
      engineNote: `AI 接口不可用，已切换到本地规则引擎：${
        error instanceof Error ? error.message : '未知错误'
      }`
    }
  }
}

function buildMessages(question: InterviewQuestion, main: AnswerAttempt, followUps: FollowUpAttempt[]) {
  const rubric = question.keyPoints.map((point) => ({
    keyPointId: point.id,
    label: point.label,
    explanation: point.explanation,
    keywords: point.keywords.map((keyword) => keyword.replace(/\\/g, '')),
    importance: point.importance ?? 2
  }))

  const context = {
    question: {
      prompt: question.prompt,
      type: question.type,
      domain: question.domain
    },
    rubric,
    mainAnswer: {
      transcript: main.transcript,
      durationMs: main.durationMs || estimateDurationMs(main.transcript)
    },
    followUps: followUps.map((item) => ({
      prompt: item.prompt,
      transcript: item.skipped ? '' : item.transcript,
      skipped: Boolean(item.skipped)
    }))
  }

  return [
    {
      role: 'system',
      content: [
        '你是「面试教练」的面试评估器。你严格、直接、具体，不毒舌，不编造。',
        '只能依据用户实际说过的转写评分；没有证据不得给分或扣分。',
        '四条分轨均为 0–5 分：content 内容知识点；structure 结构逻辑；clarity 表达清晰度；impact 亮点说服力。',
        'knowledgeCheck 状态只能是：correct（讲对）、partial（没讲透）、missing（没讲到）、wrong（讲错）、follow_up（追问后补上，按半对）。',
        'keyLosses 最多 3 条；每条 quote 必须是转写中的原句，漏答时 quote 填空字符串。',
        'nextActions 最多 3 条，必须下一题就能用。',
        'summary 不超过 30 个汉字。',
        '只输出一个 JSON 对象，不要 Markdown 代码块，不要额外解释。',
        'JSON 结构：',
        '{"summary":"","opening30s":{"conclusionFirst":true,"comment":""},"tracks":{"content":{"score":3,"comment":"","evidenceQuotes":[""]},"structure":{"score":3,"comment":"","evidenceQuotes":[""]},"clarity":{"score":3,"comment":"","evidenceQuotes":[""]},"impact":{"score":3,"comment":"","evidenceQuotes":[""]}},"knowledgeCheck":[{"keyPointId":"","status":"correct","explanation":"","evidenceQuotes":[""]}],"keyLosses":[{"category":"content","title":"","quote":"","problem":"","better":""}],"expressionDiagnosis":[{"area":"结构","phenomenon":"","listenerEffect":"","rewrite":""}],"strengths":[""],"nextActions":[""]}'
      ].join('\n')
    },
    {
      role: 'user',
      content: JSON.stringify(context, null, 2)
    }
  ]
}

function parseJsonObject(content: string): AIResponse {
  const stripped = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
  const start = stripped.indexOf('{')
  const end = stripped.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('模型输出不是 JSON 对象')
  return JSON.parse(stripped.slice(start, end + 1)) as AIResponse
}

function mergeAIResult(
  ai: AIResponse,
  question: InterviewQuestion,
  main: AnswerAttempt,
  followUps: FollowUpAttempt[],
  baseline: Evaluation
): Evaluation {
  const attempts: Attempt[] = [
    main,
    ...followUps.filter((item) => !item.skipped && item.transcript.trim())
  ]
  const allTranscripts = attempts.map((attempt) => attempt.transcript)
  const allText = allTranscripts.join('\n')

  const tracks = Object.fromEntries(
    TRACKS.map((key) => {
      const candidate = ai.tracks?.[key]
      const fallback = baseline.tracks[key]
      if (!candidate || typeof candidate.score !== 'number' || Number.isNaN(candidate.score)) {
        return [key, fallback]
      }
      const rawQuotes = [
        ...(Array.isArray(candidate.evidenceQuotes) ? candidate.evidenceQuotes : []),
        ...(Array.isArray(candidate.evidence)
          ? candidate.evidence.map((item) => item.quote ?? '').filter(Boolean)
          : [])
      ]
      const evidence = sanitizeEvidence(rawQuotes, attempts)
      return [
        key,
        {
          key,
          score: clamp(round1(candidate.score), 0, 5),
          comment:
            typeof candidate.comment === 'string' && candidate.comment.trim()
              ? truncate(candidate.comment.trim(), 80)
              : fallback.comment,
          evidence: evidence.length ? evidence : fallback.evidence
        } satisfies TrackEvaluation
      ]
    })
  ) as Record<TrackKey, TrackEvaluation>

  const knowledgeCheck: KnowledgeCheck[] = question.keyPoints.map((point) => {
    const fallback = baseline.knowledgeCheck.find((check) => check.keyPointId === point.id)!
    const candidate = ai.knowledgeCheck?.find((item) => item.keyPointId === point.id)
    if (!candidate || !candidate.status || !VALID_STATUSES.includes(candidate.status as KnowledgeStatus)) {
      return fallback
    }
    const status = candidate.status as KnowledgeStatus
    const evidence =
      status === 'missing'
        ? []
        : sanitizeEvidence(candidate.evidenceQuotes ?? [], attempts)
    return {
      ...fallback,
      status,
      explanation:
        typeof candidate.explanation === 'string' && candidate.explanation.trim()
          ? truncate(candidate.explanation.trim(), 180)
          : fallback.explanation,
      evidence: evidence.length ? evidence : fallback.evidence
    }
  })

  const keyLosses = sanitizeKeyLosses(ai.keyLosses, attempts, baseline.keyLosses)
  const expressionDiagnosis = sanitizeExpressionDiagnosis(ai.expressionDiagnosis, baseline.expressionDiagnosis)
  const strengths = sanitizeStringList(ai.strengths, 1, 2, baseline.strengths, 80)
  const nextActions = sanitizeStringList(ai.nextActions, 1, 3, baseline.nextActions, 70)

  const overallScore = round1(
    TRACKS.reduce((sum, key) => sum + (tracks[key].score / 5) * TRACK_WEIGHT[key], 0)
  )

  const opening30s = {
    ...baseline.opening30s,
    conclusionFirst:
      typeof ai.opening30s?.conclusionFirst === 'boolean'
        ? ai.opening30s.conclusionFirst
        : baseline.opening30s.conclusionFirst,
    comment:
      typeof ai.opening30s?.comment === 'string' && ai.opening30s.comment.trim()
        ? truncate(ai.opening30s.comment.trim(), 60)
        : baseline.opening30s.comment
  }
  opening30s.verdict = opening30s.conclusionFirst ? 'good' : 'warning'

  return {
    ...baseline,
    engine: 'ai',
    engineNote: undefined,
    overallScore,
    tracks,
    summary:
      typeof ai.summary === 'string' && ai.summary.trim()
        ? truncate(ai.summary.trim(), 30)
        : baseline.summary,
    opening30s,
    knowledgeCheck,
    termHitRate: baseline.termHitRate,
    keyLosses: keyLosses.length ? keyLosses : baseline.keyLosses,
    expressionDiagnosis: expressionDiagnosis.length
      ? expressionDiagnosis
      : baseline.expressionDiagnosis,
    strengths,
    nextActions,
    followUpReview: rebuildFollowUpReview(question, followUps, knowledgeCheck),
    generatedAt: new Date().toISOString()
  }
}

function sanitizeEvidence(quotes: string[], attempts: Attempt[]) {
  const result = []
  for (const rawQuote of quotes) {
    const quote = rawQuote.trim()
    if (!quote) continue
    const found = findQuoteInAttempts(quote, attempts)
    if (found) result.push(found)
  }
  return result
}

function findQuoteInAttempts(quote: string, attempts: Attempt[]) {
  const normalized = normalize(quote)
  if (normalized.length < 3) return null
  for (const attempt of attempts) {
    if (normalize(attempt.transcript).includes(normalized)) {
      const index = attempt.transcript.indexOf(quote)
      const safeIndex = index >= 0 ? index : findNormalizedIndex(attempt.transcript, normalized)
      const duration =
        attempt.durationMs > 0 ? attempt.durationMs : estimateDurationMs(attempt.transcript)
      const timestampMs =
        safeIndex >= 0
          ? Math.round((safeIndex / Math.max(1, attempt.transcript.length)) * duration)
          : null
      return { quote, timestampMs, attemptId: attempt.id }
    }
    const sentences = splitSentences(attempt.transcript)
    const matchedSentence = sentences.find((sentence) => normalize(sentence).includes(normalized))
    if (matchedSentence) {
      const index = attempt.transcript.indexOf(matchedSentence)
      const duration =
        attempt.durationMs > 0 ? attempt.durationMs : estimateDurationMs(attempt.transcript)
      return {
        quote: matchedSentence,
        timestampMs:
          index >= 0
            ? Math.round((index / Math.max(1, attempt.transcript.length)) * duration)
            : null,
        attemptId: attempt.id
      }
    }
  }
  return null
}

function findNormalizedIndex(text: string, normalizedQuote: string): number {
  const normalizedText = normalize(text)
  return normalizedQuote ? text.indexOf(normalizedQuote) : -1
}

function normalize(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase()
}

function sanitizeKeyLosses(
  input: AIResponse['keyLosses'],
  attempts: Attempt[],
  fallback: KeyLoss[]
): KeyLoss[] {
  if (!Array.isArray(input)) return []
  const result: KeyLoss[] = []
  for (let index = 0; index < input.length && result.length < 3; index += 1) {
    const item = input[index]
    if (!item || typeof item.title !== 'string' || !item.title.trim()) continue
    const category = TRACKS.includes(item.category as TrackKey)
      ? (item.category as TrackKey)
      : 'content'
    const evidence = item.quote ? findQuoteInAttempts(item.quote, attempts) : null
    result.push({
      id: `ai-loss-${index}`,
      category,
      title: truncate(item.title.trim(), 40),
      quote: evidence?.quote ?? '（全段未提及）',
      timestampMs: evidence?.timestampMs ?? null,
      attemptId: evidence?.attemptId,
      problem:
        typeof item.problem === 'string' && item.problem.trim()
          ? truncate(item.problem.trim(), 120)
          : '这是本次回答最值得优先修正的一处。',
      better:
        typeof item.better === 'string' && item.better.trim()
          ? truncate(item.better.trim(), 160)
          : '补全要点后再用一句话举例说明。'
    })
  }
  return result.length ? result : fallback
}

function sanitizeExpressionDiagnosis(
  input: AIResponse['expressionDiagnosis'],
  fallback: ExpressionDiagnosis[]
): ExpressionDiagnosis[] {
  if (!Array.isArray(input)) return []
  const result: ExpressionDiagnosis[] = []
  for (const item of input) {
    if (!item || !item.phenomenon || !item.rewrite) continue
    result.push({
      area: truncate(String(item.area || '表达'), 16),
      phenomenon: truncate(String(item.phenomenon), 120),
      listenerEffect: truncate(String(item.listenerEffect || '面试官会更难抓住重点。'), 120),
      rewrite: truncate(String(item.rewrite), 140)
    })
    if (result.length >= 4) break
  }
  return result.length ? result : fallback
}

function sanitizeStringList(
  input: unknown,
  min: number,
  max: number,
  fallback: string[],
  maxLength: number
): string[] {
  if (!Array.isArray(input)) return fallback
  const cleaned = input
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => truncate(item.trim(), maxLength))
    .slice(0, max)
  return cleaned.length >= min ? cleaned : fallback
}

function rebuildFollowUpReview(
  question: InterviewQuestion,
  followUps: FollowUpAttempt[],
  knowledgeCheck: KnowledgeCheck[]
) {
  if (!followUps.length) return { asked: false, items: [] }
  return {
    asked: true,
    items: followUps.map((item) => {
      const point = question.keyPoints.find((candidate) => candidate.id === item.keyPointId)
      const check = knowledgeCheck.find((candidate) => candidate.keyPointId === item.keyPointId)
      let assessment = '追问后仍未覆盖这个要点。'
      if (item.skipped) assessment = '你选择了跳过，按未覆盖计。'
      else if (check?.status === 'follow_up' || check?.status === 'correct') {
        assessment = `补上了「${point?.label ?? '该要点'}」，按半对记。`
      } else if (check?.status === 'partial') assessment = '提到了相关词，但还没有讲完整。'
      return {
        prompt: item.prompt,
        why: `主答没有覆盖「${point?.label ?? '该要点'}」。`,
        assessment,
        rescuedKeyPoint: check?.status === 'follow_up' ? point?.label : undefined
      }
    })
  }
}

export function hasAIConfigured(config: AIConfig): boolean {
  return (
    config.provider === 'openai-compatible' &&
    Boolean(config.baseUrl.trim()) &&
    Boolean(config.model.trim())
  )
}
