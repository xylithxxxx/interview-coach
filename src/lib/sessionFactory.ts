import type {
  InterviewQuestion,
  PracticeSession,
  QuestionType,
  SessionConfig,
  SessionItem
} from '../types'
import { DOMAIN_MAP } from '../data/domains'
import { QUESTION_BANK } from '../data/questionBank'
import { makeId, truncate } from './format'

export interface SessionDraftConfig {
  questionTypes: SessionConfig['questionTypes']
  questionCount: number
  followUpLimit: 0 | 1 | 2
  questionSource: 'system' | 'custom'
  customQuestionsText?: string
}

export function createSessionFromConfig(config: SessionDraftConfig): PracticeSession {
  const now = Date.now()
  const customQuestions =
    config.questionSource === 'custom'
      ? parseCustomQuestions(config.customQuestionsText ?? '')
      : []
  const selectedQuestions =
    config.questionSource === 'custom'
      ? customQuestions.slice(0, config.questionCount).map((prompt, index) =>
          buildCustomQuestion(prompt, index, config.questionTypes[0])
        )
      : selectSystemQuestions(config.questionTypes, config.questionCount)

  const finalQuestions = selectedQuestions.length
    ? selectedQuestions
    : selectSystemQuestions([], 3)

  const domains = new Set(finalQuestions.map((question) => question.domain))
  const domainLabel =
    domains.size === 1 ? DOMAIN_MAP[finalQuestions[0].domain].shortName : '综合'
  const title =
    config.questionSource === 'custom'
      ? `自定义题 · ${finalQuestions.length} 题`
      : `Web 前端 · ${domainLabel}练习`

  const sessionConfig: SessionConfig = {
    role: 'web-frontend',
    roleName: 'Web 前端工程师',
    questionTypes: config.questionTypes,
    questionCount: finalQuestions.length,
    followUpLimit: config.followUpLimit,
    questionSource: config.questionSource,
    customQuestions: customQuestions.length ? customQuestions : undefined
  }

  return {
    id: makeId('session'),
    title,
    config: sessionConfig,
    status: 'in_progress',
    startedAt: now,
    updatedAt: now,
    items: finalQuestions.map((question, index) => ({
      id: makeId('item'),
      order: index,
      question,
      followUps: [],
      pendingFollowUp: null
    }))
  }
}

export function createQuestionSession(
  question: InterviewQuestion,
  followUpLimit: 0 | 1 | 2
): PracticeSession {
  const now = Date.now()
  return {
    id: makeId('session'),
    title: `推荐题 · ${DOMAIN_MAP[question.domain].shortName}`,
    config: {
      role: 'web-frontend',
      roleName: 'Web 前端工程师',
      questionTypes: [question.domain],
      questionCount: 1,
      followUpLimit,
      questionSource: 'system'
    },
    status: 'in_progress',
    startedAt: now,
    updatedAt: now,
    items: [
      {
        id: makeId('item'),
        order: 0,
        question,
        followUps: [],
        pendingFollowUp: null
      }
    ]
  }
}

export function createRetrySession(source: PracticeSession, sourceItem: SessionItem): PracticeSession {
  const now = Date.now()
  return {
    id: makeId('session'),
    title: `重练 · ${truncate(sourceItem.question.prompt, 20)}`,
    config: {
      role: 'web-frontend',
      roleName: 'Web 前端工程师',
      questionTypes: [sourceItem.question.domain],
      questionCount: 1,
      followUpLimit: source.config.followUpLimit,
      questionSource: 'retry'
    },
    status: 'in_progress',
    startedAt: now,
    updatedAt: now,
    items: [
      {
        id: makeId('item'),
        order: 0,
        question: sourceItem.question,
        followUps: [],
        pendingFollowUp: null
      }
    ],
    retryContext: {
      sourceSessionId: source.id,
      sourceItemId: sourceItem.id,
      questionId: sourceItem.question.id
    }
  }
}

export function selectSystemQuestions(
  domains: SessionConfig['questionTypes'],
  count: number
): InterviewQuestion[] {
  const pool = domains.length
    ? QUESTION_BANK.filter((question) => domains.includes(question.domain))
    : [...QUESTION_BANK]
  const shuffled = shuffle(pool)
  return shuffled.slice(0, Math.max(1, count))
}

function shuffle<T>(array: T[]): T[] {
  const result = [...array]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const random = secureRandom()
    const j = Math.floor(random * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function secureRandom(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buffer = new Uint32Array(1)
    crypto.getRandomValues(buffer)
    return buffer[0] / 2 ** 32
  }
  return Math.random()
}

export function parseCustomQuestions(text: string): string[] {
  const raw = text.trim()
  if (!raw) return []
  const lines = raw
    .split(/\n+/)
    .flatMap((line) => {
      const cleaned = line.replace(/^\s*(?:\d+[.、)]|[-*])\s*/, '').trim()
      if (!cleaned) return []
      // 一行粘贴多道“以问号结尾”的题时，继续拆开
      if ((cleaned.match(/[？?]/g)?.length ?? 0) > 1) {
        return cleaned
          .split(/(?<=[？?])\s*/)
          .map((part) => part.trim())
          .filter(Boolean)
      }
      return [cleaned]
    })
    .filter((line) => line.length >= 4)

  return Array.from(new Set(lines))
}

function buildCustomQuestion(
  prompt: string,
  index: number,
  preferredDomain?: SessionConfig['questionTypes'][number]
): InterviewQuestion {
  const domain = preferredDomain ?? 'project'
  let type: QuestionType = 'technical'
  if (domain === 'soft') type = 'behavioral'
  else if (domain === 'coding') type = 'coding'
  else if (domain === 'project') type = 'project'

  return {
    id: `custom-${makeId(String(index + 1))}`,
    domain,
    type,
    difficulty: '进阶',
    prompt,
    keyPoints: [],
    skeleton: [
      '先用一句话回答问题或亮明结论',
      '分成 2–3 个要点，讲清原因和取舍',
      '补一个具体例子、数字或个人贡献',
      '最后用一句话收束'
    ]
  }
}
