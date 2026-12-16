import type { ReactNode } from 'react'
import { Ban, CircleCheck, OctagonAlert, TriangleAlert } from 'lucide-react'
import type { Decision, State } from '../api/types'
import { fmtDate } from '../lib/format'

// Cor nunca sozinha: cada estado tem ícone, forma e texto próprios.

export const STATE_META: Record<State, { label: string; icon: typeof CircleCheck; sentence: string }> = {
  green: { label: 'Liberado', icon: CircleCheck, sentence: 'Liberado' },
  yellow: { label: 'Ajustar antes', icon: TriangleAlert, sentence: 'Ajustar antes' },
  red: { label: 'Suspenso', icon: Ban, sentence: 'Suspenso' },
  hold: { label: 'Pausa', icon: OctagonAlert, sentence: 'Pausa por sintomas' },
}

export function StatusBadge({ state, label, className = '' }: { state: State; label?: string; className?: string }) {
  const meta = STATE_META[state]
  const Icon = meta.icon
  return (
    <span className={`status status-${state} ${className}`}>
      <Icon size={15} strokeWidth={2.4} aria-hidden />
      {label ?? meta.label}
    </span>
  )
}

/** Marcador pequeno com forma diferente por estado (quadrado, círculo, triângulo, octógono). */
export function StateDot({ state, title }: { state: State; title?: string }) {
  return <span className={`sdot sdot-${state}`} role="img" aria-label={title ?? STATE_META[state].label} />
}

export function StateLegend() {
  return (
    <div className="legend" aria-label="Legenda dos estados">
      {(['green', 'yellow', 'red'] as State[]).map((s) => (
        <span key={s}>
          <StateDot state={s} />
          {STATE_META[s].label}
        </span>
      ))}
    </div>
  )
}

/** Painel com a decisão completa: estado, motivo, condições, origem e validade. */
export function DecisionPanel({ decision, actions, compact }: { decision: Decision; actions?: ReactNode; compact?: boolean }) {
  const meta = STATE_META[decision.state]
  const Icon = meta.icon
  const showLabel = decision.label && decision.label !== meta.label
  return (
    <div className={`state-panel s-${decision.state}`} role="status">
      <div className="state-panel-head">
        <Icon size={20} strokeWidth={2.4} aria-hidden />
        <span>{meta.sentence}</span>
      </div>
      {showLabel && <p className="state-panel-title">{decision.label}</p>}
      {!compact && decision.detail && decision.detail !== decision.label && <p>{decision.detail}</p>}
      {(decision.source_label || decision.valid_until) && (
        <p className="state-meta">
          {decision.source_label}
          {decision.source_label && decision.valid_until ? ' · ' : ''}
          {decision.valid_until ? `válida até ${fmtDate(decision.valid_until)}` : ''}
        </p>
      )}
      {actions && <div className="state-actions">{actions}</div>}
    </div>
  )
}

/** Texto para leitores de tela no formato do guia: "Supino sentado. Ajustar antes. Ver motivo". */
export function a11yState(name: string, state: State, extra = 'Ver motivo') {
  return `${name}. ${STATE_META[state].label}.${extra ? ` ${extra}` : ''}`
}
