import type {
  AnswerAttempt,
  EvidenceRef,
  Evaluation,
  ExpressionDiagnosis,
  FollowUpAttempt,
  FollowUpReview,
  InterviewQuestion,
  KeyLoss,
  KeyPoint,
  KnowledgeCheck,
  KnowledgeStatus,
  Opening30s,
  TermHit,
  TrackEvaluation,
  TrackKey
} from '../types'
import { clamp, round1, truncate } from './format'
import {
  buildSentenceRefs,
  calculateSpeechSummary,
  countSpokenUnits,
  findEvidenceByFiller,
  findEvidenceByKeywords,
  findEvidenceByPattern,
  getKeywordDiagnostics,
  keywordMatches,
  keyPointStatus,
  splitSentences,
  termDisplayLabel
} from './speechMetrics'

const TRACK_WEIGHT: Record<TrackKey, number> = {
  content: 40,
  structure: 25,
  clarity: 20,
  impact: 15
}

type Attempt = {
  id: string
  transcript: string
  durationMs: number
  durationEstimated: boolean
}

const UNKNOWN_PATTERN = /(不知道|没想好|不清楚|不会|跳过|先跳过)/

export function evaluateAnswerLocally(
  question: InterviewQuestion,
  main: AnswerAttempt,
  followUps: FollowUpAttempt[] = []
): Evaluation {
  const mainTranscript = main.transcript.trim()
  const answeredFollowUps = followUps.filter((item) => !item.skipped && item.transcript.trim())
  const attempts: Attempt[] = [main, ...answeredFollowUps]
  const allText = attempts.map((attempt) => attempt.transcript).join('\n')
  const speechSummary = calculateSpeechSummary(
    mainTranscript,
    main.durationMs,
    main.durationEstimated
  )
  const sentences = splitSentences(mainTranscript)

  const knowledgeCheck = buildKnowledgeCheck(question, attempts, mainTranscript, answeredFollowUps)
  const termHits = buildTermHits(question, attempts, mainTranscript, answeredFollowUps)
  const termHitRate =
    termHits.length > 0 ? termHits.filter((item) => item.hit).length / termHits.length : 0

  const flags = analyzeLanguage(question, mainTranscript, allText, speechSummary)
  const contentScore = scoreContent(question, mainTranscript, knowledgeCheck, allText)
  const structureScore = scoreStructure(question, mainTranscript, sentences, flags)
  const clarityScore = scoreClarity(mainTranscript, sentences, speechSummary, flags)
  const impactScore = scoreImpact(question, allText, mainTranscript, speechSummary)

  const trackScores: Record<TrackKey, number> = {
    content: contentScore,
    structure: structureScore,
    clarity: clarityScore,
    impact: impactScore
  }

  const firstSentenceRef = buildSentenceRefs(
    mainTranscript,
    speechSummary.durationMs,
    speechSummary.durationEstimated,
    main.id,
    1
  )[0]
  const evidenceByTrack = {
    content: pickContentEvidence(knowledgeCheck, mainTranscript),
    structure: firstSentenceRef ? [firstSentenceRef] : [],
    clarity:
      speechSummary.fillerCount > 0
        ? [findEvidenceByFiller([main]) ?? firstSentenceRef].filter(Boolean) as EvidenceRef[]
        : firstSentenceRef
          ? [firstSentenceRef]
          : [],
    impact: [
      findEvidenceByPattern(
        [main, ...answeredFollowUps],
        '\\d+|比如|例如|案例|项目|我负责|我主导|我实现|我设计|我推动'
      ) ?? firstSentenceRef
    ].filter(Boolean) as EvidenceRef[]
  }

  const tracks: Record<TrackKey, TrackEvaluation> = {
    content: {
      key: 'content',
      score: contentScore,
      evidence: evidenceByTrack.content,
      comment: trackComment('content', contentScore, knowledgeCheck, Boolean(mainTranscript))
    },
    structure: {
      key: 'structure',
      score: structureScore,
      evidence: evidenceByTrack.structure,
      comment: trackComment('structure', structureScore, knowledgeCheck, flags.conclusionFirst)
    },
    clarity: {
      key: 'clarity',
      score: clarityScore,
      evidence: evidenceByTrack.clarity,
      comment: trackComment('clarity', clarityScore, knowledgeCheck, speechSummary.fillerCount === 0)
    },
    impact: {
      key: 'impact',
      score: impactScore,
      evidence: evidenceByTrack.impact,
      comment: trackComment('impact', impactScore, knowledgeCheck, flags.hasEvidence)
    }
  }

  const overallScore = round1(
    (Object.keys(TRACK_WEIGHT) as TrackKey[]).reduce(
      (sum, key) => sum + (tracks[key].score / 5) * TRACK_WEIGHT[key],
      0
    )
  )

  const summary = buildSummary(tracks, knowledgeCheck, flags, speechSummary.fillerCount)
  const opening30s = buildOpening30s(main, speechSummary, flags.conclusionFirst, sentences)
  const keyLosses = buildKeyLosses(
    knowledgeCheck,
    main,
    speechSummary,
    firstSentenceRef,
    flags,
    sentences
  )
  const expressionDiagnosis = buildExpressionDiagnosis(
    flags,
    speechSummary,
    sentences,
    knowledgeCheck
  )
  const strengths = buildStrengths(knowledgeCheck, flags, speechSummary, tracks)
  const nextActions = buildNextActions(tracks, knowledgeCheck, flags, speechSummary.fillerCount)
  const followUpReview = buildFollowUpReview(question, followUps, knowledgeCheck)

  return {
    engine: 'local',
    standardVersion: 'v1.0',
    overallScore,
    tracks,
    summary,
    opening30s,
    keyLosses,
    expressionDiagnosis,
    speechSummary,
    knowledgeCheck,
    termHits,
    termHitRate: round1(termHitRate * 10) / 10,
    strengths,
    skeleton: question.skeleton,
    nextActions,
    followUpReview,
    generatedAt: new Date().toISOString()
  }
}

function buildKnowledgeCheck(
  question: InterviewQuestion,
  attempts: Attempt[],
  mainTranscript: string,
  answeredFollowUps: FollowUpAttempt[]
): KnowledgeCheck[] {
  const followText = answeredFollowUps.map((item) => item.transcript).join('\n')
  const allText = `${mainTranscript}\n${followText}`

  return question.keyPoints.map((point) => {
    const mainStatus = keyPointStatus(mainTranscript, point)
    const allStatus = keyPointStatus(allText, point)
    let status: KnowledgeStatus
    if (mainStatus === 'correct') status = 'correct'
    else if (allStatus === 'correct' && followText) status = 'follow_up'
    else if (allStatus === 'partial' || mainStatus === 'partial') status = 'partial'
    else status = 'missing'

    const diagnostics = getKeywordDiagnostics(allText, point)
    const evidence =
      status === 'missing'
        ? []
        : [
            findEvidenceByKeywords(
              attempts,
              point.keywords.filter((keyword) => keywordMatches(allText, keyword))
            )
          ].filter(Boolean) as EvidenceRef[]

    return {
      keyPointId: point.id,
      label: point.label,
      status,
      explanation: point.explanation,
      evidence,
      keywordsHit: diagnostics.hit,
      keywordsMissed: diagnostics.missed
    }
  })
}

function buildTermHits(
  question: InterviewQuestion,
  attempts: Attempt[],
  mainTranscript: string,
  answeredFollowUps: FollowUpAttempt[]
): TermHit[] {
  const followText = answeredFollowUps.map((item) => item.transcript).join('\n')
  const allText = `${mainTranscript}\n${followText}`
  const result: TermHit[] = []

  for (const point of question.keyPoints) {
    for (const keyword of point.keywords) {
      const inMain = keywordMatches(mainTranscript, keyword)
      const inFollowUp = keywordMatches(followText, keyword)
      const hit = inMain || inFollowUp
      const evidence = hit ? findEvidenceByKeywords(attempts, [keyword]) : null
      result.push({
        term: termDisplayLabel(keyword),
        hit,
        viaFollowUp: !inMain && inFollowUp,
        keyPointId: point.id,
        quote: evidence?.quote,
        timestampMs: evidence?.timestampMs,
        attemptId: evidence?.attemptId
      })
    }
  }
  return result
}

interface LanguageFlags {
  conclusionFirst: boolean
  enumeratorCount: number
  connectorCount: number
  hasNumber: boolean
  hasExample: boolean
  hasOwnership: boolean
  hasOutcome: boolean
  hasTradeoff: boolean
  hasEvidence: boolean
  repetitionRatio: number
}

function analyzeLanguage(
  question: InterviewQuestion,
  mainTranscript: string,
  allText: string,
  speechSummary: { spokenUnits: number; durationMs: number; wordsPerMinute: number | null }
): LanguageFlags {
  const sentences = splitSentences(mainTranscript)
  const first = sentences[0] ?? ''
  const conclusionFirst = hasConclusionFirst(question, first)
  const enumeratorCount = countEnumerators(mainTranscript)
  const connectorCount = countConnectors(mainTranscript)
  const hasNumber = /\d+(?:\.\d+)?\s*(?:%|％|万|千|百|倍|ms|毫秒|秒|分钟|小时|天|年|人|次|个|元|w|W|kb|MB|GB)/.test(
    allText
  ) || /从\s*\d+.*?(?:到|至)\s*\d+/.test(allText)
  const hasExample = /(比如|例如|举个例子|举个例|案例|项目里|场景|有一次|当时|实际开发)/.test(
    allText
  )
  const hasOwnership = /(我负责|我主导|我实现|我设计|我推动|我做了|我搭建|我重构|我排查|我优化|我用|我在|我通过|我采用|我选择|我参与)/.test(
    allText
  )
  const hasOutcome = /(结果|提升|降低|减少|缩短|增长|上线|复盘|收获|反思|改进)/.test(allText)
  const hasTradeoff = /(取舍|边界|代价|风险|如果重来|不足|限制|对比)/.test(allText)
  const repetitionRatio = calculateRepetitionRatio(sentences)

  return {
    conclusionFirst,
    enumeratorCount,
    connectorCount,
    hasNumber,
    hasExample,
    hasOwnership,
    hasOutcome,
    hasTradeoff,
    hasEvidence: hasNumber || hasExample || hasOwnership,
    repetitionRatio
  }
}

function hasConclusionFirst(question: InterviewQuestion, firstSentence: string): boolean {
  const cleaned = firstSentence
    .trim()
    .replace(/^(呃|嗯|那个|然后|就是)+[，,\s]*/g, '')
  if (!cleaned) return false
  const early = cleaned.slice(0, 64)
  if (/^(首先|第一|我先说|我们先)/.test(early)) return false
  if (/(那个东西|不知道|说不清|没想好|反正|大概吧)/.test(early.slice(0, 34))) return false

  if (question.type === 'project' || question.type === 'behavioral') {
    return (
      /^(我|这题|这个问题|我想|我的|简单说|一句话|结论|核心|结果|当时)/.test(early) ||
      /(核心|结论|结果|我负责|我主导|我认为|我理解)/.test(early.slice(0, 40))
    )
  }

  return (
    /^(这题|这个问题|我的结论|结论|简单说|一句话|核心是|本质是|是指|指的是|答案|主要|可以分|区别在于|关键是|就是)/.test(
      early
    ) ||
    /^[\u4e00-\u9fffA-Za-z0-9 ]{2,16}(?:是|指|就是|可以分为|主要有).{6,}/.test(early) ||
    /(核心是|本质是|指的是|是指|区别在于|可以概括为|简单来说|一句话)/.test(early.slice(0, 48))
  )
}

function countEnumerators(text: string): number {
  const patterns = [
    /首先/g,
    /其次/g,
    /最后/g,
    /第一/g,
    /第二/g,
    /第三/g,
    /一是/g,
    /二是/g,
    /三是/g,
    /(?:^|[。；;\n，,\s])[123][.、]/gm
  ]
  return patterns.reduce((count, pattern) => {
    const matches = text.match(pattern)
    return count + (matches ? Math.min(matches.length, 1) : 0)
  }, 0)
}

function countConnectors(text: string): number {
  const matches = text.match(/(因为|所以|因此|但是|不过|同时|区别|对比|取舍|原因|导致|从而|换句话说)/g)
  return matches ? matches.length : 0
}

function calculateRepetitionRatio(sentences: string[]): number {
  const keys = sentences
    .map((sentence) => sentence.replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, ''))
    .filter((sentence) => sentence.length >= 6)
  if (keys.length < 2) return 0
  const unique = new Set(keys)
  return Math.max(0, (keys.length - unique.size) / keys.length)
}

function scoreContent(
  question: InterviewQuestion,
  mainTranscript: string,
  knowledgeCheck: KnowledgeCheck[],
  allText: string
): number {
  const units = countSpokenUnits(mainTranscript)
  if (!question.keyPoints.length) {
    const depthSignals = [
      /(因为|所以|原因)/,
      /(比如|例如|案例|项目)/,
      /(区别|对比|取舍|边界)/,
      /(\d+|提升|降低)/.test(allText) ? /提升|降低/ : /^$/
    ].filter((pattern) => pattern.test(allText)).length
    let score = 1.2 + Math.min(2.2, depthSignals * 0.55)
    if (units >= 60) score += 0.5
    if (units >= 150) score += 0.3
    if (units < 25) score *= 0.7
    return clamp(round1(score), 0, 5)
  }

  const earned = knowledgeCheck.reduce((sum, check) => {
    const point = question.keyPoints.find((item) => item.id === check.keyPointId)
    const weight = point?.importance ?? 2
    const factor: Record<KnowledgeStatus, number> = {
      correct: 1,
      follow_up: 0.5,
      partial: 0.45,
      missing: 0,
      wrong: -0.2
    }
    return sum + weight * factor[check.status]
  }, 0)
  const totalWeight = knowledgeCheck.reduce((sum, check) => {
    const point = question.keyPoints.find((item) => item.id === check.keyPointId)
    return sum + (point?.importance ?? 2)
  }, 0)
  const coverage = totalWeight > 0 ? earned / totalWeight : 0
  let score = coverage * 4.6
  if (units < 35) score *= 0.75
  else if (units >= 80 && units <= 800) score += 0.15
  if (/(因为|所以|原因|机制|区别|边界|取舍)/.test(allText)) score += 0.12
  return clamp(round1(score), 0, 5)
}

function scoreStructure(
  question: InterviewQuestion,
  mainTranscript: string,
  sentences: string[],
  flags: LanguageFlags
): number {
  const units = countSpokenUnits(mainTranscript)
  let score = 1.8
  if (flags.conclusionFirst) score += 1.2
  if (flags.enumeratorCount >= 2) score += 0.8
  else if (flags.enumeratorCount === 1) score += 0.3
  if (flags.connectorCount >= 2) score += 0.6
  else if (flags.connectorCount === 1) score += 0.35
  if (units >= 65 && units <= 850) score += 0.7
  else if (units < 28) score -= 0.9
  else if (units > 1000) score -= 0.45
  if (flags.repetitionRatio > 0.25) score -= 0.4
  return clamp(round1(score), 0.5, 5)
}

function scoreClarity(
  mainTranscript: string,
  sentences: string[],
  speech: ReturnType<typeof calculateSpeechSummary>,
  flags: LanguageFlags
): number {
  const units = countSpokenUnits(mainTranscript)
  const fillerRate = units > 0 ? (speech.fillerCount / units) * 100 : 0
  let score = 4.3
  score -= Math.min(1.7, fillerRate * 0.2)
  const avgSentenceLength = units / Math.max(1, sentences.length)
  if (avgSentenceLength > 55) score -= 0.6
  if (avgSentenceLength > 85) score -= 0.35
  if (units < 35) score -= 1.0
  if (speech.wordsPerMinute && (speech.wordsPerMinute > 430 || speech.wordsPerMinute < 105)) {
    score -= 0.55
  }
  if (speech.fillerCount === 0 && units >= 55) score += 0.2
  if (flags.repetitionRatio > 0.25) score -= 0.3
  return clamp(round1(score), 0.5, 5)
}

function scoreImpact(
  question: InterviewQuestion,
  allText: string,
  mainTranscript: string,
  speech: ReturnType<typeof calculateSpeechSummary>
): number {
  const flags = analyzeLanguage(question, mainTranscript, allText, speech)
  let score = 1.4
  if (flags.hasNumber) score += 1.0
  if (flags.hasExample) score += 0.8
  if (flags.hasOwnership) score += question.type === 'project' || question.type === 'behavioral' ? 0.95 : 0.5
  if (flags.hasOutcome) score += 0.5
  if (flags.hasTradeoff) score += 0.4
  score += Math.min(0.3, speech.spokenUnits / 900)
  return clamp(round1(score), 0.5, 5)
}

function pickContentEvidence(
  knowledgeCheck: KnowledgeCheck[],
  mainTranscript: string
): EvidenceRef[] {
  const evidence = knowledgeCheck
    .map((check) => check.evidence[0])
    .find((item) => Boolean(item))
  if (evidence) return [evidence]
  const missing = knowledgeCheck.filter((check) => check.status === 'missing').map((check) => check.label)
  if (!mainTranscript.trim()) return [{ quote: '（本题尚未作答）', timestampMs: null }]
  return [
    {
      quote: missing.length
        ? `（回答未提及：${truncate(missing.join('、'), 28)}）`
        : '（没有识别到可引用的原话）',
      timestampMs: null
    }
  ]
}

function trackComment(
  key: TrackKey,
  score: number,
  knowledgeCheck: KnowledgeCheck[],
  context: boolean | number
): string {
  const strong = score >= 4
  const fair = score >= 2.8
  if (key === 'content') {
    const covered = knowledgeCheck.filter(
      (check) => check.status === 'correct' || check.status === 'follow_up'
    ).length
    if (strong) return `必答要点覆盖 ${covered}/${knowledgeCheck.length}，关键机制有讲清。`
    if (fair) return '讲到了部分要点，但还有机制或边界没展开。'
    return '必答要点覆盖不足，先补全核心概念再展开。'
  }
  if (key === 'structure') {
    if (strong) return '结论先行，层次与连接词都清楚。'
    if (fair) return context ? '有基本顺序，但论点之间还可更明确。' : '第一句没有直接给判断，听完才抓到重点。'
    return '回答偏散，建议先给结论，再用 1 / 2 / 3 展开。'
  }
  if (key === 'clarity') {
    if (strong) return context === true ? '口头禅少，句子短，容易听懂。' : '整体清楚，节奏放慢一点会更稳。'
    if (fair) return '能听懂，但口头禅或长句影响了流畅度。'
    return '句子偏长、卡顿较多，面试官需要费力抓重点。'
  }
  if (strong) return '有具体证据或个人动作，说服力较强。'
  if (fair) return '有一定支撑，但还可以再具体一点。'
  return '观点偏空，缺一个例子、数字或亲历细节。'
}

function buildSummary(
  tracks: Record<TrackKey, TrackEvaluation>,
  knowledgeCheck: KnowledgeCheck[],
  flags: LanguageFlags,
  fillerCount: number
): string {
  const scores = (Object.keys(tracks) as TrackKey[]).map((key) => ({
    key,
    normalized: tracks[key].score / 5
  }))
  const lowest = scores.sort((a, b) => a.normalized - b.normalized)[0]
  const missingCount = knowledgeCheck.filter((check) => check.status === 'missing').length
  const allStrong = scores.every((item) => item.normalized >= 0.8)

  let summary: string
  if (allStrong) {
    summary = '结论清楚、证据扎实，再补边界会更稳'
  } else if (lowest.key === 'content') {
    summary = missingCount > 0 ? '关键点覆盖不足，先补全核心机制' : '内容有基础，再把机制和边界讲透'
  } else if (lowest.key === 'structure') {
    summary = !flags.conclusionFirst
      ? '结论不够先行，第一句先给判断'
      : '层次标记偏少，用第一、第二、第三展开'
  } else if (lowest.key === 'clarity') {
    summary = fillerCount >= 3 ? '口头禅偏多，把句子说短说完整' : '句子偏长，先结论再短句展开'
  } else {
    summary = '观点偏空，补一个数据或亲历案例'
  }
  return truncate(summary, 30)
}

function buildOpening30s(
  main: AnswerAttempt,
  speech: ReturnType<typeof calculateSpeechSummary>,
  conclusionFirst: boolean,
  sentences: string[]
): Opening30s {
  const refs = buildSentenceRefs(
    main.transcript,
    speech.durationMs,
    speech.durationEstimated,
    main.id,
    3
  )
  const verdict = conclusionFirst && (sentences[0]?.length ?? 0) <= 48 ? 'good' : 'warning'
  return {
    sentences: refs,
    conclusionFirst,
    verdict,
    comment:
      verdict === 'good'
        ? '第一句直接给结论，面试官能马上抓住重点。'
        : '第一句没有直接回答，先给判断，再展开原因。'
  }
}

function buildKeyLosses(
  knowledgeCheck: KnowledgeCheck[],
  main: AnswerAttempt,
  speech: ReturnType<typeof calculateSpeechSummary>,
  firstSentenceRef: EvidenceRef | undefined,
  flags: LanguageFlags,
  sentences: string[]
): KeyLoss[] {
  const contentLosses: KeyLoss[] = []
  for (const check of knowledgeCheck) {
    const evidence = check.evidence[0]
    if (check.status === 'wrong') {
      contentLosses.push({
        id: `content-wrong-${check.keyPointId}`,
        category: 'content',
        title: `「${check.label}」讲错了`,
        quote: evidence?.quote ?? '（回答原话）',
        timestampMs: evidence?.timestampMs ?? null,
        attemptId: evidence?.attemptId,
        problem: '这部分概念判断有误，会直接影响面试官对基础的信任。',
        better: check.explanation
      })
    } else if (check.status === 'missing') {
      contentLosses.push({
        id: `content-missing-${check.keyPointId}`,
        category: 'content',
        title: `漏掉「${check.label}」`,
        quote: '（全段未提及）',
        timestampMs: null,
        problem: '这是本题的必答要点，没说会让答案显得不完整。',
        better: check.explanation
      })
    } else if (check.status === 'partial') {
      contentLosses.push({
        id: `content-partial-${check.keyPointId}`,
        category: 'content',
        title: `「${check.label}」没讲透`,
        quote: evidence?.quote ?? '（回答原话）',
        timestampMs: evidence?.timestampMs ?? null,
        attemptId: evidence?.attemptId,
        problem: '提到了相关词，但关键机制或边界没有说完整。',
        better: check.explanation
      })
    } else if (check.status === 'follow_up') {
      contentLosses.push({
        id: `content-follow-${check.keyPointId}`,
        category: 'content',
        title: `「${check.label}」靠追问才补上`,
        quote: evidence?.quote ?? '（追问回答）',
        timestampMs: evidence?.timestampMs ?? null,
        attemptId: evidence?.attemptId,
        problem: '追问后才补上只能按半对计；主答主动说出来才拿满分。',
        better: check.explanation
      })
    }
  }

  const priority = contentLosses.sort((a, b) => {
    const score = (loss: KeyLoss) =>
      loss.title.includes('漏掉') ? 0 : loss.title.includes('讲错') ? 1 : loss.title.includes('没讲透') ? 2 : 3
    return score(a) - score(b)
  })

  const others: KeyLoss[] = []
  if (!flags.conclusionFirst && firstSentenceRef) {
    others.push({
      id: 'structure-opening',
      category: 'structure',
      title: '第一句没有先给结论',
      quote: firstSentenceRef.quote,
      timestampMs: firstSentenceRef.timestampMs,
      attemptId: main.id,
      problem: '开头先铺垫，面试官要听到后面才知道你的核心判断。',
      better: '第一句先给判断，例如：“这题的核心是……，主要看两点。”'
    })
  }
  if (flags.enumeratorCount < 2 && speech.spokenUnits > 50) {
    const ref = buildSentenceRefs(
      main.transcript,
      speech.durationMs,
      speech.durationEstimated,
      main.id,
      3
    )[1] ?? firstSentenceRef
    if (ref) {
      others.push({
        id: 'structure-enumeration',
        category: 'structure',
        title: '层次标记不够清楚',
        quote: ref.quote,
        timestampMs: ref.timestampMs,
        attemptId: ref.attemptId,
        problem: '观点之间缺少“第一、第二”的路标，听起来容易散。',
        better: '开口前先在脑中分成两点，用“第一…第二…”明确标出来。'
      })
    }
  }
  if (speech.fillerCount >= 2) {
    const ref = findEvidenceByFiller([main]) ?? firstSentenceRef
    if (ref) {
      others.push({
        id: 'clarity-filler',
        category: 'clarity',
        title: '口头禅打断表达',
        quote: ref.quote,
        timestampMs: ref.timestampMs,
        attemptId: ref.attemptId,
        problem: `出现了 ${speech.fillerCount} 次口头禅，句子的连续性被打断。`,
        better: '把“呃、然后、就是”换成停半秒，再直接说下一句。'
      })
    }
  }
  if (!flags.hasEvidence) {
    const ref = firstSentenceRef
    if (ref) {
      others.push({
        id: 'impact-evidence',
        category: 'impact',
        title: '观点后面缺少具体证据',
        quote: ref.quote,
        timestampMs: ref.timestampMs,
        attemptId: ref.attemptId,
        problem: '只有判断没有例子或数字，面试官很难判断你是否真的做过。',
        better: '补一句：“比如在 XX 项目里，我把……从 A 做到 B。”'
      })
    }
  }

  const selected: KeyLoss[] = [...priority.slice(0, 2)]
  for (const loss of others) {
    if (selected.length >= 3) break
    selected.push(loss)
  }
  for (const loss of priority.slice(2)) {
    if (selected.length >= 3) break
    selected.push(loss)
  }
  // 如果全都很完整，至少给一条可执行的小建议
  if (!selected.length && sentences[0]) {
    selected.push({
      id: 'impact-edge',
      category: 'impact',
      title: '还没补边界或反例',
      quote: firstSentenceRef?.quote ?? sentences[0],
      timestampMs: firstSentenceRef?.timestampMs ?? 0,
      attemptId: main.id,
      problem: '主答已经完整，但面试官继续深挖时，边界能体现掌握程度。',
      better: '结尾补一句适用边界或反例，例如：“不过在……场景下要改用……”。'
    })
  }
  return selected.slice(0, 3)
}

function buildExpressionDiagnosis(
  flags: LanguageFlags,
  speech: ReturnType<typeof calculateSpeechSummary>,
  sentences: string[],
  knowledgeCheck: KnowledgeCheck[]
): ExpressionDiagnosis[] {
  const items: ExpressionDiagnosis[] = []
  items.push(
    flags.conclusionFirst
      ? {
          area: '结构',
          phenomenon: '第一句直接给了结论，开场不绕。',
          listenerEffect: '面试官能马上知道你的核心判断。',
          rewrite: '保持“结论—两点论据—例子”的顺序。'
        }
      : {
          area: '结构',
          phenomenon: '开头先铺垫，第 1 句没有直接回答问题。',
          listenerEffect: '前 10 秒抓不到重点，容易觉得你没想清楚。',
          rewrite: '把结论提前：“这题的核心是……，主要看两点。”'
        }
  )

  if (flags.enumeratorCount < 2 && speech.spokenUnits > 40) {
    items.push({
      area: '结构',
      phenomenon: `观点之间缺少清晰路标，只听到 ${flags.enumeratorCount} 个层次词。`,
      listenerEffect: '面试官不容易记住你有几个点。',
      rewrite: '用“第一…第二…”把两个论点钉住，再分别解释。'
    })
  } else if (flags.connectorCount < 1 && sentences.length > 2) {
    items.push({
      area: '逻辑',
      phenomenon: '句子之间缺少因果或转折连接。',
      listenerEffect: '结论和论据听起来像并列信息，关系不够紧。',
      rewrite: '在论据前加“因为/所以/但要注意”，把关系说出来。'
    })
  }

  if (speech.fillerCount > 0) {
    const topFillers = speech.fillers
      .slice(0, 2)
      .map((item) => `${item.word}×${item.count}`)
      .join('、')
    items.push({
      area: '口头禅',
      phenomenon: `出现 ${speech.fillerCount} 次口头禅${topFillers ? `（${topFillers}）` : ''}。`,
      listenerEffect: '听起来犹豫，句子也被切碎了。',
      rewrite: '把口头禅换成停半秒，直接说下一句；先说短句再补细节。'
    })
  } else {
    items.push({
      area: '清晰度',
      phenomenon: '几乎没有口头禅，表达比较干净。',
      listenerEffect: '信息更容易被听清。',
      rewrite: '继续保持；句间用停顿代替填充词。'
    })
  }

  if (!flags.hasEvidence) {
    items.push({
      area: '说服力',
      phenomenon: '观点后面没有例子、数字或个人动作。',
      listenerEffect: '结论显得空，像背概念而不是做过。',
      rewrite: '每个核心观点后面补一句“比如我负责……，结果从 A 到 B”。'
    })
  } else if (!flags.hasNumber) {
    items.push({
      area: '说服力',
      phenomenon: '有例子，但还没有数字或前后对比。',
      listenerEffect: '面试官不知道这件事到底做得多好。',
      rewrite: '给结果加一个量化指标：耗时降低多少、覆盖多少用户或提升多少。'
    })
  }

  const missing = knowledgeCheck.filter((check) => check.status === 'missing').length
  if (missing >= 2) {
    items.push({
      area: '内容完整度',
      phenomenon: `还有 ${missing} 个必答要点没有出现。`,
      listenerEffect: '面试官会认为理解还停留在名词层面。',
      rewrite: '回答前先列 2–3 个关键词，确保每个都落到一句话。'
    })
  }

  return items.slice(0, 4)
}

function buildStrengths(
  knowledgeCheck: KnowledgeCheck[],
  flags: LanguageFlags,
  speech: ReturnType<typeof calculateSpeechSummary>,
  tracks: Record<TrackKey, TrackEvaluation>
): string[] {
  const strengths: string[] = []
  const covered = knowledgeCheck.filter(
    (check) => check.status === 'correct' || check.status === 'follow_up'
  ).length
  if (knowledgeCheck.length > 0 && covered / knowledgeCheck.length >= 0.6) {
    strengths.push(`必答要点覆盖 ${covered}/${knowledgeCheck.length}，主线比较完整。`)
  }
  if (flags.conclusionFirst) {
    strengths.push('第一句话直接给结论，开场利落。')
  }
  if (flags.hasEvidence) {
    strengths.push('用了具体例子或数据支撑观点，更有说服力。')
  }
  if (speech.fillerCount === 0 && tracks.clarity.score >= 3.8) {
    strengths.push('几乎没有口头禅，表达干净。')
  }
  if (knowledgeCheck.some((check) => check.status === 'follow_up')) {
    strengths.push('追问后能补上关键点，说明基础还在。')
  }
  if (!strengths.length) {
    strengths.push('完整回应了问题，没有明显跑题。')
  }
  return strengths.slice(0, 2)
}

function buildNextActions(
  tracks: Record<TrackKey, TrackEvaluation>,
  knowledgeCheck: KnowledgeCheck[],
  flags: LanguageFlags,
  fillerCount: number
): string[] {
  const actions: string[] = []
  const missing = knowledgeCheck.filter((check) => check.status === 'missing').length
  const followUp = knowledgeCheck.filter((check) => check.status === 'follow_up').length

  if (missing > 0 || tracks.content.score < 3.2) {
    actions.push('下一题先用 30 秒列 3 个必答点，再开口。')
  }
  if (!flags.conclusionFirst || tracks.structure.score < 3.2) {
    actions.push('第一句固定用“核心是……”，再用第一、第二展开。')
  }
  if (fillerCount >= 2 || tracks.clarity.score < 3.2) {
    actions.push('把口头禅换成停半秒，每句控制在 25 字左右。')
  }
  if (!flags.hasEvidence || tracks.impact.score < 3) {
    actions.push('至少补一个数字或亲历案例，说清你做了什么。')
  }
  if (followUp > 0) {
    actions.push('追问补上的要点，下次主动放进主答里。')
  }
  if (!actions.length) {
    actions.push('保持结论先行，再给每个观点补一条边界或反例。')
  }
  return Array.from(new Set(actions)).slice(0, 3)
}

function buildFollowUpReview(
  question: InterviewQuestion,
  followUps: FollowUpAttempt[],
  knowledgeCheck: KnowledgeCheck[]
): FollowUpReview {
  if (!followUps.length) return { asked: false, items: [] }
  return {
    asked: true,
    items: followUps.map((item) => {
      const point = question.keyPoints.find((kp) => kp.id === item.keyPointId)
      const check = knowledgeCheck.find((kc) => kc.keyPointId === item.keyPointId)
      let assessment = '追问后仍未覆盖这个要点。'
      if (item.skipped) assessment = '你选择了跳过，按未覆盖计。'
      else if (check?.status === 'follow_up' || check?.status === 'correct') {
        assessment = `补上了「${point?.label ?? '该要点'}」，按半对记。`
      } else if (check?.status === 'partial') {
        assessment = '提到了相关词，但还没有讲完整。'
      }
      return {
        prompt: item.prompt,
        why: `主答没有覆盖「${point?.label ?? '该要点'}」。`,
        assessment,
        rescuedKeyPoint: check?.status === 'follow_up' ? point?.label : undefined
      }
    })
  }
}

export function getUnknownAnswerFlag(transcript: string): boolean {
  return UNKNOWN_PATTERN.test(transcript)
}

export function getKeyPoint(question: InterviewQuestion, id: string): KeyPoint | undefined {
  return question.keyPoints.find((point) => point.id === id)
}
