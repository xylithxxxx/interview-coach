import type {
  AttemptComparison,
  Evaluation,
  OverallReview,
  PracticeSession,
  SessionItem,
  TrackKey
} from '../types'
import { DOMAIN_MAP, TRACK_META } from '../data/domains'
import { QUESTION_BANK } from '../data/questionBank'
import { round1, truncate } from './format'

const TRACKS: TrackKey[] = ['content', 'structure', 'clarity', 'impact']

export function buildOverallReview(session: PracticeSession): OverallReview {
  const evaluatedItems = session.items.filter((item) => item.evaluation)
  const count = Math.max(1, evaluatedItems.length)
  const totalScore = round1(
    evaluatedItems.reduce((sum, item) => sum + (item.evaluation?.overallScore ?? 0), 0) / count
  )

  const trackAverages = Object.fromEntries(
    TRACKS.map((key) => [
      key,
      round1(
        evaluatedItems.reduce((sum, item) => sum + (item.evaluation?.tracks[key].score ?? 0), 0) /
          count
      )
    ])
  ) as Record<TrackKey, number>

  const knowledge = {
    correct: 0,
    partial: 0,
    missing: 0,
    wrong: 0,
    followUp: 0,
    total: 0
  }
  for (const item of evaluatedItems) {
    for (const check of item.evaluation?.knowledgeCheck ?? []) {
      knowledge.total += 1
      if (check.status === 'correct') knowledge.correct += 1
      else if (check.status === 'partial') knowledge.partial += 1
      else if (check.status === 'missing') knowledge.missing += 1
      else if (check.status === 'wrong') knowledge.wrong += 1
      else if (check.status === 'follow_up') knowledge.followUp += 1
    }
  }

  const issueCandidates: OverallReview['commonIssues'] = []

  const weakContent = evaluatedItems.filter((item) => {
    const evaluation = item.evaluation!
    const missing = evaluation.knowledgeCheck.filter(
      (check) => check.status === 'missing' || check.status === 'wrong'
    ).length
    return evaluation.tracks.content.score < 3.2 || missing >= 2
  })
  if (weakContent.length) {
    issueCandidates.push({
      title: '关键点覆盖偏浅',
      detail: '有几道题没把必答要点说出来，或只停留在名词层面。下轮先用 30 秒列要点再开口。',
      questionOrders: weakContent.map((item) => item.order + 1)
    })
  }

  const weakStructure = evaluatedItems.filter((item) => !item.evaluation!.opening30s.conclusionFirst)
  if (weakStructure.length) {
    issueCandidates.push({
      title: '开头结论不够先行',
      detail: '部分回答先铺垫再给判断，面试官前 10 秒抓不到重点。第一句先给结论，再展开 1 / 2。',
      questionOrders: weakStructure.map((item) => item.order + 1)
    })
  }

  const weakClarity = evaluatedItems.filter((item) => {
    const evaluation = item.evaluation!
    return evaluation.tracks.clarity.score < 3.2 || evaluation.speechSummary.fillerCount >= 3
  })
  if (weakClarity.length) {
    issueCandidates.push({
      title: '口头禅或长句影响流畅度',
      detail: '有几道题出现明显口头禅或长句。用停半秒替代“呃、然后”，每句尽量控制在 25 字左右。',
      questionOrders: weakClarity.map((item) => item.order + 1)
    })
  }

  const weakImpact = evaluatedItems.filter((item) => item.evaluation!.tracks.impact.score < 3)
  if (weakImpact.length) {
    issueCandidates.push({
      title: '案例与量化证据不足',
      detail: '观点后面的证据偏少。每个核心判断配一个亲历案例、数字或前后对比。',
      questionOrders: weakImpact.map((item) => item.order + 1)
    })
  }

  const followed = evaluatedItems.filter((item) => item.evaluation!.followUpReview.asked)
  if (followed.length) {
    issueCandidates.push({
      title: '关键点需要追问才补上',
      detail: '被追问说明主答还不完整；下次把追问补上的要点主动放进主答。',
      questionOrders: followed.map((item) => item.order + 1)
    })
  }

  const commonIssues = issueCandidates.slice(0, 3)
  if (!commonIssues.length) {
    commonIssues.push({
      title: '整体表现稳定',
      detail: '本次没有反复出现的明显问题。下一步重点是把边界、反例和取舍讲得更完整。',
      questionOrders: evaluatedItems.map((item) => item.order + 1)
    })
  }

  const weakestTrack = (Object.keys(trackAverages) as TrackKey[]).sort(
    (a, b) => trackAverages[a] - trackAverages[b]
  )[0]
  const strongestTrack = (Object.keys(trackAverages) as TrackKey[]).sort(
    (a, b) => trackAverages[b] - trackAverages[a]
  )[0]
  const weakestTrackName =
    (TRACK_META.find((item) => item.key === weakestTrack)?.name ?? '内容').split(' · ')[0]
  const strongestTrackName =
    (TRACK_META.find((item) => item.key === strongestTrack)?.name ?? '表达').split(' · ')[0]

  const weakestItem = [...evaluatedItems].sort((a, b) => {
    const scoreDiff =
      (a.evaluation?.overallScore ?? 0) - (b.evaluation?.overallScore ?? 0)
    if (Math.abs(scoreDiff) > 0.1) return scoreDiff
    return (
      (a.evaluation?.tracks.content.score ?? 0) - (b.evaluation?.tracks.content.score ?? 0)
    )
  })[0]

  const nextHabit = habitByIssue(commonIssues[0].title)
  const recommendations = recommendQuestions(session, weakestItem)
  const summary = truncate(
    `本次均分 ${totalScore}，${strongestTrackName}较稳，${weakestTrackName}是下一轮重点。`,
    70
  )

  return {
    totalScore,
    trackAverages,
    summary,
    commonIssues,
    knowledge,
    nextHabit,
    weakestQuestionId: weakestItem?.question.id ?? session.items[0]?.question.id ?? '',
    weakestItemId: weakestItem?.id ?? session.items[0]?.id ?? '',
    recommendations
  }
}

function habitByIssue(issueTitle: string): string {
  if (issueTitle.includes('覆盖')) return '每道题先用 30 秒列出 2–3 个必答点，再开口回答。'
  if (issueTitle.includes('结论')) return '第一句固定给结论：“核心是……”，再接第一、第二。'
  if (issueTitle.includes('口头禅')) return '把“呃、然后、就是”换成停半秒，说短句。'
  if (issueTitle.includes('证据')) return '每个核心观点后面配一个数字、案例或个人动作。'
  if (issueTitle.includes('追问')) return '把追问里补上的要点，下次主动放进主答。'
  return '保持结论先行，每个观点再补一条边界或反例。'
}

function recommendQuestions(session: PracticeSession, weakestItem?: SessionItem) {
  const usedIds = new Set(session.items.map((item) => item.question.id))
  const weakestDomain = weakestItem?.question.domain
  const currentDomains = new Set(session.items.map((item) => item.question.domain))
  const scored = QUESTION_BANK.filter((question) => !usedIds.has(question.id))
    .map((question, index) => {
      let weight = 0
      if (question.domain === weakestDomain) weight += 5
      if (currentDomains.has(question.domain)) weight += 1
      if (weakestItem && question.type === weakestItem.question.type) weight += 2
      return { question, index, weight }
    })
    .sort((a, b) => b.weight - a.weight || a.index - b.index)

  return scored.slice(0, 3).map(({ question }) => ({
    questionId: question.id,
    domain: question.domain,
    prompt: question.prompt,
    reason:
      question.domain === weakestDomain
        ? `补强「${DOMAIN_MAP[question.domain].name}」同域薄弱点`
        : `拓展「${DOMAIN_MAP[question.domain].name}」`
  }))
}

export function compareWithPrevious(
  previous: Evaluation,
  current: Evaluation,
  previousSessionId: string
): AttemptComparison {
  const trackDeltas = Object.fromEntries(
    TRACKS.map((key) => [
      key,
      round1(current.tracks[key].score - previous.tracks[key].score)
    ])
  ) as Record<TrackKey, number>

  const currentSpeech = current.speechSummary
  const previousSpeech = previous.speechSummary
  const fillerDelta =
    currentSpeech.fillerCount !== previousSpeech.fillerCount
      ? currentSpeech.fillerCount - previousSpeech.fillerCount
      : null
  const wpmDelta =
    currentSpeech.wordsPerMinute && previousSpeech.wordsPerMinute
      ? currentSpeech.wordsPerMinute - previousSpeech.wordsPerMinute
      : null
  const durationDelta =
    currentSpeech.durationMs && previousSpeech.durationMs
      ? currentSpeech.durationMs - previousSpeech.durationMs
      : null

  const improvements: string[] = []
  if (trackDeltas.content >= 0.5) improvements.push('内容要点覆盖提升')
  if (trackDeltas.structure >= 0.5) improvements.push('结构与结论更清楚')
  if (trackDeltas.clarity >= 0.5) improvements.push('表达更流畅')
  if (trackDeltas.impact >= 0.5) improvements.push('案例与证据更扎实')
  if (fillerDelta !== null && fillerDelta < 0) improvements.push('口头禅减少')
  if (wpmDelta !== null && Math.abs(wpmDelta) <= 25 && previousSpeech.wordsPerMinute) {
    improvements.push('语速更接近舒适区')
  }

  return {
    previousSessionId,
    previousScore: previous.overallScore,
    currentScore: current.overallScore,
    delta: round1(current.overallScore - previous.overallScore),
    trackDeltas,
    speech: {
      fillerDelta,
      wpmDelta,
      durationDelta
    },
    improvements
  }
}
