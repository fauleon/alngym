import { useState } from 'react'
import type { PlanVersion } from '../../api/types'
import { post, usePatientMutation } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import { Button, Check, Input, Select } from '../../components/ui'
import { WEEKDAYS_TITLE } from '../../lib/format'
import { useToast } from '../../state/toast'

type Preview = { additions: { weekday: number }[]; moves: unknown[]; weekly_sets_before: number; weekly_sets_after: number; days: { weekday: number; items: string[] }[] }
export function ScheduleEditor({ draft }: { draft: PlanVersion }) {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState('')
  const [fillDays, setFillDays] = useState<number[]>([])
  const [moves, setMoves] = useState<Record<string, number>>({})
  const [frequency, setFrequency] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const toast = useToast()
  const items = draft.days.flatMap(d => d.items.map(i => ({ ...i, weekday: d.weekday })))
  const bikes = items.filter(i => ['bike', 'bike-estacionaria', 'bike-reclinada'].includes(i.variant.id))
  const strength = items.filter(i => i.dose.block === 'forca' || (!i.dose.block && i.variant.category === 'strength'))
  const run = usePatientMutation((base, apply: boolean) => post<Preview>(`${base}/plan/draft/schedule`, {
    source_item_id: source || null, fill_days: fillDays, moves, strength_days: frequency ? Number(frequency) : null, apply,
  }), { onSuccess: (r, applied) => { setPreview(applied ? null : r); if (applied) { setMoves({}); toast('Rascunho atualizado. Revise e publique com a data de início.', 'success') } } })
  const change = () => setPreview(null)
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Organizar os sete dias</Button>
  return <section className="card stack" aria-label="Organizar os sete dias">
    <h2 className="section-title">Semana completa, no seu ritmo</h2>
    <p className="small muted">Complete a bicicleta somente nos dias previstos na orientação diária. Deixe descansos intencionais desmarcados. As mudanças ficam no rascunho e não alteram sessões anteriores.</p>
    <Select label="Bicicleta de origem para completar a agenda" value={source} onChange={e => { setSource(e.target.value); setFillDays([]); change() }}>
      <option value="">Não completar bicicleta</option>{bikes.map(i => <option key={i.id} value={i.id}>{WEEKDAYS_TITLE[i.weekday]} · {i.variant.name} · {i.dose.text}</option>)}
    </Select>
    {source && <div className="grid-2">{WEEKDAYS_TITLE.map((label, wd) => <Check key={wd} checked={fillDays.includes(wd)} onChange={on => { setFillDays(s => on ? [...s, wd] : s.filter(d => d !== wd)); change() }}>{label}</Check>)}</div>}
    {strength.length > 0 && <>
      <Input label="Frequência de força orientada (dias por semana)" type="number" min={1} max={7} value={frequency} onChange={e => { setFrequency(e.target.value); change() }} />
      <p className="small muted">Mover conserva as séries semanais. A frequência precisa estar registrada nas orientações dos exercícios; bicicleta diária não autoriza força diária.</p>
      {strength.map(i => <Select key={i.id} label={`${i.variant.name} · ${i.dose.text}`} value={moves[i.id] ?? i.weekday} onChange={e => { setMoves(m => ({ ...m, [i.id]: Number(e.target.value) })); change() }}>{WEEKDAYS_TITLE.map((label, wd) => <option key={wd} value={wd}>{label}</option>)}</Select>)}
    </>}
    <Button variant="secondary" loading={run.isPending} onClick={() => run.mutate(false, { onError: e => toast(errorMessage(e), 'error') })}>Ver prévia dos sete dias</Button>
    {preview && <div className="stack" aria-live="polite">
      <p>Séries de força na semana: {preview.weekly_sets_before} antes → {preview.weekly_sets_after} depois.</p>
      {preview.days.map(d => <div key={d.weekday}><strong>{WEEKDAYS_TITLE[d.weekday]}</strong><p className="small">{d.items.join(' · ') || 'Descanso preservado'}</p></div>)}
      <Button loading={run.isPending} onClick={() => run.mutate(true, { onError: e => toast(errorMessage(e), 'error') })}>Aplicar ao rascunho</Button>
    </div>}
    <Button variant="ghost" onClick={() => setOpen(false)}>Fechar</Button>
  </section>
}
