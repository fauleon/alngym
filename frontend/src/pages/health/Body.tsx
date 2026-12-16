import { useEffect, useMemo, useState } from 'react'
import { Plus, Ruler, Trash } from 'lucide-react'
import { del, post, useAccess, useBody, usePatientMutation } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import { Button, Chip, Empty, ErrorBlock, IconButton, Input, LoadingBlock, Section, Select, Sheet, TextArea } from '../../components/ui'
import { LineChart, StatTile } from '../../components/charts'
import { fmtDate, fmtDayShort, fmtNum, parseDecimal, todayIn } from '../../lib/format'
import { useToast } from '../../state/toast'

const DIGITS: Record<string, number> = { steps: 0, resting_hr: 0, sleep_h: 1 }

export default function Body() {
  const access = useAccess()
  const q = useBody()
  const toast = useToast()
  const isSelf = !!access.data?.is_self
  const [kind, setKind] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const remove = usePatientMutation((base, id: string) => del(`${base}/body/${id}`), { onSuccess: () => toast('Medida removida.', 'info') })

  const byKind = useMemo(() => {
    const m: Record<string, { id: string; local_date: string; value: number; note: string | null }[]> = {}
    for (const it of q.data?.items ?? []) (m[it.kind] ??= []).push(it)
    for (const k of Object.keys(m)) m[k].sort((a, b) => a.local_date.localeCompare(b.local_date))
    return m
  }, [q.data])

  if (q.isPending) return <LoadingBlock rows={3} />
  if (q.isError) return <ErrorBlock error={q.error} retry={() => void q.refetch()} />
  const data = q.data
  const withData = data.kinds.filter((k) => byKind[k.id]?.length)
  const active = kind ?? withData[0]?.id ?? 'weight_kg'
  const spec = data.kinds.find((k) => k.id === active)
  const rows = byKind[active] ?? []
  const digits = DIGITS[active] ?? 1

  return (
    <>
      {withData.length === 0 ? (
        <Empty
          icon={<Ruler size={28} aria-hidden />}
          title="Nenhuma medida ainda"
          text="Peso, cintura, sono e frequência cardíaca de repouso ajudam a equipe a ler sua evolução."
          action={
            isSelf ? (
              <Button icon={<Plus size={18} aria-hidden />} onClick={() => setAdding(true)}>
                Registrar medida
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="stat-grid">
            {withData.map((k) => {
              const list = byKind[k.id]
              const last = list[list.length - 1]
              return (
                <button key={k.id} type="button" className={`stat-btn ${active === k.id ? 'is-on' : ''}`} aria-pressed={active === k.id} onClick={() => setKind(k.id)}>
                  <StatTile label={k.label} value={fmtNum(last.value, DIGITS[k.id] ?? 1)} unit={k.unit} sub={fmtDayShort(last.local_date)} trend={list.slice(-8).map((x) => x.value)} />
                </button>
              )
            })}
          </div>

          <Section
            title={spec?.label ?? 'Medida'}
            action={
              isSelf ? (
                <Button size="sm" variant="secondary" icon={<Plus size={16} aria-hidden />} onClick={() => setAdding(true)}>
                  Registrar
                </Button>
              ) : undefined
            }
          >
            {rows.length >= 2 ? (
              <div className="card">
                <LineChart
                  title={`${spec?.label ?? ''} ao longo do tempo`}
                  unit={spec?.unit ?? ''}
                  digits={digits}
                  yMin={Math.floor(Math.min(...rows.map((r) => r.value)) * 0.97)}
                  xLabels={rows.map((r) => r.local_date)}
                  formatX={fmtDayShort}
                  series={[{ id: active, name: spec?.label ?? '', slot: 1, points: rows.map((r) => ({ x: r.local_date, y: r.value })) }]}
                />
              </div>
            ) : (
              <p className="faint small">Com dois registros ou mais aparece o gráfico.</p>
            )}
            <div className="list">
              {[...rows].reverse().map((r) => (
                <div key={r.id} className="row">
                  <span className="row-text">
                    <span className="row-title">
                      {fmtNum(r.value, digits)} {spec?.unit}
                    </span>
                    <span className="row-sub">
                      {fmtDate(r.local_date)}
                      {r.note ? ` · ${r.note}` : ''}
                    </span>
                  </span>
                  {isSelf && (
                    <IconButton label={`Remover medida de ${fmtDate(r.local_date)}`} onClick={() => remove.mutate(r.id, { onError: (e) => toast(errorMessage(e), 'error') })}>
                      <Trash size={16} aria-hidden />
                    </IconButton>
                  )}
                </div>
              ))}
            </div>
          </Section>

          <div className="chip-row">
            {data.kinds
              .filter((k) => !byKind[k.id]?.length)
              .map((k) => (
                <Chip key={k.id} selected={active === k.id} onClick={() => setKind(k.id)}>
                  {k.label}
                </Chip>
              ))}
          </div>
        </>
      )}

      <BodySheet open={adding} onClose={() => setAdding(false)} kinds={data.kinds} initialKind={active} timezone={access.data?.patient.timezone} />
    </>
  )
}

function BodySheet({
  open,
  onClose,
  kinds,
  initialKind,
  timezone,
}: {
  open: boolean
  onClose: () => void
  kinds: { id: string; label: string; unit: string }[]
  initialKind: string
  timezone?: string
}) {
  const toast = useToast()
  const [kind, setKind] = useState(initialKind)
  const [value, setValue] = useState('')
  const [date, setDate] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!open) return
    setKind(initialKind)
    setValue('')
    setNote('')
    setDate(todayIn(timezone))
  }, [open, initialKind, timezone])
  const unit = kinds.find((k) => k.id === kind)?.unit ?? ''
  const save = usePatientMutation(
    (base, body: { kind: string; value: number; local_date: string; note: string | null }) => post(`${base}/body`, body),
    {
      onSuccess: () => {
        toast('Medida registrada.', 'success')
        onClose()
      },
    },
  )
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Registrar medida"
      footer={
        <Button
          block
          size="lg"
          loading={save.isPending}
          onClick={() => {
            const v = parseDecimal(value)
            if (v === null) {
              toast('Informe o valor.', 'warning')
              return
            }
            save.mutate({ kind, value: v, local_date: date, note: note.trim() || null }, { onError: (e) => toast(errorMessage(e), 'error') })
          }}
        >
          Salvar
        </Button>
      }
    >
      <div className="form">
        <Select label="Medida" value={kind} onChange={(e) => setKind(e.target.value)}>
          {kinds.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label} ({k.unit})
            </option>
          ))}
        </Select>
        <div className="grid-2">
          <Input label={`Valor (${unit})`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
          <Input label="Data" type="date" value={date} max={todayIn(timezone)} onChange={(e) => setDate(e.target.value)} />
        </div>
        <TextArea label="Observação" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Sheet>
  )
}
