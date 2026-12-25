import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useAppStore } from '../store/appStore'

export function Toast() {
  const toast = useAppStore((state) => state.toast)
  const dismiss = useAppStore((state) => state.dismissToast)
  if (!toast) return null

  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'error'
        ? XCircle
        : toast.tone === 'warning'
          ? AlertTriangle
          : Info

  return (
    <div className={`toast toast--${toast.tone}`} role="status" aria-live="polite">
      <Icon size={18} />
      <span>{toast.message}</span>
      <button onClick={dismiss} aria-label="关闭提示">
        <X size={15} />
      </button>
    </div>
  )
}
