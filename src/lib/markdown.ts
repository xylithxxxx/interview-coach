import type { PracticeSession, TrackKey } from '../types'
import { DOMAIN_MAP, STATUS_META, TRACK_META } from '../data/domains'
import { formatDateTime } from './format'

const TRACK_ORDER: TrackKey[] = ['content', 'structure', 'clarity', 'impact']

export function buildMarkdownReport(session: PracticeSession): string {
  const overall = session.overallReview
  const lines: string[] = []
  lines.push(`# 面试教练 · 模拟面试报告`)
  lines.push('')
  lines.push(`- **练习时间**：${formatDateTime(session.startedAt)}`)
  lines.push(`- **岗位**：${session.config.roleName}`)
  lines.push(`- **题量**：${session.items.length} 题`)
  lines.push(`- **评分标准**：四轨 v1.0（固定）`)
  if (overall) {
    lines.push(`- **整场总分**：${overall.totalScore.toFixed(1)} / 100`)
    lines.push('')
    lines.push('## 整场总评')
    lines.push('')
    lines.push(overall.summary)
    lines.push('')
    lines.push('| 分轨 | 平均分（0–5） |')
    lines.push('|---|---:|')
    for (const track of TRACK_META) {
      lines.push(`| ${track.name} | ${overall.trackAverages[track.key].toFixed(1)} |`)
    }
    lines.push('')
    if (overall.commonIssues.length) {
      lines.push('### 共性问题')
      overall.commonIssues.forEach((issue, index) => {
        lines.push(`${index + 1}. **${issue.title}**：${issue.detail}（题目：第 ${issue.questionOrders.join('、')} 题）`)
      })
      lines.push('')
    }
    lines.push(`### 最该改的一个习惯`)
    lines.push(overall.nextHabit)
    lines.push('')
    lines.push(
      `### 知识覆盖\n讲对 ${overall.knowledge.correct} · 没讲透 ${overall.knowledge.partial} · 没讲到 ${overall.knowledge.missing} · 讲错 ${overall.knowledge.wrong} · 追问补上 ${overall.knowledge.followUp}（共 ${overall.knowledge.total} 个要点）`
    )
    lines.push('')
  }

  session.items.forEach((item, index) => {
    const evaluation = item.evaluation
    const question = item.question
    lines.push(`## 第 ${index + 1} 题 · ${DOMAIN_MAP[question.domain].name}`)
    lines.push('')
    lines.push(`> ${question.prompt}`)
    lines.push('')
    if (!evaluation) {
      lines.push('本题尚未完成。')
      lines.push('')
      return
    }
    lines.push(`**总分：${evaluation.overallScore.toFixed(1)} / 100** — ${evaluation.summary}`)
    lines.push('')
    for (const key of TRACK_ORDER) {
      const track = evaluation.tracks[key]
      const name = TRACK_META.find((meta) => meta.key === key)?.name ?? key
      lines.push(`- **${name}**：${track.score.toFixed(1)} / 5 — ${track.comment}`)
    }
    lines.push('')

    lines.push('### 开头 30 秒')
    lines.push('')
    evaluation.opening30s.sentences.forEach((sentence, sentenceIndex) => {
      lines.push(`${sentenceIndex + 1}. “${sentence.quote}”`)
    })
    lines.push('')
    lines.push(
      `- 判定：${evaluation.opening30s.conclusionFirst ? '✅ 第 1 句给出了结论' : '⚠️ 第 1 句没有直接给结论'}`
    )
    lines.push(`- 点评：${evaluation.opening30s.comment}`)
    lines.push('')

    lines.push('### 关键失分点')
    lines.push('')
    if (!evaluation.keyLosses.length) {
      lines.push('本次没有必须优先修正的失分点。')
    } else {
      evaluation.keyLosses.forEach((loss, lossIndex) => {
        lines.push(`${lossIndex + 1}. **${loss.title}**`)
        lines.push(`   - 原话：“${loss.quote}”`)
        lines.push(`   - 问题：${loss.problem}`)
        lines.push(`   - 改法：${loss.better}`)
      })
    }
    lines.push('')

    lines.push('### 表达诊断')
    lines.push('')
    evaluation.expressionDiagnosis.forEach((diagnosis) => {
      lines.push(`- **${diagnosis.area}**：${diagnosis.phenomenon} → ${diagnosis.listenerEffect}`)
      lines.push(`  - 改写示范：${diagnosis.rewrite}`)
    })
    lines.push('')

    const speech = evaluation.speechSummary
    lines.push('### 口语速览')
    lines.push('')
    lines.push(
      `- 口头禅：${speech.fillerCount} 次${speech.fillers.length ? `（${speech.fillers.map((item) => `${item.word}×${item.count}`).join('、')}）` : ''}`
    )
    lines.push(`- 语速：${speech.wordsPerMinute ? `${speech.wordsPerMinute} 字/分钟` : '—'}`)
    lines.push(
      `- 时长：${Math.round(speech.durationMs / 1000)} 秒${speech.durationEstimated ? '（估算）' : ''}`
    )
    lines.push(`- 术语命中：${Math.round(evaluation.termHitRate * 100)}%`)
    lines.push('')

    lines.push('### 知识点核对')
    lines.push('')
    for (const check of evaluation.knowledgeCheck) {
      const meta = STATUS_META[check.status]
      lines.push(`- ${meta.icon} **${meta.label}**：${check.label}`)
      lines.push(`  - ${check.explanation}`)
      if (check.evidence[0]?.quote) {
        lines.push(`  - 你的原话：“${check.evidence[0].quote}”`)
      }
    }
    lines.push('')

    lines.push('### 答得好的地方')
    lines.push('')
    evaluation.strengths.forEach((strength) => lines.push(`- ${strength}`))
    lines.push('')

    lines.push('### 及格线骨架')
    lines.push('')
    evaluation.skeleton.forEach((point, pointIndex) => lines.push(`${pointIndex + 1}. ${point}`))
    lines.push('')

    lines.push('### 下一步动作')
    lines.push('')
    evaluation.nextActions.forEach((action, actionIndex) => lines.push(`${actionIndex + 1}. ${action}`))
    lines.push('')

    if (evaluation.followUpReview.asked) {
      lines.push('### 追问复盘')
      lines.push('')
      evaluation.followUpReview.items.forEach((followUp, followIndex) => {
        lines.push(`${followIndex + 1}. **追问**：${followUp.prompt}`)
        lines.push(`   - 为什么问：${followUp.why}`)
        lines.push(`   - 你的表现：${followUp.assessment}`)
      })
      lines.push('')
    }

    lines.push('### 原话转写')
    lines.push('')
    lines.push('**主答**')
    lines.push('')
    lines.push(item.mainAnswer?.transcript || '（无）')
    lines.push('')
    item.followUps.forEach((followUp, followIndex) => {
      lines.push(`**追问 ${followIndex + 1}**：${followUp.prompt}`)
      lines.push('')
      lines.push(followUp.skipped ? '（已跳过）' : followUp.transcript || '（无）')
      lines.push('')
    })
  })

  lines.push('---')
  lines.push('')
  lines.push('由「面试教练」生成 · 评分标准 v1.0')
  return lines.join('\n')
}

export function markdownFilename(session: PracticeSession): string {
  const date = new Date(session.startedAt)
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(
    date.getDate()
  ).padStart(2, '0')}-${String(date.getHours()).padStart(2, '0')}${String(
    date.getMinutes()
  ).padStart(2, '0')}`
  const safeTitle = session.title.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 36)
  return `面试教练-${stamp}-${safeTitle}.md`
}
