import type { TrackEvaluation, TrackKey } from '../types'
import { TRACK_META } from '../data/domains'
import { cx } from '../lib/format'

interface TrackBarsProps {
  tracks: Record<TrackKey, TrackEvaluation>
  compact?: boolean
  deltas?: Record<TrackKey, number>
}

export function TrackBars({ tracks, compact, deltas }: TrackBarsProps) {
  return (
    <div className={cx('track-bars', compact && 'track-bars--compact')}>
      {TRACK_META.map((meta) => {
        const track = tracks[meta.key]
        const width = Math.max(4, Math.min(100, (track.score / 5) * 100))
        const delta = deltas?.[meta.key]
        return (
          <div className={cx('track-row', `track-row--${meta.key}`)} key={meta.key}>
            <div className="track-row__top">
              <div className="track-row__name">
                <span>{meta.name}</span>
                {!compact && <small>权重 {meta.weight}%</small>}
              </div>
              <div className="track-row__score">
                <strong>{track.score.toFixed(1)}</strong>
                <span>/ 5</span>
                {delta !== undefined && Math.abs(delta) >= 0.1 && (
                  <em className={delta > 0 ? 'delta-up' : 'delta-down'}>
                    {delta > 0 ? '+' : ''}
                    {delta.toFixed(1)}
                  </em>
                )}
              </div>
            </div>
            <div className="track-row__bar" aria-hidden="true">
              <span style={{ width: `${width}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
