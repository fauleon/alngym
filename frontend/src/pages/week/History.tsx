import { Link } from 'react-router'
import { ChevronRight, History as HistoryIcon } from 'lucide-react'
import { useSessions } from '../../api/hooks'
import type { SessionListItem } from '../../api/types'
import { Empty, ErrorBlock, LoadingBlock, Pill, Section } from '../../components/ui'
import { fmtDuration, fmtMonth, fmtNum, parseDay, pluralWord, WEEKDAYS_SHORT } from '../../lib/format'
import { useBase } from '../../state/patient'

const STATUS: Record<string, { text: string; tone: 'green' | 'yellow' | 'brand' }> = {
  finished: { text: 'Concluído', tone: 'green' },
  interrupted: { text: 'Interrompido', tone: 'yellow' },
  open: { text: 'Em andamento', tone: 'brand' },
}

export function sessionSummary(s: Pick<SessionListItem, 'duration_s' | 'totals'>) {
  const parts = [fmtDuration(s.duration_s)]
  if (s.totals.sets) parts.push(`${s.totals.sets} ${pluralWord(s.totals.sets, 'série', 'séries')}`)
  if (s.totals.volume_kg) parts.push(`${fmtNum(s.totals.volume_kg, 0)} kg movimentados`)
  if (s.totals.cardio_min) parts.push(`${fmtNum(s.totals.cardio_min, 0)} min de cardio`)
  return parts.join(' · ')
}

export default function History() {
  const base = useBase()
  const q = useSessions({ limit: 90 })
  if (q.isPending) return <LoadingBlock rows={4} />
  if (q.isError) return <ErrorBlock error={q.error} retry={() => void q.refetch()} />
  const list = q.data ?? []
  if (!list.length) return <Empty icon={<HistoryIcon size={24} />} title="Nenhum treino registrado ainda" text="Quando você registrar o primeiro treino, ele aparece aqui com séries, cargas e retorno do dia seguinte." />

  const groups = new Map<string, SessionListItem[]>()
  for (const s of list) {
    const k = s.local_date.slice(0, 7)
    groups.set(k, [...(groups.get(k) ?? []), s])
  }

  return (
    <>
      {[...groups.entries()].map(([month, items]) => (
        <Section key={month} title={<span className="cap">{fmtMonth(month)}</span>} action={<span className="faint">{items.length} {pluralWord(items.length, 'treino', 'treinos')}</span>}>
          <div className="list">
            {items.map((s) => {
              const d = parseDay(s.local_date)
              const st = STATUS[s.status]
              return (
                <Link key={s.id} className="row hist-row" to={`${base}/historico/${s.id}`} viewTransition>
                  <span className="date-block" aria-hidden>
                    <span>{WEEKDAYS_SHORT[(d.getDay() + 6) % 7]}</span>
                    <strong>{d.getDate()}</strong>
                  </span>
                  <span className="row-text">
                    <span className="row-title">
                      {s.items.filter((i) => i.sets > 0).map((i) => i.name).slice(0, 3).join(', ') || 'Treino'}
                      {s.items.filter((i) => i.sets > 0).length > 3 ? '…' : ''}
                    </span>
                    <span className="row-sub">{sessionSummary(s)}</span>
                    <span className="row-wrap hist-pills">
                      <Pill tone={st.tone}>{st.text}</Pill>
                      {s.feedback.state === 'answered' && <Pill tone={s.feedback.worse ? 'red' : 'neutral'}>{s.feedback.worse ? 'Piorou no dia seguinte' : 'Retorno registrado'}</Pill>}
                      {s.feedback.state === 'missing' && <Pill tone="yellow">Sem retorno do dia seguinte</Pill>}
                      {s.gym_name && <Pill>{s.gym_name}</Pill>}
                    </span>
                  </span>
                  <ChevronRight className="row-chevron" size={18} aria-hidden />
                </Link>
              )
            })}
          </div>
        </Section>
      ))}
    </>
  )
}
