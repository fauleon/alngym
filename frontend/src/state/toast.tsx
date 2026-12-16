import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'

type Kind = 'info' | 'success' | 'warning' | 'error'
interface ToastItem {
  id: number
  kind: Kind
  text: string
  action?: { label: string; run: () => void }
}

const ToastContext = createContext<(text: string, kind?: Kind, action?: ToastItem['action']) => void>(() => undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const seq = useRef(0)

  const push = useCallback((text: string, kind: Kind = 'info', action?: ToastItem['action']) => {
    const id = ++seq.current
    setItems((list) => [...list.slice(-2), { id, kind, text, action }])
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), action ? 6500 : kind === 'error' ? 5200 : 3400)
  }, [])

  const Icon = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle }
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => {
          const I = Icon[t.kind]
          return (
            <div key={t.id} className={`toast toast-${t.kind}`}>
              <I size={18} aria-hidden />
              <span>{t.text}</span>
              {t.action && (
                <button
                  type="button"
                  className="toast-action"
                  onClick={() => {
                    t.action!.run()
                    setItems((list) => list.filter((x) => x.id !== t.id))
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
