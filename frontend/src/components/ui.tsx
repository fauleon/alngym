import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router'
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, X } from 'lucide-react'
import { haptic } from '../lib/device'

// ------------------------------------------------------------------ botões

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'dark' | 'outline'

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant
  size?: 'sm' | 'md' | 'lg' | 'xl'
  block?: boolean
  loading?: boolean
  icon?: ReactNode
  trailing?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'primary', size = 'md', block, loading, icon, trailing, children, className = '', disabled, onClick, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`btn btn-${variant} btn-${size}${block ? ' btn-block' : ''} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={(e) => {
        haptic('tap')
        onClick?.(e)
      }}
      {...rest}
    >
      {loading ? <Loader2 className="spin" size={18} aria-hidden /> : icon}
      {children && <span className="btn-label">{children}</span>}
      {trailing}
    </button>
  )
})

export function IconButton({
  label,
  children,
  className = '',
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`icon-btn ${className}`}
      onClick={(e) => {
        haptic('tap')
        onClick?.(e)
      }}
      {...rest}
    >
      {children}
    </button>
  )
}

// ------------------------------------------------------------------ estrutura de página

interface AppBarProps {
  title: string
  subtitle?: string
  back?: string | true
  actions?: ReactNode
  tone?: 'brand' | 'plain' | 'dark'
}

/** Barra superior fixa. Fica sob a barra de status (black-translucent) com fundo da marca. */
export function AppBar({ title, subtitle, back, actions, tone = 'brand' }: AppBarProps) {
  const navigate = useNavigate()
  return (
    <header className={`appbar appbar-${tone}`}>
      <div className="appbar-row">
        {back ? (
          <button
            type="button"
            className="appbar-back"
            aria-label="Voltar"
            onClick={() => {
              haptic('tap')
              if (back === true) {
                if (window.history.length > 1) navigate(-1)
                else navigate('/')
              } else navigate(back, { viewTransition: true })
            }}
          >
            <ChevronLeft size={26} aria-hidden />
          </button>
        ) : null}
        <div className="appbar-titles">
          <h1 className="appbar-title">{title}</h1>
          {subtitle && <p className="appbar-sub">{subtitle}</p>}
        </div>
        {actions && <div className="appbar-actions">{actions}</div>}
      </div>
    </header>
  )
}

export function Page({ children, className = '', wide }: { children: ReactNode; className?: string; wide?: boolean }) {
  return <main className={`page ${wide ? 'page-wide' : ''} ${className}`}>{children}</main>
}

export function Section({
  title,
  action,
  children,
  className = '',
  id,
}: {
  title?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  id?: string
}) {
  return (
    <section className={`section ${className}`} id={id} aria-label={typeof title === 'string' ? title : undefined}>
      {(title || action) && (
        <div className="section-head">
          {title && <h2 className="section-title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Card({ children, className = '', onClick, as = 'div' }: { children: ReactNode; className?: string; onClick?: () => void; as?: 'div' | 'article' }) {
  const Tag = as
  return (
    <Tag className={`card ${onClick ? 'card-tap' : ''} ${className}`} onClick={onClick}>
      {children}
    </Tag>
  )
}

export function ListRow({
  icon,
  title,
  subtitle,
  trailing,
  to,
  onClick,
  chevron = true,
  danger,
  className = '',
}: {
  icon?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  trailing?: ReactNode
  to?: string
  onClick?: () => void
  chevron?: boolean
  danger?: boolean
  className?: string
}) {
  const inner = (
    <>
      {icon && <span className="row-icon">{icon}</span>}
      <span className="row-text">
        <span className="row-title">{title}</span>
        {subtitle && <span className="row-sub">{subtitle}</span>}
      </span>
      {trailing && <span className="row-trailing">{trailing}</span>}
      {(to || onClick) && chevron && <ChevronRight className="row-chevron" size={18} aria-hidden />}
    </>
  )
  const cls = `row ${danger ? 'row-danger' : ''} ${className}`
  if (to)
    return (
      <Link className={cls} to={to} viewTransition onClick={() => haptic('tap')}>
        {inner}
      </Link>
    )
  if (onClick)
    return (
      <button
        type="button"
        className={cls}
        onClick={() => {
          haptic('tap')
          onClick()
        }}
      >
        {inner}
      </button>
    )
  return <div className={cls}>{inner}</div>
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <p className="empty-title">{title}</p>
      {text && <p className="empty-text">{text}</p>}
      {action}
    </div>
  )
}

export function Skeleton({ h = 18, w = '100%', r = 10, className = '' }: { h?: number | string; w?: number | string; r?: number; className?: string }) {
  return <div className={`skeleton ${className}`} style={{ height: h, width: w, borderRadius: r }} aria-hidden />
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="loading-block" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} h={i === 0 ? 120 : 72} r={20} />
      ))}
    </div>
  )
}

export function ErrorBlock({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof Error ? error.message : 'Não foi possível carregar.'
  return (
    <div className="error-block" role="alert">
      <p>{msg}</p>
      {retry && (
        <Button variant="secondary" size="sm" onClick={retry}>
          Tentar de novo
        </Button>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ chips e segmentos

export function Chip({
  children,
  selected,
  onClick,
  tone,
  icon,
  className = '',
  radio = false,
}: {
  children: ReactNode
  selected?: boolean
  onClick?: () => void
  tone?: 'green' | 'yellow' | 'red' | 'brand' | 'neutral'
  icon?: ReactNode
  className?: string
  /** Dentro de um role="radiogroup": anuncia como opção única (aria-checked). */
  radio?: boolean
}) {
  const cls = `chip ${selected ? 'chip-on' : ''} ${tone ? `chip-${tone}` : ''} ${className}`
  if (!onClick)
    return (
      <span className={cls}>
        {icon}
        {children}
      </span>
    )
  return (
    <button
      type="button"
      className={cls}
      {...(radio ? { role: 'radio', 'aria-checked': !!selected } : { 'aria-pressed': selected })}
      onClick={() => {
        haptic('tap')
        onClick()
      }}
    >
      {icon}
      {children}
    </button>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className = '',
  tone = 'light',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  label: string
  className?: string
  tone?: 'light' | 'brand' | 'dark'
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div className={`seg seg-${tone} ${className}`} role="tablist" aria-label={label} data-n={options.length} style={{ ['--n' as string]: options.length, ['--i' as string]: idx }}>
      <span className="seg-thumb" aria-hidden />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={`seg-btn ${o.value === value ? 'seg-on' : ''}`}
          onClick={() => {
            if (o.value !== value) haptic('tap')
            onChange(o.value)
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ formulários

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={`field ${error ? 'field-error' : ''}`}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="field-msg" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: ReactNode; error?: string | null }>(
  function Input({ label, hint, error, id, className = '', ...rest }, ref) {
    const auto = useId()
    const iid = id ?? auto
    const input = <input ref={ref} id={iid} className={`input ${className}`} aria-invalid={error ? true : undefined} {...rest} />
    if (!label) return input
    return (
      <Field label={label} hint={hint} error={error} htmlFor={iid}>
        {input}
      </Field>
    )
  },
)

export function TextArea({ label, hint, error, id, className = '', ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: ReactNode; error?: string | null }) {
  const auto = useId()
  const iid = id ?? auto
  const el = <textarea id={iid} className={`input textarea ${className}`} rows={3} {...rest} />
  if (!label) return el
  return (
    <Field label={label} hint={hint} error={error} htmlFor={iid}>
      {el}
    </Field>
  )
}

export function Select({ label, hint, id, children, className = '', ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; hint?: ReactNode }) {
  const auto = useId()
  const iid = id ?? auto
  const el = (
    <div className="select-wrap">
      <select id={iid} className={`input select ${className}`} {...rest}>
        {children}
      </select>
    </div>
  )
  if (!label) return el
  return (
    <Field label={label} hint={hint} htmlFor={iid}>
      {el}
    </Field>
  )
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  const id = useId()
  return (
    <label className={`switch-row ${disabled ? 'is-disabled' : ''}`} htmlFor={id}>
      <span className="switch-text">
        <span className="switch-label">{label}</span>
        {hint && <span className="switch-hint">{hint}</span>}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          haptic('tap')
          onChange(e.target.checked)
        }}
      />
    </label>
  )
}

export function Check({ checked, onChange, children, tone }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; tone?: 'red' }) {
  const id = useId()
  return (
    <label className={`check-row ${checked ? 'is-on' : ''} ${tone ? `check-${tone}` : ''}`} htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        className="check"
        checked={checked}
        onChange={(e) => {
          haptic('tap')
          onChange(e.target.checked)
        }}
      />
      <span>{children}</span>
    </label>
  )
}

/** Seletor numérico com botões grandes (uso com uma mão, mesmo com luva). */
export function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  unit,
  label,
  shortLabel,
  big,
  format,
  decimals = 0,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  unit?: string
  label: string
  /** Rótulo visível curto quando falta espaço (o leitor de tela continua ouvindo `label`). */
  shortLabel?: string
  big?: boolean
  format?: (v: number) => string
  decimals?: number
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const hold = useRef<number | null>(null)
  // Depois de segurar o botão, o clique que vem ao soltar não soma mais um passo.
  const held = useRef(false)
  const clamp = (v: number) => Math.min(max, Math.max(min, Number(v.toFixed(Math.max(decimals, 2)))))
  const bump = (dir: 1 | -1) => {
    if (held.current) {
      held.current = false
      return
    }
    haptic('tap')
    onChange(clamp(value + dir * step))
  }
  const startHold = (dir: 1 | -1) => {
    let delay = 380
    let v = value
    held.current = false
    const run = () => {
      held.current = true
      v = clamp(v + dir * step)
      onChange(v)
      haptic('tap')
      delay = Math.max(70, delay * 0.8)
      hold.current = window.setTimeout(run, delay)
    }
    hold.current = window.setTimeout(run, 450)
  }
  const stopHold = () => {
    if (hold.current) window.clearTimeout(hold.current)
    hold.current = null
  }
  useEffect(() => stopHold, [])
  const shown = format ? format(value) : value.toLocaleString('pt-BR', { maximumFractionDigits: decimals })
  return (
    <div className={`stepper ${big ? 'stepper-big' : ''}`} role="group" aria-label={label}>
      <button
        type="button"
        className="stepper-btn"
        aria-label={`Diminuir ${label}`}
        disabled={value <= min}
        onClick={() => bump(-1)}
        onPointerDown={() => startHold(-1)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
      >
        <Minus size={big ? 28 : 20} aria-hidden />
      </button>
      <div className="stepper-mid">
        {editing ? (
          <input
            className="stepper-input"
            inputMode={decimals ? 'decimal' : 'numeric'}
            autoFocus
            value={text}
            aria-label={label}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              const n = Number(text.replace(',', '.'))
              if (Number.isFinite(n)) onChange(clamp(n))
              setEditing(false)
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        ) : (
          <button
            type="button"
            className="stepper-value"
            aria-label={`${label}: ${shown} ${unit ?? ''}. Toque para digitar`}
            onClick={() => {
              setText(String(value).replace('.', ','))
              setEditing(true)
            }}
          >
            <span className="num">{shown}</span>
            {unit && <span className="stepper-unit">{unit}</span>}
          </button>
        )}
        <span className="stepper-label" aria-hidden={shortLabel ? true : undefined}>
          {shortLabel ?? label}
        </span>
      </div>
      <button
        type="button"
        className="stepper-btn"
        aria-label={`Aumentar ${label}`}
        disabled={value >= max}
        onClick={() => bump(1)}
        onPointerDown={() => startHold(1)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
      >
        <Plus size={big ? 28 : 20} aria-hidden />
      </button>
    </div>
  )
}

// ------------------------------------------------------------------ folha inferior (bottom sheet)

/**
 * Prepara o formulário de um painel uma vez a cada abertura (e só quando os dados chegam).
 * Não depende da identidade dos dados: uma recarga em segundo plano não apaga o que a pessoa
 * digitou nem o resultado mostrado (ex.: o link de convite, que não fica salvo).
 */
export function useOpenEffect(open: boolean, init: () => void, ready = true) {
  const done = useRef(false)
  useEffect(() => {
    if (!open) {
      done.current = false
      return
    }
    if (ready && !done.current) {
      done.current = true
      init()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- de propósito: só na abertura
  }, [open, ready])
}

/** Tom padrão dos painéis: o treino em andamento (sempre escuro) fornece 'dark'. */
const SheetToneContext = createContext<'light' | 'dark'>('light')
export const SheetToneProvider = SheetToneContext.Provider

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  tone: toneProp,
  size = 'auto',
  dismissable = true,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  tone?: 'light' | 'dark' | 'danger'
  size?: 'auto' | 'full'
  dismissable?: boolean
}) {
  const ctxTone = useContext(SheetToneContext)
  const tone = toneProp ?? ctxTone
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  const titleId = useId()

  useEffect(() => {
    if (open) {
      setMounted(true)
      const t = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
      return () => cancelAnimationFrame(t)
    }
    setShown(false)
    const t = window.setTimeout(() => setMounted(false), 280)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    document.documentElement.classList.add('sheet-open')
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissable) onClose()
    }
    window.addEventListener('keydown', onKey)
    window.setTimeout(() => panel.current?.focus({ preventScroll: true }), 60)
    return () => {
      document.documentElement.classList.remove('sheet-open')
      window.removeEventListener('keydown', onKey)
      prev?.focus?.({ preventScroll: true })
    }
  }, [open, onClose, dismissable])

  if (!mounted) return null
  return createPortal(
    <div className={`sheet-root ${shown ? 'is-shown' : ''}`}>
      <div className="sheet-backdrop" onClick={() => dismissable && onClose()} aria-hidden />
      <div
        ref={panel}
        className={`sheet sheet-${tone} sheet-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
      >
        <div
          className="sheet-grab"
          onPointerDown={(e) => {
            if (!dismissable) return
            drag.current = { y: e.clientY, dy: 0 }
            ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (!drag.current || !panel.current) return
            drag.current.dy = Math.max(0, e.clientY - drag.current.y)
            panel.current.style.transform = `translateY(${drag.current.dy}px)`
          }}
          onPointerUp={() => {
            if (!drag.current || !panel.current) return
            const close = drag.current.dy > 90
            panel.current.style.transform = ''
            drag.current = null
            if (close) onClose()
          }}
        >
          <span className="sheet-handle" />
        </div>
        {(title || dismissable) && (
          <div className="sheet-head">
            {title && (
              <h2 className="sheet-title" id={titleId}>
                {title}
              </h2>
            )}
            {dismissable && (
              <button type="button" className="sheet-close" aria-label="Fechar" onClick={onClose}>
                <X size={20} aria-hidden />
              </button>
            )}
          </div>
        )}
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** Confirmação simples em folha inferior. */
export function ConfirmSheet({
  open,
  onClose,
  title,
  text,
  confirmLabel,
  danger,
  loading,
  onConfirm,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  text?: ReactNode
  confirmLabel: string
  danger?: boolean
  loading?: boolean
  onConfirm: () => void
  children?: ReactNode
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="btn-row">
          <Button variant="secondary" block onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} block loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      {text && <p className="muted">{text}</p>}
      {children}
    </Sheet>
  )
}

export function Avatar({ name, size = 40, tone = 'brand' }: { name: string; size?: number; tone?: 'brand' | 'light' }) {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <span className={`avatar avatar-${tone}`} style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {letters || '?'}
    </span>
  )
}

export function Pill({ children, tone = 'neutral', className = '' }: { children: ReactNode; tone?: 'neutral' | 'brand' | 'green' | 'yellow' | 'red' | 'dark'; className?: string }) {
  return <span className={`pill pill-${tone} ${className}`}>{children}</span>
}

export function Progress({ value, max, tone = 'brand', label }: { value: number; max: number; tone?: 'brand' | 'green' | 'water' | 'yellow'; label?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className={`bar bar-${tone}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)} aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </div>
  )
}
