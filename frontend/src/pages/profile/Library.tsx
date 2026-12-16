import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Plus, Search } from 'lucide-react'
import { post, useAccess, useLibrary, usePatientMutation } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import type { Category, LibraryItem, State, VariantFull } from '../../api/types'
import { AppBar, Button, Chip, Empty, ErrorBlock, Input, LoadingBlock, Page, Pill, Select, Sheet, TextArea } from '../../components/ui'
import { ExerciseFigure } from '../../components/Figure'
import { StatusBadge } from '../../components/status'
import { MUSCLE_LABELS, REGION_LABELS } from '../../lib/format'
import { useBase } from '../../state/patient'
import { useToast } from '../../state/toast'

const CATS: { id: Category | 'all'; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'strength', label: 'Força' },
  { id: 'isometric', label: 'Isométricos' },
  { id: 'control', label: 'Controle' },
  { id: 'cardio', label: 'Cardio' },
]
const STATES: { id: 'green' | 'yellow' | 'red'; label: string }[] = [
  { id: 'green', label: 'Liberados' },
  { id: 'yellow', label: 'Ajustar antes' },
  { id: 'red', label: 'Suspensos' },
]
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function Library() {
  const q = useLibrary()
  const access = useAccess()
  const base = useBase()
  const [text, setText] = useState('')
  const [cat, setCat] = useState<Category | 'all'>('all')
  const [state, setState] = useState<State | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    document.title = 'Biblioteca · ALN Gym'
  }, [])

  const groups = useMemo(() => {
    const t = norm(text.trim())
    const list = (q.data ?? []).filter(
      (v) =>
        (cat === 'all' || v.category === cat) &&
        (!state || v.decision.state === state || (state === 'red' && v.decision.state === 'hold')) &&
        (!t || norm(`${v.name} ${v.alias ?? ''} ${v.group} ${v.equipment}`).includes(t)),
    )
    const m = new Map<string, LibraryItem[]>()
    for (const v of list) {
      const g = v.group || 'Outros'
      if (!m.has(g)) m.set(g, [])
      m.get(g)!.push(v)
    }
    return [...m.entries()]
  }, [q.data, text, cat, state])

  return (
    <>
      <AppBar
        title="Biblioteca"
        subtitle="Exercícios com a cor de liberação"
        back={base || '/perfil'}
        actions={
          access.data?.can.edit_plan ? (
            <Button size="sm" variant="ghost" className="on-brand" icon={<Plus size={16} aria-hidden />} onClick={() => setCreating(true)}>
              Novo
            </Button>
          ) : undefined
        }
      />
      <Page>
        <div className="search-wrap">
          <Search size={18} aria-hidden className="search-icon" />
          <input className="input search-input" type="search" placeholder="Buscar por nome, aparelho ou grupo" aria-label="Buscar exercício" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="chip-row scroll-x" role="group" aria-label="Tipo">
          {CATS.map((c) => (
            <Chip key={c.id} selected={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </Chip>
          ))}
        </div>
        <div className="chip-row scroll-x" role="group" aria-label="Situação">
          {STATES.map((s) => (
            <Chip key={s.id} selected={state === s.id} tone={state === s.id ? s.id : undefined} onClick={() => setState(state === s.id ? null : s.id)}>
              {s.label}
            </Chip>
          ))}
        </div>

        {q.isPending && <LoadingBlock rows={6} />}
        {q.isError && <ErrorBlock error={q.error} retry={() => void q.refetch()} />}
        {q.data && groups.length === 0 && <Empty title="Nenhum exercício encontrado" text="Tente outro nome ou limpe os filtros." />}
        {groups.map(([g, items]) => (
          <section key={g} className="lib-group" aria-label={g}>
            <h2 className="cap">{g}</h2>
            <div className="list">
              {items.map((v) => (
                <Link key={v.id} to={`${base}/exercicio/${v.id}`} viewTransition className={`row lib-row s-${v.decision.state}`}>
                  <span className="lib-thumb" aria-hidden>
                    <ExerciseFigure figure={v.figure} muscles={v.muscles} mode="static" crop />
                  </span>
                  <span className="row-text">
                    <span className="row-title">
                      {v.name} {v.in_plan && <Pill tone="brand">na ficha</Pill>} {v.custom && <Pill>seu</Pill>}
                    </span>
                    {v.alias && <span className="row-sub ex-alias">{v.alias}</span>}
                    <StatusBadge state={v.decision.state} label={v.decision.label} className="lib-state" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </Page>
      <CustomSheet open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

function CustomSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const navigate = useNavigate()
  const base = useBase()
  const empty = { name: '', alias: '', group: '', equipment: '', category: 'strength' as Category, dose_kind: 'reps' as 'reps' | 'duration' | 'hold', setup: '', execution: '' }
  const [f, setF] = useState(empty)
  const [muscles, setMuscles] = useState<string[]>([])
  const [regions, setRegions] = useState<string[]>([])
  useEffect(() => {
    if (!open) return
    setF(empty)
    setMuscles([])
    setRegions([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
  const save = usePatientMutation(
    (b, _: void) =>
      post<VariantFull>(`${b}/variants`, {
        name: f.name.trim(),
        alias: f.alias.trim() || null,
        group: f.group.trim(),
        equipment: f.equipment.trim(),
        category: f.category,
        dose_kind: f.dose_kind,
        muscles,
        regions,
        setup: lines(f.setup),
        execution: lines(f.execution),
      }),
    {
      onSuccess: (r) => {
        toast('Exercício criado. Ele começa em amarelo até ser liberado.', 'success')
        onClose()
        navigate(`${base}/exercicio/${r.id}`)
      },
    },
  )
  const toggle = (list: string[], set: (x: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Novo exercício"
      size="full"
      footer={
        <Button block size="lg" loading={save.isPending} disabled={f.name.trim().length < 2} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Criar exercício
        </Button>
      }
    >
      <div className="form">
        <Input label="Nome" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="ex.: Remada baixa no cabo" />
        <Input label="Nome em inglês (opcional)" value={f.alias} onChange={(e) => setF({ ...f, alias: e.target.value })} placeholder="ex.: Seated cable row" />
        <div className="grid-2">
          <Input label="Grupo" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} placeholder="ex.: Costas" />
          <Input label="Aparelho" value={f.equipment} onChange={(e) => setF({ ...f, equipment: e.target.value })} placeholder="ex.: Polia" />
          <Select label="Tipo" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Category })}>
            {CATS.filter((c) => c.id !== 'all').map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
          <Select label="Registro por" value={f.dose_kind} onChange={(e) => setF({ ...f, dose_kind: e.target.value as typeof f.dose_kind })}>
            <option value="reps">Repetições</option>
            <option value="hold">Sustentação (s)</option>
            <option value="duration">Tempo (min)</option>
          </Select>
        </div>
        <fieldset className="fieldset">
          <legend>Músculos</legend>
          <div className="chip-row">
            {Object.entries(MUSCLE_LABELS).map(([id, l]) => (
              <Chip key={id} selected={muscles.includes(id)} onClick={() => toggle(muscles, setMuscles, id)}>
                {l}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset className="fieldset">
          <legend>Regiões sensíveis envolvidas</legend>
          <div className="chip-row">
            {Object.entries(REGION_LABELS).map(([id, l]) => (
              <Chip key={id} selected={regions.includes(id)} onClick={() => toggle(regions, setRegions, id)}>
                {l}
              </Chip>
            ))}
          </div>
        </fieldset>
        <TextArea label="Ajuste antes de começar (um por linha)" rows={3} value={f.setup} onChange={(e) => setF({ ...f, setup: e.target.value })} />
        <TextArea label="Como fazer (um passo por linha)" rows={4} value={f.execution} onChange={(e) => setF({ ...f, execution: e.target.value })} />
      </div>
    </Sheet>
  )
}
