import { useMemo, useState } from 'react'
import { Activity, HeartPulse, Plus, Trash } from 'lucide-react'
import { del, post, useAccess, useFunction, usePatientMutation, useRedFlags, useSymptoms } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import type { CheckIn } from '../../api/types'
import { Button, Chip, ConfirmSheet, Empty, ErrorBlock, IconButton, Input, LoadingBlock, Pill, Section, Segmented, Sheet } from '../../components/ui'
import { LineChart, Sparkline } from '../../components/charts'
import { CheckinSheet } from '../../components/CheckinSheet'
import { addDays, fmtDate, fmtDayShort, REGION_LABELS, todayIn } from '../../lib/format'
import { useToast } from '../../state/toast'

const MOMENT_LABEL: Record<CheckIn['moment'], string> = {
  pre_session: 'Antes do treino',
  next_day: 'Dia seguinte',
  anytime: 'Registro avulso',
  during_session: 'Durante o treino',
}
const STATUS_LABEL: Record<string, string> = { habitual: 'como sempre', pior: 'pior', novo: 'novo', melhor: 'melhor', igual: 'igual' }

export default function Symptoms() {
  const access = useAccess()
  const toast = useToast()
  const isSelf = !!access.data?.is_self
  const tz = access.data?.patient.timezone
  const today = tz ? todayIn(tz) : ''
  const [range, setRange] = useState<'30' | '90'>('30')
  const from = today ? addDays(today, -(Number(range) - 1)) : undefined
  const q = useSymptoms(from, today || undefined)
  const flags = useRedFlags()
  const [picked, setPicked] = useState<string[] | null>(null)
  const [checkin, setCheckin] = useState(false)

  const flagLabel = useMemo(() => Object.fromEntries((flags.data ?? []).map((f) => [f.code, f.label])), [flags.data])

  if (!today || (q.isPending && !q.data)) return <LoadingBlock rows={4} />
  if (q.isError || !q.data) return <ErrorBlock error={q.error} retry={() => void q.refetch()} />
  const data = q.data

  const withPain = data.regions.filter((r) => data.days.some((d) => typeof d[r.id] === 'object' && (d[r.id] as { pain: number | null }).pain !== null))
  const shown = (picked ?? withPain.slice(0, 3).map((r) => r.id)).filter((id) => withPain.some((r) => r.id === id)).slice(0, 3)
  const slots = [1, 2, 3] as const
  const series = shown.map((id, i) => ({
    id,
    name: REGION_LABELS[id] ?? data.regions.find((r) => r.id === id)?.label ?? id,
    slot: slots[i],
    points: data.days.map((d) => {
      const v = d[id]
      return { x: d.date, y: typeof v === 'object' && v ? v.pain : null }
    }),
  }))

  const toggle = (id: string) => {
    const cur = shown
    if (cur.includes(id)) setPicked(cur.filter((x) => x !== id))
    else if (cur.length < 3) setPicked([...cur, id])
    else toast('Compare até 3 regiões por vez.', 'info')
  }

  return (
    <>
      <div className="row-between">
        <Segmented
          label="Período"
          value={range}
          onChange={setRange}
          options={[
            { value: '30', label: '30 dias' },
            { value: '90', label: '90 dias' },
          ]}
        />
        {isSelf && (
          <Button size="sm" icon={<HeartPulse size={16} aria-hidden />} onClick={() => setCheckin(true)}>
            Como estou
          </Button>
        )}
      </div>

      <Section title="Dor por região">
        {withPain.length === 0 ? (
          <Empty icon={<Activity size={28} aria-hidden />} title="Sem registros de dor no período" text="As respostas de antes do treino e do dia seguinte aparecem aqui." />
        ) : (
          <div className="card">
            {withPain.length > 3 && (
              <div className="chip-row" role="group" aria-label="Regiões no gráfico (até 3)">
                {withPain.map((r) => (
                  <Chip key={r.id} selected={shown.includes(r.id)} onClick={() => toggle(r.id)}>
                    {REGION_LABELS[r.id] ?? r.label}
                  </Chip>
                ))}
              </div>
            )}
            <LineChart title="Dor de 0 a 10 por dia" series={series} xLabels={data.days.map((d) => d.date)} yMin={0} yMax={10} digits={0} formatX={fmtDayShort} reference={{ value: 5, label: 'dor 5' }} endName />
            <p className="small faint">Dias sem resposta ficam em branco: sem resposta não significa sem dor.</p>
          </div>
        )}
      </Section>

      <Section title="Registros">
        {data.checkins.length === 0 ? (
          <p className="faint small">Nenhum registro no período.</p>
        ) : (
          <div className="list">
            {data.checkins.map((c) => {
              const worse = Object.values(c.regions).some((r) => r.status === 'pior' || r.status === 'novo')
              return (
                <div key={c.id} className="checkin-row">
                  <div className="checkin-head">
                    <strong>{fmtDate(c.local_date)}</strong>
                    <span className="faint small">{MOMENT_LABEL[c.moment] ?? c.moment}</span>
                    {c.red_flags.length > 0 ? <Pill tone="red">sinal de alerta</Pill> : worse ? <Pill tone="yellow">piora</Pill> : null}
                  </div>
                  <div className="checkin-regions">
                    {Object.entries(c.regions).map(([r, v]) => (
                      <span key={r} className="small">
                        {REGION_LABELS[r] ?? r}: {v.status ? STATUS_LABEL[v.status] ?? v.status : 'sem resposta'}
                        {v.pain !== null ? ` · ${v.pain}/10` : ''}
                      </span>
                    ))}
                  </div>
                  {c.red_flags.length > 0 && <p className="small text-danger">{c.red_flags.map((f) => flagLabel[f] ?? f).join('; ')}</p>}
                  {c.note && <p className="small">“{c.note}”</p>}
                </div>
              )
            })}
          </div>
        )}
      </Section>

      <FunctionSection isSelf={isSelf} />

      <CheckinSheet open={checkin} onClose={() => setCheckin(false)} moment="anytime" />
    </>
  )
}

function FunctionSection({ isSelf }: { isSelf: boolean }) {
  const q = useFunction()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [rating, setRating] = useState<null | { id: string; name: string; score: number | null }>(null)
  const [removing, setRemoving] = useState<null | { id: string; name: string }>(null)
  const fail = (e: unknown) => toast(errorMessage(e), 'error')

  const addAct = usePatientMutation((base, n: string) => post(`${base}/function/activities`, { name: n }), {
    onSuccess: () => {
      setName('')
      setAdding(false)
    },
  })
  const rate = usePatientMutation((base, v: { week_start: string; id: string; score: number }) =>
    post(`${base}/function/ratings`, { week_start: v.week_start, ratings: [{ activity_id: v.id, score: v.score }] }),
  )
  const remove = usePatientMutation((base, id: string) => del(`${base}/function/activities/${id}`), { onSuccess: () => setRemoving(null) })

  if (q.isPending) return <LoadingBlock rows={2} />
  if (q.isError) return null
  const f = q.data

  return (
    <Section
      title="Atividades do dia a dia"
      action={
        isSelf ? (
          <Button size="sm" variant="secondary" icon={<Plus size={16} aria-hidden />} onClick={() => setAdding(true)}>
            Atividade
          </Button>
        ) : undefined
      }
    >
      <p className="small faint">Uma vez por semana: de 0 (não consigo) a 10 (consigo como antes). Mostra se a coluna está deixando você fazer o que importa.</p>
      {f.activities.length === 0 ? (
        <p className="faint small">Ex.: “Ficar sentado 1 hora”, “Pegar meu filho no colo”, “Dirigir 40 minutos”.</p>
      ) : (
        <div className="list">
          {f.activities.map((a) => {
            const now = a.ratings.find((r) => r.week_start === f.week_start)?.score ?? null
            return (
              <div key={a.id} className="func-row">
                <span className="grow">
                  {a.name}
                  <Sparkline values={a.ratings.map((r) => r.score)} />
                </span>
                {isSelf ? (
                  <button type="button" className={`func-score ${now === null ? 'is-empty' : ''}`} onClick={() => setRating({ id: a.id, name: a.name, score: now })} aria-label={`${a.name}: ${now === null ? 'sem nota nesta semana' : `nota ${now}`}. Avaliar`}>
                    {now ?? '–'}
                  </button>
                ) : (
                  <span className="func-score">{now ?? '–'}</span>
                )}
                {isSelf && (
                  <IconButton label={`Remover ${a.name}`} onClick={() => setRemoving({ id: a.id, name: a.name })}>
                    <Trash size={16} aria-hidden />
                  </IconButton>
                )}
              </div>
            )
          })}
        </div>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Nova atividade">
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim().length >= 2) addAct.mutate(name.trim(), { onError: fail })
          }}
        >
          <Input label="Atividade" placeholder="ex.: Ficar sentado 1 hora" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button type="submit" block size="lg" loading={addAct.isPending} disabled={name.trim().length < 2}>
            Adicionar
          </Button>
        </form>
      </Sheet>

      <Sheet open={!!rating} onClose={() => setRating(null)} title={rating?.name ?? ''}>
        <p className="small">Nesta semana, quanto você consegue fazer isso?</p>
        <div className="score-grid" role="group" aria-label="Nota de 0 a 10">
          {Array.from({ length: 11 }, (_, i) => (
            <button
              key={i}
              type="button"
              className={`score-btn ${rating?.score === i ? 'is-on' : ''}`}
              aria-pressed={rating?.score === i}
              onClick={() => {
                if (!rating) return
                rate.mutate({ week_start: f.week_start, id: rating.id, score: i }, { onError: fail, onSuccess: () => setRating(null) })
              }}
            >
              {i}
            </button>
          ))}
        </div>
        <div className="row-between small faint">
          <span>0 · não consigo</span>
          <span>10 · como antes</span>
        </div>
      </Sheet>

      <ConfirmSheet
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Remover atividade?"
        text={`As notas de “${removing?.name ?? ''}” deixam de aparecer.`}
        confirmLabel="Remover"
        danger
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id, { onError: fail })}
      />
    </Section>
  )
}
