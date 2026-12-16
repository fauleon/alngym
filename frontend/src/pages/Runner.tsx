import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, CircleCheck, Ellipsis, HeartPulse, OctagonAlert, X } from 'lucide-react'
import { download, errorMessage } from '../api/client'
import { useSession } from '../api/hooks'
import type { Session, SessionItem } from '../api/types'
import { Button, ErrorBlock, IconButton, ListRow, LoadingBlock, Pill, Sheet, SheetToneProvider } from '../components/ui'
import { CheckinSheet } from '../components/CheckinSheet'
import { isOpenItem, itemStatusInfo } from '../components/training'
import { ItemPanel, REASON_TEXT } from './runner/ItemPanel'
import { AddItemSheet, FinishItemSheet, FinishSessionSheet, ReplaceSheet } from './runner/RunnerSheets'
import { setText } from './week/Evolution'
import { addDays, fmtClock, fmtDayLong, fmtDuration, fmtNum } from '../lib/format'
import { haptic, useWakeLock } from '../lib/device'
import { usePid } from '../state/patient'
import { useRestTimer } from '../state/timer'
import { useToast } from '../state/toast'
import { openUrgent } from '../state/urgent'


function initialIndex(items: SessionItem[]) {
  const active = items.findIndex((i) => i.status === 'active')
  if (active >= 0) return active
  const pending = items.findIndex((i) => isOpenItem(i) && i.decision.can_start)
  if (pending >= 0) return pending
  const anyPending = items.findIndex((i) => i.status === 'pending')
  return anyPending >= 0 ? anyPending : 0
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const iv = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(iv)
  }, [ms])
  return now
}

export default function Runner() {
  // A tela de treino é sempre escura; os painéis abertos sobre ela acompanham.
  return (
    <SheetToneProvider value="dark">
      <RunnerScreen />
    </SheetToneProvider>
  )
}

function RunnerScreen() {
  const { sid } = useParams()
  const pid = usePid()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const timer = useRestTimer()
  const q = useSession(sid)
  const s = q.data
  const [cur, setCur] = useState<number | null>(null)
  const [sheet, setSheet] = useState<null | 'finishItem' | 'replace' | 'menu' | 'add' | 'finish' | 'symptoms'>(null)
  const now = useNow(1000)

  useWakeLock(s?.status === 'open')

  useEffect(() => {
    document.title = 'Treino · ALN Gym'
    document.documentElement.classList.add('runner-mode')
    return () => document.documentElement.classList.remove('runner-mode')
  }, [])

  useEffect(() => {
    if (s && cur === null) setCur(initialIndex(s.items))
  }, [s, cur])

  const setSession = useCallback(
    (next: Session) => {
      qc.setQueryData(['p', pid, 'session', sid], next)
      void qc.invalidateQueries({ queryKey: ['p', pid, 'week'] })
    },
    [qc, pid, sid],
  )

  const goNextPending = (next: Session, from: number) => {
    const order = [...next.items.keys()]
    const after = order.slice(from + 1).concat(order.slice(0, from + 1))
    const idx = after.find((i) => isOpenItem(next.items[i]) && next.items[i].decision.can_start)
    if (idx !== undefined) setCur(idx)
  }

  if (q.isPending)
    return (
      <div className="runner">
        <div className="runner-body">
          <LoadingBlock rows={3} />
        </div>
      </div>
    )
  if (q.isError || !s)
    return (
      <div className="runner">
        <div className="runner-top">
          <IconButton label="Fechar" onClick={() => navigate('/')}>
            <X size={20} aria-hidden />
          </IconButton>
        </div>
        <div className="runner-body">
          <ErrorBlock error={q.error} retry={() => void q.refetch()} />
        </div>
      </div>
    )

  if (s.status !== 'open') return <Summary session={s} />

  const idx = Math.min(cur ?? 0, s.items.length - 1)
  const item = s.items[idx]
  const nextItem = s.items.slice(idx + 1).find(isOpenItem) ?? null
  const elapsed = (now - new Date(s.started_at).getTime()) / 1000

  return (
    <div className="runner">
      <header className="runner-top">
        <IconButton label="Sair da tela de treino (o treino continua aberto)" onClick={() => navigate('/', { viewTransition: true })}>
          <X size={20} aria-hidden />
        </IconButton>
        <div className="runner-clock" role="timer" aria-label={`Tempo de treino: ${fmtClock(elapsed)}`}>
          <small>{s.gym?.name ?? 'Treino'}</small>
          {fmtClock(elapsed)}
        </div>
        <button type="button" className="feel-btn" onClick={() => setSheet('symptoms')}>
          <HeartPulse size={18} aria-hidden /> Senti algo
        </button>
        <IconButton label="Mais opções" onClick={() => setSheet('menu')}>
          <Ellipsis size={20} aria-hidden />
        </IconButton>
      </header>

      <div className="runner-body">
        <nav className="runner-pager" aria-label="Exercícios do treino">
          {s.items.map((it, i) => (
            <button
              key={it.id}
              type="button"
              className={`pager-dot ${i === idx ? 'is-current' : ''} ${itemStatusInfo(it, true).cls}`}
              aria-current={i === idx ? 'step' : undefined}
              aria-label={`${i + 1}. ${it.variant.name}: ${itemStatusInfo(it, true).label}`}
              onClick={() => {
                haptic('tap')
                setCur(i)
              }}
            >
              {it.status === 'done' ? '✓' : i + 1}
            </button>
          ))}
        </nav>

        {item && (
          <ItemPanel
            key={item.id}
            session={s}
            item={item}
            index={idx}
            count={s.items.length}
            nextItem={nextItem}
            onSession={setSession}
            onFinish={() => setSheet('finishItem')}
            onReplace={() => setSheet('replace')}
            onSkip={() => setSheet('finishItem')}
            onNext={() => goNextPending(s, idx)}
          />
        )}

        {!s.items.some(isOpenItem) && (
          <Button variant="success" size="xl" block icon={<CircleCheck size={22} aria-hidden />} onClick={() => setSheet('finish')}>
            Encerrar treino
          </Button>
        )}
      </div>

      <FinishItemSheet
        open={sheet === 'finishItem'}
        onClose={() => setSheet(null)}
        session={s}
        item={item ?? null}
        onDone={(next) => {
          setSession(next)
          goNextPending(next, idx)
        }}
        onPain={() => setSheet('symptoms')}
      />
      <ReplaceSheet
        open={sheet === 'replace'}
        onClose={() => setSheet(null)}
        session={s}
        item={item ?? null}
        onDone={(next, vid) => {
          setSession(next)
          const ni = next.items.findIndex((i) => i.variant.id === vid && i.status === 'pending')
          if (ni >= 0) setCur(ni)
        }}
      />
      <AddItemSheet
        open={sheet === 'add'}
        onClose={() => setSheet(null)}
        session={s}
        onDone={(next) => {
          setSession(next)
          setCur(next.items.length - 1)
        }}
      />
      <FinishSessionSheet
        open={sheet === 'finish'}
        onClose={() => setSheet(null)}
        session={s}
        onDone={(next) => {
          timer.dismiss()
          setSession(next)
          void qc.invalidateQueries({ queryKey: ['p', pid] })
        }}
      />
      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title="Treino">
        <div className="list">
          <ListRow title="Adicionar exercício liberado" subtitle="Fora da ficha de hoje" onClick={() => setSheet('add')} />
          <ListRow title="Ver ficha da semana" onClick={() => navigate('/semana')} />
          <ListRow title="Encerrar treino" subtitle="Salva o que foi registrado" onClick={() => setSheet('finish')} />
        </div>
      </Sheet>
      <CheckinSheet
        open={sheet === 'symptoms'}
        onClose={() => setSheet(null)}
        moment="during"
        sessionId={s.id}
        itemId={item?.status === 'active' || (item?.sets.length ?? 0) > 0 ? item?.id : undefined}
        onDone={(r) => {
          if (r.session) setSession(r.session)
          timer.dismiss()
          if (r.hold) void qc.invalidateQueries({ queryKey: ['p', pid] })
        }}
      />
    </div>
  )
}

function Summary({ session: s }: { session: Session }) {
  const navigate = useNavigate()
  const toast = useToast()
  const pid = usePid()
  const tomorrow = addDays(s.local_date, 1)
  const ok = s.status === 'finished'
  return (
    <div className="runner runner-summary">
      <header className="runner-top">
        <IconButton label="Fechar" onClick={() => navigate('/', { viewTransition: true })}>
          <X size={20} aria-hidden />
        </IconButton>
        <div className="runner-clock">
          <small>{fmtDayLong(s.local_date)}</small>
          Resumo
        </div>
        <span style={{ width: 40 }} />
      </header>
      <div className="runner-body">
        {s.hold ? (
          <div className="blocked-panel" role="alert">
            <div className="row-wrap">
              <OctagonAlert size={22} aria-hidden />
              <strong>Treino interrompido por sinal de alerta</strong>
            </div>
            <p>{s.hold.instruction}</p>
            <Button variant="secondary" onClick={() => openUrgent(s.hold?.reasons ?? [])}>
              Ver orientação
            </Button>
          </div>
        ) : (
          <div className="summary-hero">
            <span className={`summary-icon ${ok ? '' : 'is-warn'}`} aria-hidden>
              <CircleCheck size={44} />
            </span>
            <h1 className="runner-title">{ok ? 'Treino concluído!' : 'Treino encerrado'}</h1>
            {s.interrupt_reason && <p className="faint-dark">{REASON_TEXT[s.interrupt_reason] ?? 'Encerrado antes do fim'}</p>}
          </div>
        )}

        <div className="summary-stats">
          <div>
            <span className="metric-val">{fmtDuration(s.totals.duration_s)}</span>
            <span className="metric-cap">duração</span>
          </div>
          <div>
            <span className="metric-val">{s.totals.sets}</span>
            <span className="metric-cap">séries</span>
          </div>
          {s.totals.volume_kg > 0 && (
            <div>
              <span className="metric-val">{fmtNum(s.totals.volume_kg, 0)}</span>
              <span className="metric-cap">kg movidos</span>
            </div>
          )}
          {s.totals.cardio_min > 0 && (
            <div>
              <span className="metric-val">{fmtNum(s.totals.cardio_min, 0)}</span>
              <span className="metric-cap">min de cardio</span>
            </div>
          )}
        </div>

        <div className="set-list">
          {s.items.map((it) => (
            <div key={it.id} className="set-row summary-row">
              <span className={`pager-dot mini ${itemStatusInfo(it).cls}`} aria-hidden>
                {it.status === 'done' ? '✓' : it.position + 1}
              </span>
              <span className="grow">
                <strong>{it.variant.name}</strong>
                <span className="faint-dark block">{it.sets.length ? it.sets.map(setText).join(' · ') : it.status === 'skipped' ? 'pulado' : 'sem registro'}</span>
              </span>
              <Pill tone={itemStatusInfo(it).tone}>{itemStatusInfo(it).label}</Pill>
            </div>
          ))}
        </div>

        {!s.hold && (
          <div className="next-day-card">
            <strong>Amanhã: como você acordou?</strong>
            <p className="small">O app pergunta no Hoje. A resposta ajusta a progressão — sem ela, nada sobe sozinho.</p>
            <Button
              variant="secondary"
              icon={<CalendarPlus size={18} aria-hidden />}
              onClick={() => download(`/p/${pid}/reminders/feedback.ics?on=${tomorrow}&hour=8`, 'lembrete.ics').catch((e) => toast(errorMessage(e), 'error'))}
            >
              Lembrete no Calendário
            </Button>
          </div>
        )}

        <Button size="xl" block className="btn-hero" onClick={() => navigate('/', { viewTransition: true })}>
          Voltar para Hoje
        </Button>
      </div>
    </div>
  )
}
