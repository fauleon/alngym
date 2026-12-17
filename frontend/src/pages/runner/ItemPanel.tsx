import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Ban, Check, ChevronRight, CircleAlert, CloudOff, Info, Repeat, Trash, TriangleAlert } from 'lucide-react'
import { ApiError, errorMessage, post, del } from '../../api/client'
import type { Decision, Session, SessionItem, SetLog, SetResult } from '../../api/types'
import { Button, Chip, ConfirmSheet, Segmented, Stepper } from '../../components/ui'
import { ExerciseFigure } from '../../components/Figure'
import { StatusBadge } from '../../components/status'
import { restSeconds, setsTarget } from '../../components/training'
import { CardioPanel } from './Cardio'
import { ExecutionAdjustmentForm } from '../../components/Guidance'
import { HoldHelper } from './HoldHelper'
import { setText } from '../week/Evolution'
import { enqueue, useQueued } from '../../lib/queue'
import { haptic, unlockAudio, uuid } from '../../lib/device'
import { fmtNum } from '../../lib/format'
import { useAuth } from '../../state/auth'
import { useRestTimer } from '../../state/timer'
import { useToast } from '../../state/toast'
import { usePid } from '../../state/patient'

type Side = 'left' | 'right'

interface Props {
  session: Session
  item: SessionItem
  index: number
  count: number
  nextItem: SessionItem | null
  onSession: (s: Session) => void
  onFinish: () => void
  onReplace: () => void
  onSkip: () => void
  onNext: () => void
}

const EFFORT = [
  { v: 3, label: 'Fácil' },
  { v: 6, label: 'Médio' },
  { v: 8, label: 'Difícil' },
  { v: 10, label: 'No limite' },
]

export function ItemPanel({ session, item, index, count, nextItem, onSession, onFinish, onReplace, onSkip, onNext }: Props) {
  const { user } = useAuth()
  const toast = useToast()
  const timer = useRestTimer()
  const pid = usePid()
  const queued = useQueued(session.id).filter((q) => q.body.item_id === item.id)
  const v = item.variant
  const t = item.target
  const kind = t.kind ?? v.dose_kind
  const perSide = !!t.per_side
  const loadStep = user?.prefs?.load_step ?? 2.5
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState<Decision | null>(null)
  const [removeSet, setRemoveSet] = useState<SetLog | null>(null)

  const sets = useMemo(() => [...item.sets].sort((a, b) => a.set_index - b.set_index || a.created_at.localeCompare(b.created_at)), [item.sets])
  const pendingSets = queued.map((q) => q.body as unknown as Partial<SetLog> & { event_uuid: string; set_index: number })
  const all = [...sets, ...pendingSets.filter((p) => !sets.some((s) => s.event_uuid === p.event_uuid))]
  const lastSet = all[all.length - 1] as Partial<SetLog> | undefined

  // próxima série e lado
  let nextIndex = 1
  let nextSide: Side = 'right'
  if (all.length) {
    const maxIdx = Math.max(...all.map((s) => s.set_index ?? 0))
    if (perSide) {
      const sides = all.filter((s) => s.set_index === maxIdx).map((s) => s.side)
      if (sides.includes('right') && !sides.includes('left')) {
        nextIndex = maxIdx
        nextSide = 'left'
      } else if (sides.includes('left') && !sides.includes('right')) {
        nextIndex = maxIdx
        nextSide = 'right'
      } else nextIndex = maxIdx + 1
    } else nextIndex = maxIdx + 1
  }
  const completed = perSide
    ? new Set(all.filter((s) => all.some((o) => o.set_index === s.set_index && o.side !== s.side)).map((s) => s.set_index)).size
    : new Set(all.map((s) => s.set_index)).size
  const total = setsTarget(t)

  const [side, setSide] = useState<Side>(nextSide)
  const [reps, setReps] = useState(10)
  const [load, setLoad] = useState(0)
  const [holdS, setHoldS] = useState(t.hold_s ?? 5)
  const [effort, setEffort] = useState<number | null>(null)
  const [showLoad, setShowLoad] = useState(v.category === 'strength')

  // valores iniciais: última série deste exercício, senão a meta
  useEffect(() => {
    const last = [...item.sets].sort((a, b) => a.set_index - b.set_index).pop()
    setReps(last?.reps ?? t.reps_max ?? t.reps_min ?? 10)
    setLoad(last?.load_kg ?? t.load_kg ?? 0)
    setHoldS(last?.hold_s ?? t.hold_s ?? 5)
    setShowLoad(v.category === 'strength' || (last?.load_kg ?? t.load_kg ?? null) !== null)
    setEffort(null)
    setBlocked(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id])

  useEffect(() => setSide(nextSide), [nextSide, item.id])

  const decision = blocked ?? item.decision
  const [ackLocal, setAckLocal] = useState<string | null>(null)
  const acked = ackLocal === item.id || !!(item.decision_at_start as { acked?: boolean } | undefined)?.acked || !!t.limit_ack
  const needsAck = !!decision.requires_ack && !acked
  const acknowledge = () => {
    haptic('tap')
    setAckLocal(item.id)
    // Registra a ciência no servidor; sem conexão, vale a confirmação local.
    post(`/p/${pid}/sessions/${session.id}/items/${item.id}/start`, { ack_limit: true }).catch(() => undefined)
  }
  // Vale a decisão de agora: um item travado ao abrir o treino pode ser liberado no meio dele.
  const isBlocked = !!blocked || (!decision.can_start && item.status !== 'done' && item.status !== 'partial')
  const finished = item.status === 'done' || item.status === 'partial' || item.status === 'skipped'
  const closed = session.status !== 'open'

  const nextLabel = (doneNow: number) => {
    if (perSide && side === 'right') return `Lado esquerdo · série ${nextIndex}`
    if (total && doneNow < total) return `Série ${doneNow + 1} de ${total} · ${v.name}`
    return nextItem ? nextItem.variant.name : 'Encerrar o treino'
  }

  const send = useCallback(
    async (body: Record<string, unknown>): Promise<'ok' | 'queued' | 'blocked' | 'error'> => {
      const full = { event_uuid: uuid(), item_id: item.id, ...body } as Record<string, unknown> & { event_uuid: string; item_id: string; set_index: number }
      try {
        const r = await post<SetResult>(`/p/${pid}/sessions/${session.id}/sets`, full)
        onSession(r.session)
        if (r.continuation_blocked) {
          haptic('error')
          setBlocked(r.decision)
          return 'blocked'
        }
        if (r.set.exceeded_limit) toast('Carga acima do limite liberado. Registrado e enviado para revisão da equipe.', 'warning')
        haptic('success')
        return 'ok'
      } catch (e) {
        if (e instanceof ApiError && e.offline) {
          enqueue({ pid, sid: session.id, body: full, at: Date.now() })
          haptic('warning')
          toast('Sem conexão: a série ficou guardada e será enviada sozinha.', 'warning')
          return 'queued'
        }
        haptic('error')
        toast(errorMessage(e), 'error')
        return 'error'
      }
    },
    [item.id, session.id, onSession, toast, pid],
  )

  const register = async () => {
    unlockAudio()
    setBusy(true)
    const body: Record<string, unknown> = { set_index: nextIndex, side: perSide ? side : null, effort }
    if (kind === 'hold') {
      body.reps = reps
      body.hold_s = holdS
    } else {
      body.reps = reps
      body.load_kg = showLoad ? load : null
    }
    const r = await send(body)
    setBusy(false)
    if (r === 'ok' || r === 'queued') {
      setEffort(null)
      const pairPending = perSide && side === 'right'
      const doneNow = pairPending ? completed : completed + 1
      if (pairPending) {
        setSide('left')
        timer.start(Math.min(20, restSeconds(t, 15)), 'Troca de lado', session.id, nextLabel(doneNow))
      } else {
        timer.start(restSeconds(t, user?.prefs?.default_rest_s ?? 60), 'Descanso', session.id, nextLabel(doneNow))
      }
    }
  }

  const registerCardio = async (durationS: number) => {
    setBusy(true)
    const r = await send({ set_index: all.length + 1, duration_s: durationS })
    setBusy(false)
    return r === 'ok' || r === 'queued'
  }

  const deleteSet = async (s: SetLog) => {
    try {
      const r = await del<Session>(`/p/${pid}/sessions/${session.id}/sets/${s.id}`)
      onSession(r)
      toast('Série removida.', 'info')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  const [holdCount, setHoldCount] = useState(0)
  useEffect(() => setHoldCount(0), [item.id, nextIndex])
  useEffect(() => {
    if (holdCount > 0) setReps(holdCount)
  }, [holdCount])
  const onHoldDone = useCallback(() => setHoldCount((c) => c + 1), [])

  return (
    <div className="runner-item">
      <div className="runner-fig">
        <ExerciseFigure figure={v.figure} muscles={v.muscles} tone="dark" mode={finished || isBlocked ? 'compare' : 'animate'} label={`Demonstração: ${v.name}`} />
        <span className="runner-count">
          {index + 1}/{count}
        </span>
      </div>

      <div className="stack-sm">
        <h1 className="runner-title">{v.name}</h1>
        <div className="row-wrap">
          {v.alias && <span className="faint">{v.alias}</span>}
          <StatusBadge state={decision.state} label={decision.state === 'yellow' && decision.can_start ? 'Com precaução' : undefined} />
          {item.added && <span className="pill pill-dark">adicionado</span>}
        </div>
      </div>

      {isBlocked && !finished ? (
        <div className={`blocked-panel ${!blocked && decision.state === 'yellow' ? 'is-wait' : ''}`} role="alert">
          <div className="row-wrap">
            {!blocked && decision.state === 'yellow' ? <TriangleAlert size={20} aria-hidden /> : <Ban size={20} aria-hidden />}
            <strong>{blocked ? 'Não continue este exercício' : decision.state === 'yellow' ? 'Ajuste antes de começar' : 'Este exercício não pode ser iniciado'}</strong>
          </div>
          <p>{decision.label}</p>
          {decision.detail && decision.detail !== decision.label && <p className="small">{decision.detail}</p>}
          {decision.source_label && <p className="small faint-dark">{decision.source_label}</p>}
          {item.sets.length > 0 && <p className="small">As séries já feitas continuam registradas.</p>}
          {!blocked && decision.reason_code === 'PRECAUTION_CONFIRMATION_REQUIRED' && !closed && <ExecutionAdjustmentForm decision={decision} />}
          {!closed && (
            <div className="stack-sm">
              <Button variant="secondary" block icon={<Repeat size={18} aria-hidden />} onClick={onReplace}>
                Trocar por alternativa liberada
              </Button>
              <div className="btn-row">
                <Button variant="secondary" onClick={item.sets.length ? onFinish : onSkip}>
                  {item.sets.length ? 'Encerrar' : 'Pular'}
                </Button>
                <Link className="btn btn-secondary btn-md" to={`/exercicio/${v.id}`}>
                  <Info size={18} aria-hidden />
                  <span className="btn-label">Ver motivo</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      ) : (
        needsAck && !finished && !closed ? (
          <div className="warn-panel" role="alert">
            <div className="row-wrap">
              <TriangleAlert size={18} aria-hidden />
              <strong>Fazer com precaução</strong>
            </div>
            {decision.limit && <p>{decision.limit}</p>}
            {decision.detail && <p className="small">{decision.detail}</p>}
            {decision.source_label && <p className="small faint">{decision.source_label}</p>}
            <div className="stack-sm">
              <Button block onClick={acknowledge}>
                Entendi o limite
              </Button>
              <Button variant="secondary" block icon={<Repeat size={18} aria-hidden />} onClick={onReplace}>
                Trocar por alternativa
              </Button>
            </div>
          </div>
        ) : (
        <>
          {decision.state === 'yellow' && !finished && (
            <div className="warn-panel">
              <div className="row-wrap">
                <TriangleAlert size={18} aria-hidden />
                <strong>{decision.label}</strong>
              </div>
              {decision.limit && <p className="small">{decision.limit}</p>}
              <p className="small">{decision.detail}</p>
            </div>
          )}
          {decision.conditions && decision.state === 'green' && (
            <p className="runner-cond">
              <Check size={16} aria-hidden /> {decision.conditions}
            </p>
          )}

          {kind === 'duration' ? (
            !finished && !closed ? (
              <CardioPanel sid={session.id} item={item} busy={busy} onRegister={registerCardio} onFinish={onFinish} />
            ) : null
          ) : (
            <div className="target-grid">
              <div className="target-box">
                <div className="lab">Meta</div>
                <div className="val">{t.text || '—'}</div>
                <div className="faint">
                  {t.rest_text ? `descanso ${t.rest_text}` : ''}
                  {t.load_note ? ` · ${t.load_note}` : ''}
                  {t.load_kg != null ? ` · ${fmtNum(t.load_kg, 2)} kg` : ''}
                </div>
              </div>
              <div className={`target-box ${total && completed >= total ? 'done' : ''}`}>
                <div className="lab">Feito</div>
                <div className="val">
                  {completed}
                  {total ? ` de ${total}` : ''} {total === 1 ? 'série' : 'séries'}
                </div>
                <div className="faint">{lastSet ? `última: ${setText(lastSet as SetLog)}` : 'nenhuma ainda'}</div>
              </div>
            </div>
          )}
        </>
        )
      )}

      {all.length > 0 && (
        <div className="set-list" aria-label="Séries registradas">
          {all.map((s) => {
            const pending = !('id' in s) || !s.id
            const sl = s as SetLog
            return (
              <div key={s.event_uuid} className={`set-row ${pending ? 'pending' : ''}`}>
                <span className="set-n">{s.set_index}</span>
                <span className="set-val">{setText(sl)}</span>
                <span className="set-flags">
                  {pending && <CloudOff size={16} aria-label="Aguardando conexão" />}
                  {sl.exceeded_limit && <CircleAlert size={16} className="ico-warn" aria-label="Acima do limite liberado" />}
                  {sl.after_block && <Ban size={16} className="ico-bad" aria-label="Registrada após bloqueio" />}
                  {sl.effort ? <span className="faint">esforço {sl.effort}</span> : null}
                </span>
                {!pending && !closed ? (
                  <button type="button" className="icon-btn" aria-label={`Apagar série ${s.set_index}`} onClick={() => setRemoveSet(sl)}>
                    <Trash size={16} aria-hidden />
                  </button>
                ) : (
                  <span />
                )}
              </div>
            )
          })}
        </div>
      )}

      {finished && (
        <div className="done-panel">
          <Check size={20} aria-hidden />
          <span>
            {item.status === 'done' ? 'Exercício concluído' : item.status === 'partial' ? 'Encerrado parcialmente' : 'Pulado'}
            {item.stop_reason ? ` · ${REASON_TEXT[item.stop_reason] ?? item.stop_reason}` : ''}
          </span>
          {nextItem && (
            <Button size="sm" variant="secondary" trailing={<ChevronRight size={16} aria-hidden />} onClick={onNext}>
              Próximo
            </Button>
          )}
        </div>
      )}

      {/* dock: tudo que se toca durante a série fica embaixo, ao alcance do polegar */}
      {!finished && !isBlocked && !needsAck && !closed && kind !== 'duration' && (
        <div className="runner-dock">
          {kind === 'hold' && (
            <div className="hold-zone">
              <HoldHelper seconds={holdS} onHoldDone={onHoldDone} />
              <p className="faint center">
                {holdCount > 0 ? `${holdCount} ${holdCount === 1 ? 'contração contada' : 'contrações contadas'} nesta série. ` : ''}A contagem só ajuda: você confirma ao registrar.
              </p>
            </div>
          )}
          {perSide && (
            <Segmented<Side>
              tone="dark"
              label="Lado"
              value={side}
              onChange={setSide}
              options={[
                { value: 'right', label: 'Lado direito' },
                { value: 'left', label: 'Lado esquerdo' },
              ]}
            />
          )}
          <div className="dock-steppers">
            <Stepper label={kind === 'hold' ? 'contrações' : 'repetições'} shortLabel="reps" value={reps} onChange={setReps} min={0} max={200} />
            {kind === 'hold' ? (
              <Stepper label="segundos cada" shortLabel="seg. cada" value={holdS} onChange={setHoldS} min={1} max={120} unit="s" />
            ) : showLoad ? (
              <Stepper label="carga" value={load} onChange={setLoad} step={loadStep} min={0} max={500} unit="kg" decimals={2} />
            ) : (
              <button type="button" className="add-load" onClick={() => setShowLoad(true)}>
                + carga
              </button>
            )}
          </div>
          <div className="effort" role="group" aria-label="Como foi a série (opcional)">
            {EFFORT.map((e) => (
              <Chip key={e.v} selected={effort === e.v} onClick={() => setEffort(effort === e.v ? null : e.v)}>
                {e.label}
              </Chip>
            ))}
          </div>
          {total > 0 && completed >= total ? (
            // Meta cumprida: concluir vira a ação principal; série extra fica discreta.
            <>
              <Button variant="success" size="xl" block icon={<Check size={22} aria-hidden />} onClick={onFinish}>
                Concluir exercício
              </Button>
              <Button variant="ghost" block loading={busy} onClick={() => void register()}>
                Registrar série extra ({nextIndex})
              </Button>
            </>
          ) : (
            <>
              <Button variant="success" size="xl" block loading={busy} onClick={() => void register()}>
                Registrar série {nextIndex}
                {perSide ? ` · ${side === 'right' ? 'direito' : 'esquerdo'}` : ''}
              </Button>
              <Button variant="secondary" block onClick={onFinish}>
                {all.length ? 'Encerrar exercício' : 'Pular exercício'}
              </Button>
            </>
          )}
        </div>
      )}


      <ConfirmSheet
        open={removeSet !== null}
        onClose={() => setRemoveSet(null)}
        title={`Apagar a série ${removeSet?.set_index ?? ''}?`}
        text={removeSet ? setText(removeSet) : undefined}
        confirmLabel="Apagar"
        danger
        onConfirm={() => {
          if (removeSet) void deleteSet(removeSet)
          setRemoveSet(null)
        }}
      />
    </div>
  )
}

export const REASON_TEXT: Record<string, string> = {
  dor: 'dor ou desconforto',
  cansaco: 'cansaço',
  tempo: 'falta de tempo',
  aparelho: 'aparelho ocupado',
  bloqueado: 'bloqueado',
  substituido: 'substituído',
  opcional: 'opcional',
  sintomas_alerta: 'sinal de alerta',
  encerrado_pelo_aluno: 'encerrado antes do fim',
  outro: 'outro motivo',
}
