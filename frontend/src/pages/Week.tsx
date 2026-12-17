import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Bike, ChevronLeft, ChevronRight, Eye, Rows3, Table2, Timer } from 'lucide-react'
import { useAccess, useWeek } from '../api/hooks'
import type { Week as WeekT, WeekDay } from '../api/types'
import { AppBar, ErrorBlock, IconButton, LoadingBlock, Page, Pill, Section, Segmented, Empty } from '../components/ui'
import { ExerciseCard, SuspendedList, WeekStrip, dayStatusText } from '../components/training'
import { StateDot, StateLegend } from '../components/status'
import { addDays, fmtDayLong, fmtDayShort, fmtNum, mondayOf, WEEKDAYS_SHORT, WEEKDAYS_TITLE } from '../lib/format'
import { useBase } from '../state/patient'

const History = lazy(() => import('./week/History'))
const Evolution = lazy(() => import('./week/Evolution'))

type Tab = 'plano' | 'historico' | 'evolucao'

export default function Week() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('aba') as Tab) || 'plano'
  const access = useAccess()
  const base = useBase()
  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params)
    if (t === 'plano') next.delete('aba')
    else next.set('aba', t)
    setParams(next, { replace: true })
  }

  useEffect(() => {
    document.title = 'Semana · ALN Gym'
  }, [])

  return (
    <>
      <AppBar title="Semana" subtitle={base ? access.data?.patient.display_name : 'Ficha, histórico e evolução'} back={base ? base : undefined} />
      <div className="subnav">
        <Segmented<Tab>
          label="Seções da semana"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'plano', label: 'Plano' },
            { value: 'historico', label: 'Histórico' },
            { value: 'evolucao', label: 'Evolução' },
          ]}
        />
      </div>
      <Page>
        {!base && <Link className="btn btn-primary" to="/meus-treinos">Novo treino / Meus treinos</Link>}
        {tab === 'plano' && <PlanTab />}
        <Suspense fallback={<LoadingBlock />}>
          {tab === 'historico' && <History />}
          {tab === 'evolucao' && <Evolution />}
        </Suspense>
      </Page>
    </>
  )
}

function PlanTab() {
  const [params, setParams] = useSearchParams()
  const [start, setStart] = useState<string | undefined>(() => {
    const d = params.get('dia')
    return d ? mondayOf(d) : undefined
  })
  const [view, setView] = useState<'dia' | 'tabela'>(() => (params.get('ver') === 'tabela' ? 'tabela' : 'dia'))
  const week = useWeek(start)
  const w = week.data
  const [selected, setSelected] = useState<string | null>(params.get('dia'))

  useEffect(() => {
    if (!w) return
    if (!selected || selected < w.start || selected > w.end) setSelected(w.days.find((d) => d.is_today)?.date ?? w.start)
  }, [w, selected])

  const isCurrent = w ? w.today >= w.start && w.today <= w.end : true
  const go = (n: number) => {
    if (!w) return
    const s = addDays(w.start, 7 * n)
    setStart(s)
    setSelected(null)
  }
  const changeView = (v: 'dia' | 'tabela') => {
    setView(v)
    const next = new URLSearchParams(params)
    if (v === 'tabela') next.set('ver', 'tabela')
    else next.delete('ver')
    setParams(next, { replace: true })
  }

  if (week.isPending) return <LoadingBlock rows={4} />
  if (week.isError || !w) return <ErrorBlock error={week.error} retry={() => void week.refetch()} />
  const day = w.days.find((d) => d.date === selected) ?? w.days[0]

  return (
    <>
      <div className="week-nav">
        <IconButton label="Semana anterior" onClick={() => go(-1)}>
          <ChevronLeft size={20} aria-hidden />
        </IconButton>
        <div className="week-nav-title">
          <strong>
            {fmtDayShort(w.start)} – {fmtDayShort(w.end)}
          </strong>
          {w.program && <span className="faint">Semana {w.program.week} de {w.program.of}</span>}
          {isCurrent ? (
            <span className="faint">esta semana</span>
          ) : (
            <button type="button" className="link-btn" onClick={() => (setStart(undefined), setSelected(null))}>
              voltar para hoje
            </button>
          )}
        </div>
        <IconButton label="Próxima semana" onClick={() => go(1)}>
          <ChevronRight size={20} aria-hidden />
        </IconButton>
      </div>

      <Segmented
        label="Modo de exibição"
        value={view}
        onChange={changeView}
        options={[
          {
            value: 'dia',
            label: (
              <span className="seg-ic">
                <Rows3 size={16} aria-hidden /> Por dia
              </span>
            ),
          },
          {
            value: 'tabela',
            label: (
              <span className="seg-ic">
                <Table2 size={16} aria-hidden /> Tabela
              </span>
            ),
          },
        ]}
      />

      {w.hold && (
        <div className="state-panel s-hold" role="alert">
          <div className="state-panel-head">Pausa por sintomas ativa</div>
          <p>{w.hold.instruction}</p>
        </div>
      )}

      {view === 'dia' ? (
        <>
          <WeekStrip days={w.days} selected={day.date} onSelect={setSelected} />
          <DayView day={day} week={w} />
        </>
      ) : (
        <WeekTable week={w} />
      )}

      {w.suspended.length > 0 && (
        <Section title="Fora do treino agora">
          <SuspendedList items={w.suspended} />
        </Section>
      )}
    </>
  )
}

function DayView({ day, week }: { day: WeekDay; week: WeekT }) {
  const base = useBase()
  const label = day.is_today ? 'Hoje' : WEEKDAYS_TITLE[day.weekday]
  return (
    <Section
      title={
        <>
          {label} <span className="faint">· {fmtDayLong(day.date).split(', ')[1]}</span>
        </>
      }
      action={day.items.length ? <Pill tone={day.status === 'done' || day.status === 'done_home' ? 'green' : day.status === 'partial' ? 'yellow' : 'neutral'}>{dayStatusText(day)}</Pill> : undefined}
    >
      {day.items.length === 0 ? (
        <Empty icon={<Eye size={24} />} title="Dia de descanso" text="Nada previsto na ficha para este dia." />
      ) : (
        <>
          {day.focus && <p className="day-focus">{day.focus}</p>}
          {day.note && <p className="muted">{day.note}</p>}
          {day.override?.kind === 'moved' && day.override.moved_to && <p className="muted">Movido para {fmtDayLong(day.override.moved_to)}.</p>}
          {day.override?.kind === 'home' && <p className="muted">Treino em casa neste dia.</p>}
          {day.cardio && (
            <div className="cardio-line">
              <Bike size={18} aria-hidden />
              <span>
                {day.cardio.name}: <strong>{fmtNum(day.cardio.done_min, 0)} min</strong>
                {day.cardio.target_min ? ` de ${fmtNum(day.cardio.target_min, 0)}${day.cardio.target_max ? `–${fmtNum(day.cardio.target_max, 0)}` : ''} min` : ''}
                {day.cardio.warmup_min ? ` · aquecimento de ${fmtNum(day.cardio.warmup_min, 0)} min` : ''}
              </span>
            </div>
          )}
          <div className="stack">
            {day.items.map((it) => (
              <ExerciseCard
                key={it.id}
                variant={it.variant}
                dose={it.dose}
                decision={it.decision}
                optional={it.optional}
                setsDone={it.progress.sets_done}
                minutesDone={it.progress.minutes_done}
                note={it.notes}
                done={
                  it.dose.kind === 'duration'
                    ? it.progress.minutes_done * 60 >= (it.dose.duration_min_s ?? Infinity)
                    : it.progress.sets_done > 0 && it.progress.sets_done >= (it.dose.sets_max ?? it.dose.sets_min ?? Infinity)
                }
              />
            ))}
          </div>
          {day.sessions.length > 0 && (
            <div className="list">
              {day.sessions.map((s) => (
                <Link key={s.id} className="row" to={`${base}/historico/${s.id}`} viewTransition>
                  <span className="row-text">
                    <span className="row-title">Treino registrado</span>
                    <span className="row-sub">{s.status === 'open' ? 'em andamento' : s.status === 'finished' ? 'concluído' : 'interrompido'}</span>
                  </span>
                  <ChevronRight className="row-chevron" size={18} aria-hidden />
                </Link>
              ))}
            </div>
          )}
          {week.draft_preview && <p className="faint">Prévia do rascunho da ficha.</p>}
        </>
      )}
    </Section>
  )
}

/** Tabela semanal: todos os dias, exercícios, séries × repetições, descanso e estado (forma + cor). */
function WeekTable({ week }: { week: WeekT }) {
  const base = useBase()
  const trainingDays = useMemo(() => week.days, [week])
  return (
    <div className="wtable" role="table" aria-label="Tabela semanal de treino">
      <StateLegend />
      {trainingDays.map((d) => (
        <div key={d.date} className={`wtable-day ${d.is_today ? 'is-today' : ''}`} role="rowgroup">
          <div className="wtable-head" role="row">
            <span className="wtable-wd" role="rowheader">
              {WEEKDAYS_SHORT[d.weekday]}
              <small>{fmtDayShort(d.date)}</small>
            </span>
            <span className="wtable-focus">{d.items.length ? d.focus || 'Treino' : 'Descanso'}</span>
            {d.is_today && <Pill tone="brand">Hoje</Pill>}
            {!d.is_today && d.items.length > 0 && d.status !== 'planned' && <Pill tone={d.status === 'done' || d.status === 'done_home' ? 'green' : d.status === 'partial' ? 'yellow' : 'neutral'}>{dayStatusText(d).replace('treino ', '')}</Pill>}
          </div>
          {d.items.map((it) => (
            <Link key={it.id} className="wtable-row" role="row" to={`${base}/exercicio/${it.variant.id}`} viewTransition aria-label={`${it.variant.name}: ${it.dose.text}${it.dose.rest_text ? `, descanso ${it.dose.rest_text}` : ''}. ${it.decision.label}`}>
              <StateDot state={it.decision.state} />
              <span className="name">
                {it.variant.name}
                {it.optional && <em className="opt"> · opcional</em>}
              </span>
              <span className="dose">{it.dose.text}</span>
              <span className="rest">
                {it.dose.rest_text && (
                  <>
                    <Timer size={12} aria-hidden /> {it.dose.rest_text}
                  </>
                )}
              </span>
            </Link>
          ))}
        </div>
      ))}
    </div>
  )
}
