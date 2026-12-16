import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Dumbbell, ExternalLink, MapPin, Plus, Star, Trash } from 'lucide-react'
import { del, put, useAccess, useGyms, usePatientMutation, useVisits, useWellhub } from '../api/hooks'
import { errorMessage } from '../api/client'
import type { Gym } from '../api/types'
import { AppBar, Button, ConfirmSheet, Empty, ErrorBlock, IconButton, LoadingBlock, Page, Pill, Section, Sheet } from '../components/ui'
import { ColumnChart } from '../components/charts'
import { GymFormSheet, VisitSheet, WellhubSheet } from './gyms/GymSheets'
import { addMonths, fmtDayLong, fmtDayShort, fmtMoney, fmtMonth, fmtRelativeDay, monthKey, MONTHS_SHORT, todayIn, VIA_LABELS } from '../lib/format'
import { haptic } from '../lib/device'
import { useToast } from '../state/toast'

const WD = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']

function monthCells(month: string) {
  const [y, m] = month.split('-').map(Number)
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const days = new Date(y, m, 0).getDate()
  const cells: (string | null)[] = Array.from({ length: lead }, () => null)
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`)
  while (cells.length % 7) cells.push(null)
  return cells
}

export default function Gyms() {
  const access = useAccess()
  const toast = useToast()
  const tz = access.data?.patient.timezone
  const today = tz ? todayIn(tz) : ''
  const gymsQ = useGyms()
  const wellhub = useWellhub()
  const [month, setMonth] = useState<string | null>(null)
  const m = month ?? (today ? monthKey(today) : '')
  const visits = useVisits(m)
  const [selDay, setSelDay] = useState<string | null>(null)
  const [sheet, setSheet] = useState<null | 'add' | 'visit' | 'switch' | 'wellhub'>(null)
  const [removeVisit, setRemoveVisit] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Academias · ALN Gym'
  }, [])

  const setCurrent = usePatientMutation((base, gym_id: string | null) => put(`${base}/current-gym`, { gym_id }), {
    onSuccess: () => {
      haptic('success')
      setSheet(null)
    },
  })
  const delVisit = usePatientMutation((base, id: string) => del(`${base}/visits/${id}`), {
    onSuccess: () => {
      setRemoveVisit(null)
      toast('Visita removida.', 'info')
    },
  })

  const gyms = useMemo(() => {
    const list = [...(gymsQ.data?.gyms ?? [])].filter((g) => !g.archived)
    return list.sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.stats.last_visit ?? '').localeCompare(a.stats.last_visit ?? '') || a.name.localeCompare(b.name))
  }, [gymsQ.data])
  const current = gyms.find((g) => g.id === gymsQ.data?.current_gym_id) ?? null
  const gymName = (id: string) => gyms.find((g) => g.id === id)?.name ?? gymsQ.data?.gyms.find((g) => g.id === id)?.name ?? 'Academia'

  if (gymsQ.isPending || !today)
    return (
      <>
        <AppBar title="Academias" />
        <Page>
          <LoadingBlock rows={4} />
        </Page>
      </>
    )
  if (gymsQ.isError)
    return (
      <>
        <AppBar title="Academias" />
        <Page>
          <ErrorBlock error={gymsQ.error} retry={() => void gymsQ.refetch()} />
        </Page>
      </>
    )

  const v = visits.data
  const dayVisits = selDay && v ? v.visits.filter((x) => x.local_date === selDay) : []
  const maxPer = Math.max(1, ...(v?.per_gym.map((p) => p.count) ?? [1]))
  const wh = wellhub.data
  const whMonths = wh?.stats ? [...wh.stats.months].reverse() : []

  return (
    <>
      <AppBar
        title="Academias"
        subtitle="Onde você treina"
        actions={
          <IconButton label="Adicionar academia" onClick={() => setSheet('add')}>
            <Plus size={22} aria-hidden />
          </IconButton>
        }
      />
      <Page>
        {gyms.length === 0 ? (
          <Empty
            icon={<Dumbbell size={30} aria-hidden />}
            title="Cadastre sua academia"
            text="Com a academia cadastrada, cada treino conta visita, e os ajustes de aparelho (banco, pino, carga) ficam salvos por academia."
            action={
              <Button icon={<Plus size={18} aria-hidden />} onClick={() => setSheet('add')}>
                Adicionar academia
              </Button>
            }
          />
        ) : (
          <div className="gym-current">
            <span className="gym-current-label">Academia atual</span>
            <strong className="gym-current-name">{current?.name ?? 'Nenhuma selecionada'}</strong>
            {current?.address && <span className="small">{current.address}</span>}
            <div className="row-wrap">
              <Button variant="dark" size="sm" onClick={() => setSheet('visit')}>
                Registrar visita
              </Button>
              <Button variant="ghost" size="sm" className="on-dark" onClick={() => setSheet('switch')}>
                Trocar
              </Button>
            </div>
          </div>
        )}

        {gyms.length > 0 && (
          <Section title="Visitas">
            <div className="card">
              <div className="month-nav">
                <IconButton label="Mês anterior" onClick={() => setMonth(addMonths(m, -1))}>
                  <ChevronLeft size={20} aria-hidden />
                </IconButton>
                <strong aria-live="polite">{fmtMonth(m)}</strong>
                <IconButton label="Próximo mês" disabled={m >= monthKey(today)} onClick={() => setMonth(addMonths(m, 1))}>
                  <ChevronRight size={20} aria-hidden />
                </IconButton>
              </div>
              <div className="cal" role="grid" aria-label={`Visitas em ${fmtMonth(m)}`}>
                {WD.map((w) => (
                  <span key={w} className="cal-wd" role="columnheader">
                    {w}
                  </span>
                ))}
                {monthCells(m).map((d, i) => {
                  if (!d) return <span key={`e${i}`} className="cal-cell is-empty" aria-hidden />
                  const ids = v?.days[d] ?? []
                  const n = ids.length
                  return (
                    <button
                      key={d}
                      type="button"
                      role="gridcell"
                      className={`cal-cell ${n ? 'has-visit' : ''} ${d === today ? 'is-today' : ''} ${d === selDay ? 'is-sel' : ''}`}
                      aria-label={`${fmtDayLong(d)}${d === today ? ' (hoje)' : ''}: ${n ? `${n} ${n === 1 ? 'visita' : 'visitas'}` : 'sem visita'}`}
                      disabled={d > today}
                      onClick={() => setSelDay(d === selDay ? null : d)}
                    >
                      {Number(d.slice(8))}
                      {n > 1 && <span className="cal-n">{n}</span>}
                    </button>
                  )
                })}
              </div>
              {v && (
                <p className="small">
                  <strong>{v.active_days}</strong> {v.active_days === 1 ? 'dia' : 'dias'} de academia · {v.total} {v.total === 1 ? 'visita' : 'visitas'}
                </p>
              )}
              {selDay && (
                <div className="day-visits">
                  <strong className="small">{fmtRelativeDay(selDay, today)} · {fmtDayShort(selDay)}</strong>
                  {dayVisits.length === 0 && <p className="small faint">Sem visitas neste dia.</p>}
                  {dayVisits.map((x) => (
                    <div key={x.id} className="row">
                      <span className="row-text">
                        <span className="row-title">{x.gym_name ?? gymName(x.gym_id)}</span>
                        <span className="row-sub">{VIA_LABELS[x.via] ?? x.via}</span>
                      </span>
                      <IconButton label="Remover visita" onClick={() => setRemoveVisit(x.id)}>
                        <Trash size={16} aria-hidden />
                      </IconButton>
                    </div>
                  ))}
                </div>
              )}
              {v && v.per_gym.length > 1 && (
                <div className="share-list" aria-label="Visitas por academia no mês">
                  {v.per_gym.map((p) => (
                    <div key={p.gym_id} className="share-row">
                      <span className="share-name">{p.name}</span>
                      <span className="share-track">
                        <span style={{ width: `${(p.count / maxPer) * 100}%` }} />
                      </span>
                      <span className="share-n">{p.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Section>
        )}

        {gyms.length > 0 && (
          <Section title="Suas academias">
            <div className="list">
              {gyms.map((g) => (
                <GymRow key={g.id} g={g} current={g.id === current?.id} />
              ))}
            </div>
          </Section>
        )}

        <Section title="Wellhub" action={<Pill>opcional</Pill>}>
          {!wh ? (
            <LoadingBlock rows={1} />
          ) : !wh.settings.enabled ? (
            <div className="card wellhub-card">
              <p>
                Usa Wellhub (antigo Gympass)? Registre seu plano para ver quanto sai cada visita e marcar as academias que aceitam.
              </p>
              <Button variant="secondary" onClick={() => setSheet('wellhub')}>
                Configurar Wellhub
              </Button>
            </div>
          ) : (
            <div className="card wellhub-card">
              <div className="row-between">
                <span>
                  <strong>{wh.settings.plan ? `Plano ${wh.settings.plan}` : 'Wellhub ativa'}</strong>
                  <span className="small faint block">
                    {wh.settings.company_paid ? 'Pago pela empresa' : wh.settings.monthly_price ? `${fmtMoney(wh.settings.monthly_price)}/mês` : 'Valor não informado'}
                    {wh.settings.billing_day ? ` · cobra dia ${wh.settings.billing_day}` : ''}
                  </span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setSheet('wellhub')}>
                  Editar
                </Button>
              </div>
              {wh.stats && (
                <div className="stat-row">
                  <div className="stat">
                    <span className="stat-label">Visitas Wellhub no mês</span>
                    <span className="stat-value">{wh.stats.current.visits}</span>
                  </div>
                  <div className="stat">
                    <span className="stat-label">Academias usadas</span>
                    <span className="stat-value">{wh.stats.current.gyms}</span>
                  </div>
                  <div className="stat">
                    <span className="stat-label">Por visita</span>
                    <span className="stat-value">{wh.stats.current.cost_per_visit !== null ? fmtMoney(wh.stats.current.cost_per_visit) : '—'}</span>
                  </div>
                </div>
              )}
              {whMonths.length > 1 && whMonths.some((x) => x.visits > 0) && (
                <ColumnChart
                  title="Visitas pela Wellhub por mês"
                  height={140}
                  unit="visitas"
                  data={whMonths.map((x) => ({ x: x.month, label: MONTHS_SHORT[Number(x.month.slice(5, 7)) - 1], value: x.visits, note: x.cost_per_visit !== null ? `${fmtMoney(x.cost_per_visit)} por visita` : undefined }))}
                />
              )}
              <p className="small faint">{wh.integration.note}</p>
              <div className="row-wrap">
                <a className="btn btn-secondary btn-sm" href={wh.integration.app_store_url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={16} aria-hidden /> <span className="btn-label">App Wellhub</span>
                </a>
                <a className="btn btn-ghost btn-sm" href={wh.integration.website_url} target="_blank" rel="noopener noreferrer">
                  <span className="btn-label">Site</span>
                </a>
              </div>
            </div>
          )}
        </Section>
      </Page>

      <GymFormSheet open={sheet === 'add'} onClose={() => setSheet(null)} known={gymsQ.data?.gyms ?? []} plans={wh?.plans ?? []} />
      <VisitSheet open={sheet === 'visit'} onClose={() => setSheet(null)} gyms={gyms} gymId={current?.id ?? null} today={today} wellhub={wh} />
      {wh && <WellhubSheet open={sheet === 'wellhub'} onClose={() => setSheet(null)} info={wh} />}
      <Sheet open={sheet === 'switch'} onClose={() => setSheet(null)} title="Academia atual">
        <p className="small">Os ajustes de aparelho e as visitas automáticas dos treinos usam a academia atual.</p>
        <div className="list">
          {gyms.map((g) => (
            <button key={g.id} type="button" className={`row ${g.id === current?.id ? 'is-on' : ''}`} aria-pressed={g.id === current?.id} onClick={() => setCurrent.mutate(g.id, { onError: (e) => toast(errorMessage(e), 'error') })}>
              <span className="row-text">
                <span className="row-title">{g.name}</span>
                {g.address && <span className="row-sub">{g.address}</span>}
              </span>
            </button>
          ))}
        </div>
      </Sheet>
      <ConfirmSheet
        open={!!removeVisit}
        onClose={() => setRemoveVisit(null)}
        title="Remover visita?"
        confirmLabel="Remover"
        danger
        loading={delVisit.isPending}
        onConfirm={() => removeVisit && delVisit.mutate(removeVisit, { onError: (e) => toast(errorMessage(e), 'error') })}
      />
    </>
  )
}

function GymRow({ g, current }: { g: Gym; current: boolean }) {
  return (
    <Link to={`/academias/${g.id}`} viewTransition className="row gym-row" onClick={() => haptic('tap')}>
      <span className="row-icon">{g.favorite ? <Star size={18} aria-label="Favorita" fill="currentColor" /> : <MapPin size={18} aria-hidden />}</span>
      <span className="row-text">
        <span className="row-title">
          {g.name} {current && <Pill tone="brand">atual</Pill>} {g.wellhub && <Pill>Wellhub{g.wellhub_tier ? ` ${g.wellhub_tier}` : ''}</Pill>}
        </span>
        <span className="row-sub">
          {g.stats.month ? `${g.stats.month} no mês` : 'Sem visitas no mês'}
          {g.stats.last_visit ? ` · última em ${fmtDayShort(g.stats.last_visit)}` : ''}
          {g.city ? ` · ${g.city}` : ''}
        </span>
      </span>
      <ChevronRight className="row-chevron" size={18} aria-hidden />
    </Link>
  )
}

