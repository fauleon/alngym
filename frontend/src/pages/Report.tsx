import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { useAccess, useReport } from '../api/hooks'
import type { ReportBest } from '../api/types'
import { AppBar, ErrorBlock, IconButton, LoadingBlock, Page, Segmented } from '../components/ui'
import { LineChart } from '../components/charts'
import { Logo } from '../components/Logo'
import { addDays, fmtDate, fmtDateTime, fmtDayShort, fmtKg, fmtNum, pluralWord, REGION_LABELS, todayIn } from '../lib/format'
import { useBase } from '../state/patient'

const CLEARANCE_STATUS: Record<string, string> = { active: 'Liberado', pending: 'Aguardando liberação', revoked: 'Revogado' }
const REVIEW_KIND: Record<string, string> = {
  pain_during: 'Piora durante o exercício',
  next_day_worse: 'Piora no dia seguinte',
  dose_above: 'Carga acima do limite',
  clearance_request: 'Pedido de liberação',
  progression: 'Progressão',
  equipment: 'Equipamento',
  other: 'Outro',
}

function best(b: ReportBest) {
  const parts = [`${b.sets} ${b.sets === 1 ? 'série' : 'séries'}`]
  if (b.max_load_kg) parts.push(fmtKg(b.max_load_kg))
  if (b.max_reps) parts.push(`${b.max_reps} reps`)
  return parts.join(' · ')
}

export default function Report() {
  const access = useAccess()
  const base = useBase()
  const tz = access.data?.patient.timezone
  const today = tz ? todayIn(tz) : ''
  const [range, setRange] = useState<'30' | '60' | '90'>('30')
  const from = today ? addDays(today, -(Number(range) - 1)) : undefined
  const q = useReport(from, today || undefined)
  const r = q.data

  useEffect(() => {
    document.title = 'Relatório · ALN Gym'
  }, [])

  const painRegions = r ? Object.keys(r.symptoms.pain_series).filter((k) => r.symptoms.pain_series[k].some((p) => p.pain !== null)) : []
  const slots = [1, 2, 3] as const

  return (
    <>
      <AppBar
        title="Relatório"
        subtitle="Para levar à consulta"
        back={base || '/perfil'}
        actions={
          <IconButton label="Imprimir ou salvar em PDF" onClick={() => window.print()}>
            <Printer size={20} aria-hidden />
          </IconButton>
        }
      />
      <Page className="report-page">
        <div className="no-print report-controls">
          <Segmented
            label="Período do relatório"
            value={range}
            onChange={setRange}
            options={[
              { value: '30', label: '30 dias' },
              { value: '60', label: '60 dias' },
              { value: '90', label: '90 dias' },
            ]}
          />
          <p className="small faint">No iPhone: toque em imprimir, depois em Compartilhar para salvar o PDF ou enviar.</p>
        </div>

        {q.isPending && <LoadingBlock rows={6} />}
        {q.isError && <ErrorBlock error={q.error} retry={() => void q.refetch()} />}
        {r && (
          <article className="report">
            <header className="report-head">
              <Logo size={40} />
              <div>
                <h1>Relatório de acompanhamento</h1>
                <p>
                  <strong>{r.patient.name}</strong> · {fmtDate(r.from)} a {fmtDate(r.to)}
                </p>
                <p className="small faint">
                  Regiões acompanhadas: {r.patient.regions.map((x) => REGION_LABELS[x] ?? x).join(', ') || '—'} · gerado em {fmtDateTime(r.generated_at)} por {r.generated_by}
                </p>
              </div>
            </header>

            <section className="report-sec">
              <h2>Treino</h2>
              <div className="report-kpis">
                <div>
                  <strong>{r.training.trained_days}</strong>
                  <span>de {r.training.planned_days} {pluralWord(r.training.planned_days, 'dia planejado', 'dias planejados')}</span>
                </div>
                <div>
                  <strong>{r.training.sessions}</strong>
                  <span>
                    {pluralWord(r.training.sessions, 'sessão', 'sessões')} ({r.training.finished} {pluralWord(r.training.finished, 'concluída', 'concluídas')}, {r.training.interrupted}{' '}
                    {pluralWord(r.training.interrupted, 'interrompida', 'interrompidas')})
                  </span>
                </div>
                <div>
                  <strong>{fmtNum(r.training.cardio_min, 0)}</strong>
                  <span>min de cardio</span>
                </div>
                <div>
                  <strong>{r.training.total_sets}</strong>
                  <span>{pluralWord(r.training.total_sets, 'série', 'séries')}</span>
                </div>
              </div>
              {r.training.exercises.length > 0 && (
                <table className="report-table">
                  <thead>
                    <tr>
                      <th scope="col">Exercício</th>
                      <th scope="col" className="num">
                        Sessões
                      </th>
                      <th scope="col">Primeira</th>
                      <th scope="col">Última</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.training.exercises.map((e) => (
                      <tr key={e.variant_id}>
                        <th scope="row">{e.name}</th>
                        <td className="num">{e.sessions}</td>
                        <td>
                          {fmtDayShort(e.first.date)}: {best(e.first)}
                        </td>
                        <td>
                          {fmtDayShort(e.last.date)}: {best(e.last)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {r.training.pain_stops.length > 0 && (
                <>
                  <h3>Exercícios interrompidos por dor</h3>
                  <ul>
                    {r.training.pain_stops.map((p, i) => (
                      <li key={i}>
                        {fmtDate(p.date)} · {p.name}
                        {p.note ? ` — ${p.note}` : ''}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="report-sec">
              <h2>Sintomas</h2>
              <p>
                {r.symptoms.checkins} {pluralWord(r.symptoms.checkins, 'registro', 'registros')} no período · {r.symptoms.worse_reports} com piora relatada.
              </p>
              {painRegions.length > 0 && (
                <LineChart
                  title="Dor de 0 a 10"
                  yMin={0}
                  yMax={10}
                  digits={0}
                  height={170}
                  formatX={fmtDayShort}
                  xLabels={r.symptoms.pain_series[painRegions[0]].map((p) => p.date)}
                  series={painRegions.slice(0, 3).map((k, i) => ({
                    id: k,
                    name: REGION_LABELS[k] ?? k,
                    slot: slots[i],
                    points: r.symptoms.pain_series[k].map((p) => ({ x: p.date, y: p.pain })),
                  }))}
                  endName
                />
              )}
            </section>

            <section className="report-sec">
              <h2>Liberações, restrições e pausas</h2>
              {r.clinical.restrictions.length > 0 && (
                <>
                  <h3>Restrições vigentes</h3>
                  <ul>
                    {r.clinical.restrictions.map((x, i) => (
                      <li key={i}>
                        <strong>{x.label}</strong> — {x.reason} <span className="faint">({x.source})</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {r.clinical.clearances.length > 0 && (
                <table className="report-table">
                  <thead>
                    <tr>
                      <th scope="col">Exercício</th>
                      <th scope="col">Situação</th>
                      <th scope="col">Condições</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.clinical.clearances.map((c, i) => (
                      <tr key={i}>
                        <th scope="row">{c.name}</th>
                        <td>
                          {CLEARANCE_STATUS[c.status] ?? c.status}
                          <span className="block faint small">{c.source}</span>
                        </td>
                        <td>
                          {c.conditions}
                          {c.valid_until ? <span className="block faint small">até {fmtDate(c.valid_until)}</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {r.clinical.holds.length > 0 && (
                <>
                  <h3>Pausas por sinais de alerta</h3>
                  <ul>
                    {r.clinical.holds.map((h, i) => (
                      <li key={i}>
                        {fmtDateTime(h.created_at)} — {h.reasons.join('; ')} · {h.status === 'active' ? 'ativa' : `liberada em ${fmtDate(h.released_at)} por ${h.evaluator_name ?? '—'}`}
                        {h.note ? ` (${h.note})` : ''}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {r.clinical.reviews.length > 0 && (
                <>
                  <h3>Pedidos e revisões</h3>
                  <ul>
                    {r.clinical.reviews.map((v, i) => (
                      <li key={i}>
                        {fmtDate(v.created_at)} · {REVIEW_KIND[v.kind] ?? v.kind}: {v.message} — <em>{v.status === 'open' ? 'em aberto' : v.resolution ?? v.status}</em>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            {(Object.keys(r.body).length > 0 || r.function.length > 0) && (
              <section className="report-sec">
                <h2>Corpo e função</h2>
                {Object.keys(r.body).length > 0 && (
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th scope="col">Medida</th>
                        <th scope="col">Início</th>
                        <th scope="col">Último</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(r.body).map(([k, b]) => (
                        <tr key={k}>
                          <th scope="row">{b.label}</th>
                          <td>
                            {fmtNum(b.first.value)} {b.unit} <span className="faint small">({fmtDayShort(b.first.date)})</span>
                          </td>
                          <td>
                            {fmtNum(b.last.value)} {b.unit} <span className="faint small">({fmtDayShort(b.last.date)})</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {r.function.length > 0 && (
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th scope="col">Atividade (0 a 10)</th>
                        <th scope="col" className="num">
                          Primeira nota
                        </th>
                        <th scope="col" className="num">
                          Última nota
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.function.map((f) => {
                        const vals = f.scores.filter((s) => s.score !== null)
                        return (
                          <tr key={f.name}>
                            <th scope="row">{f.name}</th>
                            <td className="num">{vals[0]?.score ?? '—'}</td>
                            <td className="num">{vals[vals.length - 1]?.score ?? '—'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            )}

            {r.nutrition.averages.days_logged > 0 && (
              <section className="report-sec">
                <h2>Alimentação</h2>
                <p>
                  {r.nutrition.averages.days_logged} {pluralWord(r.nutrition.averages.days_logged, 'dia', 'dias')} com registro. Média diária: {fmtNum(r.nutrition.averages.kcal, 0)} kcal · proteína {fmtNum(r.nutrition.averages.protein, 0)} g · carboidratos{' '}
                  {fmtNum(r.nutrition.averages.carbs, 0)} g · gorduras {fmtNum(r.nutrition.averages.fat, 0)} g · água {fmtNum(r.nutrition.averages.water_ml, 0)} ml.
                </p>
                {r.nutrition.target && <p className="small faint">{targetLine(r.nutrition.target)}</p>}
              </section>
            )}

            {r.upcoming.length > 0 && (
              <section className="report-sec">
                <h2>Próximas consultas</h2>
                <ul>
                  {r.upcoming.map((a) => (
                    <li key={a.id}>
                      {fmtDateTime(a.starts_at)} · {a.professional ? `${a.professional.name} (${a.professional.specialty_label})` : 'Consulta'}
                      {a.reason ? ` — ${a.reason}` : ''}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <footer className="report-foot small faint">
              Informações marcadas “Relatada por você” foram registradas pelo próprio paciente. Este relatório organiza registros do app e não substitui avaliação profissional.
            </footer>
          </article>
        )}
      </Page>
    </>
  )
}

/** Só as metas definidas: sem "— kcal" quando a nutricionista ainda não passou calorias. */
function targetLine(t: { kcal: number | null; protein_g: number | null; water_ml: number | null; source_label: string }) {
  const parts = [
    t.kcal != null ? `${fmtNum(t.kcal, 0)} kcal` : null,
    t.protein_g != null ? `${fmtNum(t.protein_g, 0)} g de proteína` : null,
    t.water_ml != null ? `${fmtNum(t.water_ml, 0)} ml de água` : null,
  ].filter(Boolean)
  return `Meta: ${parts.length ? parts.join(' · ') : 'nenhuma definida'} (${t.source_label})`
}
