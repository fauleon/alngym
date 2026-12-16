import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { LineChart as LineIcon } from 'lucide-react'
import { useSessions, useVariant } from '../../api/hooks'
import type { SetLog } from '../../api/types'
import { Chip, Empty, ErrorBlock, LoadingBlock, Section } from '../../components/ui'
import { ColumnChart, LineChart, StatTile } from '../../components/charts'
import { fmtDayShort, fmtNum, fmtDate } from '../../lib/format'
import { useBase } from '../../state/patient'

export function setText(s: SetLog): string {
  const side = s.side === 'left' ? ' (esq.)' : s.side === 'right' ? ' (dir.)' : ''
  if (s.duration_s) return `${fmtNum(s.duration_s / 60, 1)} min${side}`
  const parts: string[] = []
  if (s.reps !== null) parts.push(`${s.reps}`)
  if (s.hold_s) parts.push(`${s.hold_s} s`)
  let t = parts.join(' × ')
  if (s.load_kg !== null) t += `${t ? ' × ' : ''}${fmtNum(s.load_kg, 2)} kg`
  return (t || 'registrada') + side
}

export default function Evolution() {
  const base = useBase()
  const sessions = useSessions({ limit: 120 })
  const variants = useMemo(() => {
    const m = new Map<string, { id: string; name: string; count: number }>()
    for (const s of sessions.data ?? [])
      for (const it of s.items)
        if (it.sets > 0) {
          const cur = m.get(it.variant_id)
          m.set(it.variant_id, { id: it.variant_id, name: it.name, count: (cur?.count ?? 0) + 1 })
        }
    return [...m.values()].sort((a, b) => b.count - a.count)
  }, [sessions.data])
  const [vid, setVid] = useState<string | null>(null)
  useEffect(() => {
    if (!vid && variants.length) setVid(variants[0].id)
  }, [variants, vid])

  if (sessions.isPending) return <LoadingBlock rows={3} />
  if (sessions.isError) return <ErrorBlock error={sessions.error} retry={() => void sessions.refetch()} />
  if (!variants.length)
    return <Empty icon={<LineIcon size={24} />} title="Sem dados para comparar ainda" text="A evolução compara sessões da mesma variante de exercício. Registre alguns treinos para ver a curva." />

  return (
    <>
      <div className="chips-scroll" role="group" aria-label="Escolha o exercício">
        {variants.map((v) => (
          <Chip key={v.id} selected={v.id === vid} onClick={() => setVid(v.id)}>
            {v.name}
          </Chip>
        ))}
      </div>
      {vid && <VariantEvolution vid={vid} base={base} />}
    </>
  )
}

function VariantEvolution({ vid, base }: { vid: string; base: string }) {
  const q = useVariant(vid)
  if (q.isPending) return <LoadingBlock rows={2} />
  if (q.isError || !q.data) return <ErrorBlock error={q.error} retry={() => void q.refetch()} />
  const d = q.data
  const rows = [...d.history]
    .filter((h) => h.sets.length)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((h) => {
      const loads = h.sets.map((s) => s.load_kg).filter((v): v is number => v !== null)
      const reps = h.sets.reduce((acc, s) => acc + (s.reps ?? 0), 0)
      const minutes = h.sets.reduce((acc, s) => acc + (s.duration_s ?? 0), 0) / 60
      const hold = h.sets.reduce((acc, s) => acc + (s.hold_s ?? 0), 0)
      return { ...h, maxLoad: loads.length ? Math.max(...loads) : null, reps, minutes, hold }
    })
  const cardio = d.variant.category === 'cardio'
  const isHold = d.variant.dose_kind === 'hold'
  const hasLoad = rows.some((r) => r.maxLoad !== null)
  const best = hasLoad ? Math.max(...rows.map((r) => r.maxLoad ?? 0)) : null
  const last = rows[rows.length - 1]

  return (
    <>
      <div className="tiles">
        {cardio ? (
          <StatTile label="Última sessão" value={last ? fmtNum(last.minutes, 0) : '—'} unit=" min" sub={last ? fmtDate(last.date) : undefined} />
        ) : hasLoad ? (
          <StatTile label="Maior carga" value={best !== null ? fmtNum(best, 2) : '—'} unit=" kg" sub="entre as sessões registradas" />
        ) : (
          <StatTile label="Última sessão" value={last ? String(isHold ? last.hold : last.reps) : '—'} unit={isHold ? ' s' : ' reps'} sub={last ? fmtDate(last.date) : undefined} />
        )}
        <StatTile label="Sessões" value={String(rows.length)} sub="com séries registradas" />
      </div>

      {cardio ? (
        <Section title="Minutos por sessão">
          <div className="card">
            <ColumnChart title="Minutos por sessão" unit="min" data={rows.map((r) => ({ x: r.session_id, label: fmtDayShort(r.date), value: Math.round(r.minutes), note: fmtDate(r.date) }))} />
          </div>
        </Section>
      ) : (
        <>
          {hasLoad && (
            <Section title="Carga máxima por sessão">
              <div className="card">
                <LineChart
                  title="Carga máxima por sessão"
                  unit="kg"
                  digits={2}
                  xLabels={rows.map((r) => r.date + '|' + r.session_id)}
                  formatX={(x) => fmtDayShort(x.split('|')[0])}
                  series={[{ id: 'load', name: 'Carga máxima', slot: 1, points: rows.map((r) => ({ x: r.date + '|' + r.session_id, y: r.maxLoad })) }]}
                />
              </div>
            </Section>
          )}
          <Section title={isHold ? 'Tempo em isometria por sessão' : 'Repetições por sessão'}>
            <div className="card">
              <ColumnChart
                title={isHold ? 'Segundos em isometria' : 'Repetições'}
                unit={isHold ? 's' : 'reps'}
                data={rows.map((r) => ({ x: r.session_id, label: fmtDayShort(r.date), value: isHold ? r.hold : r.reps, note: fmtDate(r.date) }))}
              />
            </div>
          </Section>
        </>
      )}

      <Section title="Sessões">
        <div className="list">
          {[...rows].reverse().map((r) => (
            <Link key={r.session_id} className="row" to={`${base}/historico/${r.session_id}`} viewTransition>
              <span className="row-text">
                <span className="row-title">
                  {fmtDate(r.date)}
                  {r.gym_name ? ` · ${r.gym_name}` : ''}
                </span>
                <span className="row-sub">{r.sets.map(setText).join('  ·  ')}</span>
              </span>
            </Link>
          ))}
        </div>
        <p className="faint">
          Compare sempre a mesma variante. Dor e função ao longo do tempo ficam em{' '}
          <Link to={`${base}/saude?aba=sintomas`} viewTransition>
            Saúde › Sintomas
          </Link>
          .
        </p>
      </Section>
    </>
  )
}
