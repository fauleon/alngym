import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { CalendarCheck, ChevronRight, Droplet, MapPin, Moon, OctagonAlert, Play, Plus, ShieldCheck, Stethoscope, Sunrise } from 'lucide-react'
import { ApiError, errorMessage } from '../api/client'
import { post, useAppointments, useGyms, useNutritionDay, usePatientMutation, useWeek } from '../api/hooks'
import type { Session, WeekDay } from '../api/types'
import { Avatar, Button, ErrorBlock, Section, Skeleton } from '../components/ui'
import { CountChips, ExerciseCard, SuspendedList, WeekStrip } from '../components/training'
import { Ring } from '../components/charts'
import { CheckinSheet } from '../components/CheckinSheet'
import { NordicMark } from '../components/NordicMark'
import { useAuth } from '../state/auth'
import { useToast } from '../state/toast'
import { openUrgent } from '../state/urgent'
import { fmtDayLong, fmtNum, fmtTime, fmtDayShort, greeting, parseDay, pluralWord, WEEKDAYS } from '../lib/format'
import { haptic, unlockAudio, uuid } from '../lib/device'

function dayProgress(day: WeekDay | undefined) {
  if (!day) return { done: 0, total: 0 }
  const items = day.items.filter((i) => !i.optional)
  const done = items.filter((i) => {
    const target = i.dose.sets_max ?? i.dose.sets_min ?? 0
    if (i.dose.kind === 'duration') return i.progress.minutes_done * 60 >= (i.dose.duration_min_s ?? 1)
    return target > 0 ? i.progress.sets_done >= target : i.progress.sets_done > 0
  }).length
  return { done, total: items.length }
}

export default function Today() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const week = useWeek()
  const w = week.data
  const today = w?.today
  const water = useNutritionDay(today ?? '')
  const gyms = useGyms()
  const appts = useAppointments('upcoming')
  const [checkin, setCheckin] = useState<null | { moment: 'pre_session' | 'next_day' | 'anytime'; sessionId?: string; title?: string; thenStart?: boolean }>(null)

  useEffect(() => {
    document.title = 'Hoje · ALN Gym'
  }, [])

  const day = w?.days.find((d) => d.is_today)
  const prog = dayProgress(day)
  const currentGym = gyms.data?.gyms.find((g) => g.id === gyms.data?.current_gym_id) ?? null
  const startable = day?.items.some((i) => i.decision.state === 'green') ?? false
  const pendingGuide = useMemo(
    () => new Set((w?.days ?? []).flatMap((d) => d.items.filter((i) => i.decision.reason_code === 'CLEARANCE_PENDING').map((i) => i.variant.id))).size,
    [w],
  )
  const finishedToday = day?.sessions.some((s) => s.status !== 'open') ?? false
  const open = w?.open_session && w.open_session.status === 'open' ? w.open_session : null

  const start = usePatientMutation((base, v: { gym_id: string | null }) => post<Session>(`${base}/sessions`, { client_key: uuid(), gym_id: v.gym_id }), {
    onSuccess: (s) => navigate(`/treino/${s.id}`, { viewTransition: true }),
  })

  const doStart = () => {
    unlockAudio()
    if (!w) return
    if (!w.checked_in_today) {
      setCheckin({ moment: 'pre_session', thenStart: true })
      return
    }
    start.mutate(
      { gym_id: currentGym?.id ?? null },
      {
        onError: (e) => {
          if (e instanceof ApiError) {
            if (e.code === 'CHECKIN_REQUIRED') return setCheckin({ moment: 'pre_session', thenStart: true })
            if (e.code === 'SAFETY_HOLD') return openUrgent(((e.data.hold as { reasons?: string[] } | undefined)?.reasons ?? []) as string[])
          }
          haptic('error')
          toast(errorMessage(e), 'error')
        },
      },
    )
  }

  const addWater = usePatientMutation((base, ml: number) => post(`${base}/water`, { client_uuid: uuid(), ml, local_date: today }), {
    onSuccess: () => {
      haptic('success')
      toast('+250 ml de água', 'success')
    },
  })

  const firstName = (user?.display_name ?? '').split(' ')[0]
  const nextAppt = appts.data?.[0]
  const weekDone = w?.days.filter((d) => d.items.length && (d.status === 'done' || d.status === 'partial')).length ?? 0
  const weekPlanned = w?.days.filter((d) => d.items.length).length ?? 0
  const waterTarget = water.data?.target?.water_ml ?? null
  const waterMl = water.data?.water_ml ?? 0

  return (
    <>
      <div className="hero hero-standalone">
        <NordicMark />
        <div className="training-signature"><span /> ALN GYM <span className="signature-divider">/</span> FORÇA COM PROPÓSITO</div>
        <div className="hero-top">
          <div>
            <p className="hero-kicker">{today ? fmtDayLong(today) : ' '}</p>
            <h1 className="hero-title">
              {greeting()}
              {firstName ? `, ${firstName}` : ''}
            </h1>
          </div>
          <Link to="/perfil" aria-label="Perfil" viewTransition>
            <Avatar name={user?.display_name ?? '?'} size={44} tone="light" />
          </Link>
        </div>

        {week.isPending ? (
          <div className="today-card">
            <Skeleton h={76} r={18} className="sk-dark" />
            <Skeleton h={58} r={18} className="sk-dark" />
          </div>
        ) : w?.hold ? (
          <div className="hold-banner" role="alert">
            <div className="row-wrap">
              <OctagonAlert size={22} aria-hidden />
              <strong>Treino pausado por sintomas</strong>
            </div>
            <p>{w.hold.instruction}</p>
            <p className="small">A pausa vale em todos os aparelhos até um profissional avaliar e registrar a liberação.</p>
            <Button variant="secondary" className="btn-hero" onClick={() => openUrgent(w.hold?.reasons ?? [])}>
              Ver orientação
            </Button>
          </div>
        ) : (
          <div className="today-card">
            <div className="today-top">
              {day && day.items.length > 0 ? (
                <Ring value={prog.done} max={prog.total || 1} label={`${prog.done} de ${prog.total} exercícios concluídos`}>
                  <span className="ring-num">
                    {prog.done}/{prog.total}
                  </span>
                  <span className="ring-cap">feitos</span>
                </Ring>
              ) : (
                <span className="today-rest-icon" aria-hidden>
                  <Moon size={30} />
                </span>
              )}
              <div className="grow">
                <p className="hero-kicker">{day?.items.length ? 'Treino de hoje' : 'Hoje'}</p>
                <p className="today-focus">{day?.items.length ? day.focus || `Treino de ${WEEKDAYS[day.weekday]}` : 'Dia de descanso'}</p>
                {day && day.items.length > 0 && <CountChips counts={day.counts} dark />}
              </div>
            </div>
            {open ? (
              <Button className="btn-hero" size="xl" block icon={<Play size={22} aria-hidden />} onClick={() => navigate(`/treino/${open.id}`, { viewTransition: true })}>
                Continuar treino
              </Button>
            ) : day && day.items.length > 0 ? (
              finishedToday ? (
                <div className="stack-sm">
                  <p className="today-done">
                    <CalendarCheck size={18} aria-hidden /> Treino de hoje registrado.
                  </p>
                  <Button className="btn-hero-ghost" variant="outline" block onClick={() => navigate(`/historico/${day.sessions[day.sessions.length - 1].id}`)}>
                    Ver resumo
                  </Button>
                </div>
              ) : startable ? (
                <>
                  <Button className="btn-hero" size="xl" block loading={start.isPending} icon={<Play size={22} aria-hidden />} onClick={doStart}>
                    {w?.checked_in_today ? 'Começar treino' : 'Responder e começar'}
                  </Button>
                  <p className="today-gym">
                    <MapPin size={14} aria-hidden />
                    {currentGym ? currentGym.name : 'Sem academia selecionada'} ·{' '}
                    <Link to="/academias" viewTransition>
                      {currentGym ? 'trocar' : 'escolher'}
                    </Link>
                  </p>
                </>
              ) : (
                <p className="today-done">Nenhum exercício de hoje pode ser iniciado agora. Veja os motivos abaixo.</p>
              )
            ) : (
              <Button className="btn-hero-ghost" variant="outline" block onClick={() => setCheckin({ moment: 'anytime' })}>
                Registrar como estou
              </Button>
            )}
          </div>
        )}
      </div>

      <main className="page dashboard-page">
        {week.isError && <ErrorBlock error={week.error} retry={() => void week.refetch()} />}

        {w?.feedback_pending.map((f) => (
          <button
            key={f.session_id}
            type="button"
            className="feedback-card"
            onClick={() => setCheckin({ moment: 'next_day', sessionId: f.session_id, title: `Como você acordou depois do treino de ${WEEKDAYS[(parseDay(f.date).getDay() + 6) % 7]}?` })}
          >
            <span className="tile-icon tile-brand">
              <Sunrise size={20} aria-hidden />
            </span>
            <span className="grow">
              <strong>Como você acordou depois do treino de {WEEKDAYS[(parseDay(f.date).getDay() + 6) % 7]}?</strong>
              <span className="row-sub">Leva 20 segundos e ajusta a progressão.</span>
            </span>
            <ChevronRight size={18} aria-hidden />
          </button>
        ))}

        {pendingGuide > 0 && !w?.hold && (
          <Link to="/perfil/clinico" className="guide-banner" viewTransition>
            <ShieldCheck size={20} aria-hidden />
            <span className="grow">
              <strong>
                {pendingGuide} {pluralWord(pendingGuide, 'exercício aguarda', 'exercícios aguardam')} liberação
              </strong>
              <span className="row-sub">Vieram do guia como “verde se liberado”. Registre a orientação recebida para liberar.</span>
            </span>
            <ChevronRight size={18} aria-hidden />
          </Link>
        )}

        {w && (
          <Section
            title="Sua semana"
            className="dashboard-week"
            action={
              <Link className="section-link" to="/semana" viewTransition>
                Tabela <ChevronRight size={16} aria-hidden />
              </Link>
            }
          >
            <WeekStrip days={w.days} selected={today} onSelect={(d) => navigate(`/semana?dia=${d}`, { viewTransition: true })} />
          </Section>
        )}

        {day && day.items.length > 0 && (
          <Section title="Exercícios de hoje" className="dashboard-exercises">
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
                  done={
                    it.dose.kind === 'duration'
                      ? it.progress.minutes_done * 60 >= (it.dose.duration_min_s ?? Infinity)
                      : it.progress.sets_done > 0 && it.progress.sets_done >= (it.dose.sets_max ?? it.dose.sets_min ?? Infinity)
                  }
                />
              ))}
            </div>
          </Section>
        )}

        {w && w.suspended.length > 0 && (
          <Section title="Fora do treino agora" className="dashboard-suspended">
            <SuspendedList items={w.suspended} />
          </Section>
        )}

        <div className="tiles">
          <div className="tile">
            <div className="tile-head">
              <span className="tile-icon tile-water">
                <Droplet size={17} aria-hidden />
              </span>
              Água
            </div>
            <div className="stat-value">
              {fmtNum(waterMl / 1000, 2)}
              <small>{waterTarget ? ` / ${fmtNum(waterTarget / 1000, 1)} L` : ' L'}</small>
            </div>
            {waterTarget ? (
              <div className="meter-track meter-water" role="progressbar" aria-label="Água do dia" aria-valuemin={0} aria-valuemax={waterTarget} aria-valuenow={waterMl}>
                <span style={{ width: `${Math.min(100, (waterMl / waterTarget) * 100)}%` }} />
              </div>
            ) : null}
            <Button size="sm" variant="secondary" icon={<Plus size={16} aria-hidden />} loading={addWater.isPending} disabled={!today} onClick={() => addWater.mutate(250)}>
              250 ml
            </Button>
          </div>

          <Link className="tile" to="/academias" viewTransition>
            <div className="tile-head">
              <span className="tile-icon tile-brand">
                <MapPin size={17} aria-hidden />
              </span>
              Academia
            </div>
            <div className="tile-main">{currentGym?.name ?? 'Escolher academia'}</div>
            <div className="faint">{currentGym?.stats.month ? `${currentGym.stats.month} idas este mês` : 'Registre suas idas'}</div>
          </Link>

          <Link className="tile" to="/saude?aba=consultas" viewTransition>
            <div className="tile-head">
              <span className="tile-icon tile-green">
                <Stethoscope size={17} aria-hidden />
              </span>
              Próxima consulta
            </div>
            {nextAppt ? (
              <>
                <div className="tile-main">{nextAppt.professional?.name ?? 'Consulta'}</div>
                <div className="faint">
                  {fmtDayShort(nextAppt.starts_at.slice(0, 10))} · {fmtTime(nextAppt.starts_at)}
                </div>
              </>
            ) : (
              <>
                <div className="tile-main">Nenhuma marcada</div>
                <div className="faint">Nutri, médico do esporte, fisio</div>
              </>
            )}
          </Link>

          <Link className="tile" to="/semana?aba=historico" viewTransition>
            <div className="tile-head">
              <span className="tile-icon tile-brand">
                <CalendarCheck size={17} aria-hidden />
              </span>
              Semana
            </div>
            <div className="stat-value">
              {weekDone}
              <small> / {weekPlanned} {pluralWord(weekPlanned, 'dia', 'dias')}</small>
            </div>
            <div className="faint">com treino registrado</div>
          </Link>
        </div>
      </main>

      {checkin && (
        <CheckinSheet
          open
          moment={checkin.moment}
          sessionId={checkin.sessionId}
          title={checkin.title}
          onClose={() => setCheckin(null)}
          onDone={(r) => {
            const thenStart = checkin.thenStart
            if (!r.hold && thenStart && !r.message) {
              setCheckin(null)
              window.setTimeout(() => {
                start.mutate(
                  { gym_id: currentGym?.id ?? null },
                  { onError: (e) => toast(errorMessage(e), 'error') },
                )
              }, 150)
            }
          }}
        />
      )}
    </>
  )
}
