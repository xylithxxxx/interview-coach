import { Component, type ErrorInfo, type ReactNode, useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { AppShell } from './components/AppShell'
import { Toast } from './components/Toast'
import { HistoryPage } from './pages/HistoryPage'
import { HomePage } from './pages/HomePage'
import { InterviewPage } from './pages/InterviewPage'
import { ReviewPage } from './pages/ReviewPage'
import { SettingsPage } from './pages/SettingsPage'
import { useAppStore } from './store/appStore'

export function App() {
  const hydrated = useAppStore((state) => state.hydrated)
  const initialize = useAppStore((state) => state.initialize)
  const syncNow = useAppStore((state) => state.syncNow)
  const startedRef = useRef(false)

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    void initialize()
  }, [initialize])

  useEffect(() => {
    const handleOnline = () => void syncNow()
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [syncNow])

  if (!hydrated) {
    return (
      <div className="app-splash">
        <div className="brand-mark brand-mark--large">
          <span />
        </div>
        <strong>面试教练</strong>
        <p>正在打开你的练习记录…</p>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/interview/:sessionId" element={<InterviewPage />} />
          <Route path="/review/:sessionId" element={<ReviewPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <Toast />
    </BrowserRouter>
  )
}

export class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('面试教练运行异常', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="app-splash app-splash--error">
          <AlertTriangle size={32} />
          <strong>页面遇到了一点问题</strong>
          <p>{this.state.message || '刷新页面后可以继续使用。'}</p>
          <button className="button button--primary" onClick={() => window.location.reload()} type="button">
            刷新页面
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
