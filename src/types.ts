export type DomainId =
  | 'js-core'
  | 'browser'
  | 'html-css'
  | 'network'
  | 'framework'
  | 'engineering'
  | 'performance'
  | 'coding'
  | 'project'
  | 'soft'

export type QuestionType = 'technical' | 'coding' | 'project' | 'behavioral'
export type Difficulty = '入门' | '进阶' | '压力'
export type TrackKey = 'content' | 'structure' | 'clarity' | 'impact'
export type KnowledgeStatus = 'correct' | 'partial' | 'missing' | 'wrong' | 'follow_up'

export interface DomainMeta {
  id: DomainId
  name: string
  shortName: string
  description: string
}

export interface KeyPoint {
  id: string
  label: string
  /** 用 | 分隔同义关键词，命中任意一个即视为提到该词 */
  keywords: string[]
  minHits?: number
  explanation: string
  followUp: string
  importance?: 1 | 2 | 3
}

export interface InterviewQuestion {
  id: string
  domain: DomainId
  type: QuestionType
  prompt: string
  difficulty: Difficulty
  keyPoints: KeyPoint[]
  skeleton: string[]
  durationHintSec?: number
}

export interface AnswerAttempt {
  id: string
  transcript: string
  durationMs: number
  durationEstimated: boolean
  audioId?: string | null
  recordedAt: string
  inputMode: 'speech' | 'text'
}

export interface FollowUpAttempt extends AnswerAttempt {
  prompt: string
  keyPointId: string
  skipped?: boolean
}

export interface PendingFollowUp {
  prompt: string
  keyPointId: string
  reason: string
}

export interface EvidenceRef {
  quote: string
  timestampMs: number | null
  /** main 或 follow-up 的编号，用于回放对应音频 */
  attemptId?: string
}

export interface TrackEvaluation {
  key: TrackKey
  score: number
  evidence: EvidenceRef[]
  comment: string
}

export interface KeyLoss {
  id: string
  category: TrackKey
  title: string
  quote: string
  timestampMs: number | null
  attemptId?: string
  problem: string
  better: string
}

export interface ExpressionDiagnosis {
  area: string
  phenomenon: string
  listenerEffect: string
  rewrite: string
}

export interface Opening30s {
  sentences: EvidenceRef[]
  conclusionFirst: boolean
  verdict: 'good' | 'warning'
  comment: string
}

export interface SpeechSummary {
  durationMs: number
  durationEstimated: boolean
  spokenUnits: number
  wordsPerMinute: number | null
  fillerCount: number
  fillers: { word: string; count: number }[]
}

export interface KnowledgeCheck {
  keyPointId: string
  label: string
  status: KnowledgeStatus
  explanation: string
  evidence: EvidenceRef[]
  keywordsHit: string[]
  keywordsMissed: string[]
}

export interface TermHit {
  term: string
  hit: boolean
  viaFollowUp: boolean
  keyPointId: string
  quote?: string
  timestampMs?: number | null
  attemptId?: string
}

export interface FollowUpReview {
  asked: boolean
  items: {
    prompt: string
    why: string
    assessment: string
    rescuedKeyPoint?: string
  }[]
}

export interface Evaluation {
  engine: 'local' | 'ai'
  engineNote?: string
  /** 输入内容 + 引擎的稳定签名：同输入复用结果，保证重评不飘 */
  inputSignature?: string
  standardVersion: 'v1.0'
  overallScore: number
  tracks: Record<TrackKey, TrackEvaluation>
  summary: string
  opening30s: Opening30s
  keyLosses: KeyLoss[]
  expressionDiagnosis: ExpressionDiagnosis[]
  speechSummary: SpeechSummary
  knowledgeCheck: KnowledgeCheck[]
  termHits: TermHit[]
  termHitRate: number
  strengths: string[]
  skeleton: string[]
  nextActions: string[]
  followUpReview: FollowUpReview
  generatedAt: string
}

export interface SessionItem {
  id: string
  order: number
  question: InterviewQuestion
  mainAnswer?: AnswerAttempt
  followUps: FollowUpAttempt[]
  pendingFollowUp?: PendingFollowUp | null
  evaluation?: Evaluation
}

export type SessionSource = 'system' | 'custom' | 'retry'
export type SessionStatus = 'in_progress' | 'completed'

export interface RetryContext {
  sourceSessionId: string
  sourceItemId: string
  questionId: string
}

export interface SessionConfig {
  role: 'web-frontend'
  roleName: string
  questionTypes: DomainId[]
  questionCount: number
  followUpLimit: 0 | 1 | 2
  questionSource: SessionSource
  customQuestions?: string[]
}

export interface PracticeSession {
  id: string
  title: string
  config: SessionConfig
  status: SessionStatus
  startedAt: number
  updatedAt: number
  completedAt?: number
  items: SessionItem[]
  overallReview?: OverallReview
  retryContext?: RetryContext
}

export interface OverallReview {
  totalScore: number
  trackAverages: Record<TrackKey, number>
  summary: string
  commonIssues: {
    title: string
    detail: string
    questionOrders: number[]
  }[]
  knowledge: {
    correct: number
    partial: number
    missing: number
    wrong: number
    followUp: number
    total: number
  }
  nextHabit: string
  weakestQuestionId: string
  weakestItemId: string
  recommendations: {
    questionId: string
    domain: DomainId
    prompt: string
    reason: string
  }[]
}

export interface AttemptComparison {
  previousSessionId: string
  previousScore: number
  currentScore: number
  delta: number
  trackDeltas: Record<TrackKey, number>
  speech: {
    fillerDelta: number | null
    wpmDelta: number | null
    durationDelta: number | null
  }
  improvements: string[]
}

export interface AIConfig {
  provider: 'local' | 'openai-compatible'
  baseUrl: string
  model: string
  apiKey: string
}

export interface AppSettings {
  retainAudio: boolean
  defaultFollowUpLimit: 0 | 1 | 2
  ai: AIConfig
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline'
