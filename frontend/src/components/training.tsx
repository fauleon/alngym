import { memo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Check, Ban, Timer, Weight } from 'lucide-react'
import type { Decision, Dose, SessionItem, State, Suspended, VariantBrief, WeekDay } from '../api/types'
import { fmtDayLong, fmtNum, parseDay, pluralWord, WEEKDAYS_SHORT } from '../lib/format'
import { haptic } from '../lib/device'
import { ExerciseFigure } from './Figure'
import { StatusBadge, a11yState } from './status'
import { useBase } from '../state/patient'

// ------------------------------------------------------------------ situação de um item da sessão

/** Item ainda a fazer neste treino (inclui o travado na abertura que a decisão de agora libera). */
export function isOpenItem(it: SessionItem): boolean {
  return it.status === 'pending' || it.status === 'active' || (it.status === 'blocked' && it.decision.can_start)
}

export type ItemTone = 'green' | 'yellow' | 'red' | 'neutral' | 'dark'

/**
 * Situação de um item do treino para rótulos e cores.
 * "blocked" no servidor quer dizer "não pode ser feito pela decisão atual"; a cor segue
 * essa decisão: amarelo quando falta ajustar algo, vermelho quando está suspenso ou em pausa.
 * `live` usa a decisão de agora (tela do treino); fora dela, a decisão registrada no item.
 */
export function itemStatusInfo(it: SessionItem, live = false): { label: string; tone: ItemTone; cls: string } {
  const dec = live ? it.decision : { ...it.decision, ...it.decision_at_start }
  // No treino em andamento vale a decisão de agora (um item travado pode ter sido liberado).
  const locked = live ? (it.status === 'blocked' || it.status === 'pending') && !it.decision.can_start : it.status === 'blocked'
  if (it.status === 'done') return { label: 'feito', tone: 'green', cls: 'st-done' }
  if (it.status === 'partial') return { label: 'parcial', tone: 'yellow', cls: 'st-partial' }
  if (it.status === 'skipped') return { label: 'pulado', tone: 'neutral', cls: 'st-skipped' }
  if (locked) {
    // Cortado por sinal de alerta no meio do treino: é a pausa de segurança, não uma restrição.
    if (it.stop_reason === 'sintomas_alerta') return { label: 'em pausa', tone: 'red', cls: 'st-blocked' }
    return dec?.state === 'yellow'
      ? { label: 'ajustar antes', tone: 'yellow', cls: 'st-wait' }
      : { label: dec?.state === 'hold' ? 'em pausa' : 'suspenso', tone: 'red', cls: 'st-blocked' }
  }
  if (it.status === 'active') return { label: 'em andamento', tone: 'dark', cls: '' }
  return { label: live ? 'pendente' : 'não feito', tone: 'neutral', cls: '' }
}

// ------------------------------------------------------------------ cartão de exercício

export function setsTarget(dose: Partial<Dose> | undefined | null): number {
  if (!dose) return 0
  return dose.sets_max ?? dose.sets_min ?? (dose.kind === 'hold' ? 1 : 0)
}

export function restSeconds(dose: Partial<Dose> | undefined | null, fallback = 60): number {
  if (!dose) return fallback
  return dose.rest_s_min ?? dose.rest_s_max ?? fallback
}

interface CardProps {
  variant: VariantBrief
  dose?: Partial<Dose> | null
  decision: Pick<Decision, 'state' | 'label' | 'source_label'> & Partial<Decision>
  setsDone?: number
  minutesDone?: number
  done?: boolean
  optional?: boolean
  note?: ReactNode
  to?: string
  onClick?: () => void
  trailing?: ReactNode
}

/** Cartão do exercício: faixa lateral + ícone + texto para o estado; imagem e nome abrem o detalhe. */
export const ExerciseCard = memo(function ExerciseCard({ variant, dose, decision, setsDone = 0, minutesDone = 0, done, optional, note, to, onClick, trailing }: CardProps) {
  const base = useBase()
  const href = to ?? `${base}/exercicio/${variant.id}`
  const total = setsTarget(dose)
  const isCardio = dose?.kind === 'duration'
  const state: State = decision.state
  const reason = state === 'green' ? null : decision.label
  const body = (
    <>
      <span className="ex-thumb" aria-hidden>
        <ExerciseFigure figure={variant.figure} muscles={variant.muscles} mode="static" crop />
        {done && (
          <span className="ex-check">
            <Check size={14} strokeWidth={3} />
          </span>
        )}
      </span>
      <span className="ex-body">
        <span className="ex-name">
          {dose?.essential && <span className="ex-star" aria-label="essencial">★ </span>}
          {variant.name}
          {optional && <span className="ex-opt">opcional</span>}
        </span>
        {variant.alias && <span className="ex-alias">{variant.alias}</span>}
        {dose?.text && (
          <span className="ex-dose">
            <strong>{dose.text}</strong>
            {dose.rest_text && (
              <span className="ic">
                <Timer size={14} aria-hidden /> {dose.rest_text}
              </span>
            )}
            {dose.load_kg != null && (
              <span className="ic">
                <Weight size={14} aria-hidden /> {fmtNum(dose.load_kg, 2)} kg
              </span>
            )}
          </span>
        )}
        <span className="ex-state-line">
          <StatusBadge state={state} label={state === 'yellow' && decision.can_start ? 'Com precaução' : undefined} />
        </span>
        {reason && <span className="ex-reason">{reason}</span>}
        {state === 'yellow' && decision.limit && <span className="ex-reason">{decision.limit}</span>}
        {decision.source_label && <span className="ex-source">{decision.source_label}</span>}
        {note && <span className="ex-reason">{note}</span>}
        {isCardio && minutesDone > 0 && <span className="ex-source">{fmtNum(minutesDone, 0)} min feitos hoje</span>}
        {!isCardio && total > 0 && (setsDone > 0 || done) && (
          <span className="ex-sets" aria-label={`${setsDone} de ${total} séries`}>
            {Array.from({ length: Math.min(total, 8) }, (_, i) => (
              <span key={i} className={i < setsDone ? 'on' : ''} />
            ))}
          </span>
        )}
      </span>
      {trailing}
    </>
  )
  const cls = `ex-card s-${state} ${done ? 'is-done' : ''}`
  const label = a11yState(variant.name, state, state === 'green' ? 'Ver detalhes' : 'Ver motivo')
  if (onClick)
    return (
      <button
        type="button"
        className={cls}
        aria-label={label}
        onClick={() => {
          haptic('tap')
          onClick()
        }}
      >
        {body}
      </button>
    )
  return (
    <Link className={cls} to={href} aria-label={label} viewTransition onClick={() => haptic('tap')}>
      {body}
    </Link>
  )
})

// ------------------------------------------------------------------ faixa da semana

const DOT: Record<string, string> = {
  done: 'dot-done',
  done_home: 'dot-done',
  moved: 'dot-planned',
  skipped: 'dot-missed',
  partial: 'dot-partial',
  missed: 'dot-missed',
  in_progress: 'dot-progress',
  planned: 'dot-planned',
  today: 'dot-planned',
}

const STATUS_TEXT: Record<string, string> = {
  rest: 'descanso',
  done: 'treino concluído',
  done_home: 'feito em casa',
  moved: 'treino movido',
  skipped: 'não fui',
  partial: 'treino parcial',
  missed: 'treino não feito',
  in_progress: 'treino em andamento',
  planned: 'treino previsto',
  today: 'treino de hoje',
}

export function dayStatusText(d: WeekDay) {
  return STATUS_TEXT[d.status] ?? ''
}

export function WeekStrip({ days, selected, onSelect }: { days: WeekDay[]; selected?: string; onSelect?: (date: string) => void }) {
  return (
    <div className="week-strip" role="group" aria-label="Dias da semana">
      {days.map((d) => {
        const date = parseDay(d.date)
        const isSel = d.date === selected
        const dot = d.items.length ? DOT[d.status] : ''
        return (
          <button
            key={d.date}
            type="button"
            className={`wday ${d.is_today ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}`}
            aria-pressed={isSel}
            aria-label={`${fmtDayLong(d.date)}${d.is_today ? ', hoje' : ''}. ${d.items.length ? `${d.items.length} ${pluralWord(d.items.length, 'exercício', 'exercícios')}, ${dayStatusText(d)}` : 'descanso'}`}
            onClick={() => {
              haptic('tap')
              onSelect?.(d.date)
            }}
          >
            {d.is_today && <span className="wday-today-label">HOJE</span>}
            <span className="wday-abbr">{WEEKDAYS_SHORT[d.weekday]}</span>
            <span className="wday-num">{date.getDate()}</span>
            <span className={`wday-dot ${dot}`} />
          </button>
        )
      })}
    </div>
  )
}

// ------------------------------------------------------------------ itens suspensos

/** Itens fora do treino: identificação do aparelho + explicação, sem botão de iniciar. */
export function SuspendedList({ items }: { items: Suspended[] }) {
  const base = useBase()
  if (!items.length) return null
  return (
    <div className="list">
      {items.map((s) => (
        <div key={s.id} className="row susp-row">
          <span className="row-icon susp-icon">
            <Ban size={18} aria-hidden />
          </span>
          <span className="row-text">
            <span className="row-title">{s.label}</span>
            <span className="row-sub">{s.reason}</span>
            {s.variants.length > 0 && (
              <span className="susp-variants">
                {s.variants.map((v) => (
                  <Link key={v.id} to={`${base}/exercicio/${v.id}`} viewTransition>
                    {v.name}
                  </Link>
                ))}
              </span>
            )}
            <span className="ex-source">{s.source_label}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

/** Contagem de estados de um dia em pílulas com forma + texto. */
export function CountChips({ counts, dark }: { counts: Record<State, number>; dark?: boolean }) {
  const parts: [State, string, string][] = [
    ['green', 'liberado', 'liberados'],
    ['yellow', 'ajustar antes', 'ajustar antes'],
    ['red', 'suspenso', 'suspensos'],
  ]
  return (
    <div className={dark ? 'today-meta' : 'row-wrap'}>
      {parts
        .filter(([s]) => counts[s] > 0)
        .map(([s, one, many]) => (
          <span key={s} className={dark ? 'count-chip' : `pill pill-${s}`}>
            <i className={`sdot sdot-${s} sdot-sm`} aria-hidden />
            {counts[s]} {counts[s] === 1 ? one : many}
          </span>
        ))}
    </div>
  )
}
