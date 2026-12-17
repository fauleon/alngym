import { useState } from 'react'
import { post, useLibrary, usePatientMutation } from '../api/hooks'
import { errorMessage } from '../api/client'
import { Button, Check, Input, Select, TextArea } from './ui'
import { useToast } from '../state/toast'
import type { Decision } from '../api/types'

export function GuidanceForm() {
  const library = useLibrary()
  const toast = useToast()
  const [opened, setOpened] = useState(false)
  const [group, setGroup] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [conditions, setConditions] = useState('')
  const [exceptions, setExceptions] = useState('')
  const [author, setAuthor] = useState('')
  const [frequency, setFrequency] = useState('')
  const [daily, setDaily] = useState(false)
  const [precautions, setPrecautions] = useState(true)
  const [attest, setAttest] = useState(false)
  const [sets, setSets] = useState('')
  const [reps, setReps] = useState('')
  const [minutes, setMinutes] = useState('')
  const [load, setLoad] = useState('')
  const [until, setUntil] = useState('')
  const groups = [...new Set((library.data ?? []).map(v => v.group))].sort()
  const candidates = (library.data ?? []).filter(v => v.group === group)
  const save = usePatientMutation((base, _: void) => post(`${base}/guidance`, {
    group, variant_ids: selected, conditions, exceptions, author_name: author, attest, precautions,
    frequency_per_week: frequency ? Number(frequency) : null, daily,
    max_sets: sets ? Number(sets) : null, max_reps: reps ? Number(reps) : null,
    max_duration_min: minutes ? Number(minutes) : null, max_load_kg: load ? Number(load.replace(',', '.')) : null,
    valid_until: until || null,
  }), { onSuccess: () => { toast('Orientação registrada com origem e limites.', 'success'); setOpened(false); setSelected([]); setAttest(false) } })
  if (!opened) return <Button variant="secondary" onClick={() => setOpened(true)}>Registrar orientação recebida</Button>
  return <section className="card stack" aria-label="Registrar orientação recebida">
    <h2 className="section-title">Orientação recebida</h2>
    <p className="small muted">Selecione somente os movimentos reconhecidos na orientação. “Alguns exercícios” não libera o grupo inteiro. No modo pessoal, a origem aparece como “Relatada por você”.</p>
    <Select label="Grupo autorizado" value={group} onChange={e => { setGroup(e.target.value); setSelected([]); setDaily(false) }}>
      <option value="">Escolha o grupo</option>{groups.map(g => <option key={g}>{g}</option>)}
    </Select>
    {candidates.map(v => <Check key={v.id} checked={selected.includes(v.id)} onChange={on => setSelected(s => on ? [...s, v.id] : s.filter(id => id !== v.id))}>{v.name}</Check>)}
    <TextArea label="Condições orientadas" value={conditions} onChange={e => setConditions(e.target.value)} maxLength={500} />
    <TextArea label="Exceções: o que não foi autorizado" value={exceptions} onChange={e => setExceptions(e.target.value)} maxLength={500} />
    <Input label="Quem orientou" value={author} onChange={e => setAuthor(e.target.value)} maxLength={120} />
    <div className="grid-2">
      <Input label="Máximo de séries" type="number" min={1} max={20} value={sets} onChange={e => setSets(e.target.value)} />
      <Input label="Máximo de repetições" type="number" min={1} max={200} value={reps} onChange={e => setReps(e.target.value)} />
      <Input label="Carga máxima (kg), se informada" inputMode="decimal" value={load} onChange={e => setLoad(e.target.value)} />
      <Input label="Máximo de minutos, se informado" type="number" min={1} max={600} value={minutes} onChange={e => setMinutes(e.target.value)} />
      <Input label="Dias de força por semana, se informado" type="number" min={1} max={7} value={frequency} onChange={e => setFrequency(e.target.value)} />
      <Input label="Validade, se informada" type="date" value={until} onChange={e => setUntil(e.target.value)} />
    </div>
    {selected.length > 0 && candidates.filter(v => selected.includes(v.id)).every(v => v.category === 'cardio') && <Check checked={daily} onChange={setDaily}>A orientação inclui bicicleta diária</Check>}
    <Check checked={precautions} onChange={setPrecautions}>Exige conferir os cuidados e ajustes antes da execução</Check>
    <Check checked={attest} onChange={setAttest}>Recebi esta orientação de profissional habilitado e identifiquei apenas os exercícios abrangidos.</Check>
    <div className="btn-row"><Button variant="ghost" onClick={() => setOpened(false)}>Cancelar</Button><Button loading={save.isPending} disabled={!selected.length || conditions.trim().length < 3 || author.trim().length < 2 || !attest} onClick={() => save.mutate(undefined, { onError: e => toast(errorMessage(e), 'error') })}>Registrar orientação</Button></div>
  </section>
}

export function ExecutionAdjustmentForm({ decision }: { decision: Decision }) {
  const [details, setDetails] = useState('')
  const toast = useToast()
  const save = usePatientMutation((base, _: void) => post(`${base}/execution-adjustments`, { clearance_id: decision.clearance_id, details }), {
    onSuccess: () => { toast('Ajuste registrado para hoje. Os cuidados continuam visíveis.', 'success'); setDetails('') },
  })
  if (decision.reason_code !== 'PRECAUTION_CONFIRMATION_REQUIRED') return null
  return <div className="card stack">
    <h2 className="section-title">Confira o ajuste de hoje</h2>
    <p>{decision.conditions}</p>
    <TextArea label="Como você ajustou o aparelho e os apoios?" placeholder="Descreva a regulagem feita conforme a orientação recebida." value={details} onChange={e => setDetails(e.target.value)} maxLength={500} />
    <Button disabled={details.trim().length < 5} loading={save.isPending} onClick={() => save.mutate(undefined, { onError: e => toast(errorMessage(e), 'error') })}>Salvar ajuste e reavaliar</Button>
  </div>
}
