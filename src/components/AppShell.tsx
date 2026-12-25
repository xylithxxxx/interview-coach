import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { History, House, Mic2, RefreshCw, Settings2, Wifi, WifiOff } from 'lucide-react'
import { useAppStore } from '../store/appStore'
import { cx, isToday } from '../lib/format'

const NAV_ITEMS = [
  { to: '/', label: '今日练习', icon: House, end: true },
  { to: '/history', label: '历史记录', icon: History, end: false },
  { to: '/settings', label: '设置', icon: Settings2, end: false }
]

export function AppShell() {
  const location = useLocation()
  const sessions = useAppStore((state) => state.sessions)
  const syncState = useAppStore((state) => state.syncState)
  const syncNow = useAppStore((state) => state.syncNow)
  const todayCount = sessions.filter(
    (session) =>
      session.status === 'completed' && isToday(session.completedAt ?? session.startedAt)
  ).length
  const goalDone = Math.min(1, todayCount)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  const syncLabel =
    syncState === 'syncing'
      ? '同步中'
      : syncState === 'synced'
        ? '已同步'
        : syncState === 'offline'
          ? '本机模式'
          : '准备同步'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand" aria-label="面试教练首页">
          <span className="brand-mark">
            <Mic2 size={19} strokeWidth={2.4} />
          </span>
          <span className="brand-text">
            <strong>面试教练</strong>
            <small>每次开口，都算数</small>
          </span>
        </NavLink>

        <nav className="sidebar-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => cx('nav-link', isActive && 'nav-link--active')}
              >
                <Icon size={19} strokeWidth={2} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="sidebar__spacer" />

        <div className="daily-card">
          <div className="daily-card__top">
            <span>今日目标</span>
            <b>{goalDone}/1 场</b>
          </div>
          <div className="daily-card__track" aria-hidden="true">
            <span style={{ width: `${goalDone * 100}%` }} />
          </div>
          <p>{todayCount > 0 ? '今天已经开过口，保持手感。' : '3 题，约 12 分钟，先开口再说。'}</p>
        </div>

        <div className="sidebar-footer">
          <button
            className={cx('sync-pill', `sync-pill--${syncState}`)}
            onClick={() => void syncNow()}
            title={syncState === 'offline' ? '点击重试同步' : '点击立即同步'}
          >
            {syncState === 'offline' ? <WifiOff size={14} /> : <Wifi size={14} />}
            <span>{syncLabel}</span>
            <RefreshCw size={13} className={syncState === 'syncing' ? 'spin' : ''} />
          </button>
          <p>本地优先 · 录音仅存于本机</p>
        </div>
      </aside>

      <header className="mobile-topbar">
        <NavLink to="/" className="brand" aria-label="面试教练首页">
          <span className="brand-mark">
            <Mic2 size={17} strokeWidth={2.4} />
          </span>
          <strong>面试教练</strong>
        </NavLink>
        <span className={cx('mobile-sync-dot', `mobile-sync-dot--${syncState}`)} aria-label={syncLabel} />
      </header>

      <main className="main-content">
        <Outlet />
      </main>

      <nav className="mobile-nav" aria-label="移动端导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => cx('mobile-nav__item', isActive && 'is-active')}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
