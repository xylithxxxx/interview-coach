import { cx, scoreTone } from '../lib/format'

interface ScoreRingProps {
  score: number
  size?: number
  stroke?: number
  label?: string
  compact?: boolean
}

export function ScoreRing({ score, size = 156, stroke = 12, label = '总分', compact }: ScoreRingProps) {
  const safeScore = Math.max(0, Math.min(100, score))
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (safeScore / 100) * circumference

  return (
    <div
      className={cx('score-ring', `score-ring--${scoreTone(safeScore)}`, compact && 'score-ring--compact')}
      style={{ width: size, height: size }}
      aria-label={`${label} ${safeScore.toFixed(1)} 分`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          className="score-ring__track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
        />
        <circle
          className="score-ring__value"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="score-ring__center">
        <strong>{safeScore.toFixed(1)}</strong>
        <span>{compact ? '分' : `${label} / 100`}</span>
      </div>
    </div>
  )
}
