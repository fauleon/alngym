import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Droplets, Plus, Search, Trash, Undo2, UtensilsCrossed } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { del, P, post, put, useAccess, useFoods, useNutritionDay, useNutritionSummary, usePatientMutation, useRecentFoods } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import type { Food, MealPlan, NutritionTarget } from '../../api/types'
import { Button, Chip, Empty, ErrorBlock, IconButton, Input, LoadingBlock, Section, Segmented, Sheet, Stepper, TextArea, useOpenEffect } from '../../components/ui'
import { ColumnChart, Meter } from '../../components/charts'
import { addDays, fmtDayLong, fmtNum, fmtRelativeDay, parseDecimal, todayIn, weekdayIndex, WEEKDAYS_SHORT } from '../../lib/format'
import { haptic, uuid } from '../../lib/device'
import { usePid } from '../../state/patient'
import { useToast } from '../../state/toast'

type CheckStatus = 'seguido' | 'parcial' | 'nao'
type SheetState = null | { kind: 'food'; meal: string; label: string } | { kind: 'targets' } | { kind: 'plan' }

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** Origem dos valores nutricionais mostrada ao escolher um alimento. */
const FOOD_SOURCE: Record<string, string> = { referencia: 'tabela de referência', usuario: 'cadastrado por você' }

export default function Diet() {
  const access = useAccess()
  const toast = useToast()
  const tz = access.data?.patient.timezone
  const today = tz ? todayIn(tz) : ''
  const [picked, setPicked] = useState<string | null>(null)
  const d = picked ?? today
  const q = useNutritionDay(d)
  const summary = useNutritionSummary(d ? addDays(d, -6) : undefined, d || undefined)
  const can = access.data?.can
  const canLog = !!can?.log_nutrition
  const [sheet, setSheet] = useState<SheetState>(null)

  const water = usePatientMutation((base, ml: number) => post(`${base}/water`, { client_uuid: uuid(), ml, local_date: d }), {
    onSuccess: () => haptic('success'),
  })
  const undoWater = usePatientMutation((base, wid: string) => del(`${base}/water/${wid}`))
  const removeEntry = usePatientMutation((base, eid: string) => del(`${base}/meals/${eid}`), {
    onSuccess: () => toast('Item removido.', 'info'),
  })
  const check = usePatientMutation((base, v: { ref: string; status: CheckStatus | 'limpar' }) => post(`${base}/meal-checks`, { ...v, local_date: d }))

  if (!d || (q.isPending && !q.data)) return <LoadingBlock rows={4} />
  if (q.isError || !q.data) return <ErrorBlock error={q.error} retry={() => void q.refetch()} />
  const day = q.data
  const t = day.target
  const hasMacro = !!(t && (t.kcal || t.protein_g || t.carbs_g || t.fat_g))
  const lastWater = day.water_logs[day.water_logs.length - 1]
  const fail = (e: unknown) => toast(errorMessage(e), 'error')

  return (
    <>
      <div className="day-nav">
        <IconButton label="Dia anterior" onClick={() => setPicked(addDays(d, -1))}>
          <ChevronLeft size={22} aria-hidden />
        </IconButton>
        <div className="day-nav-label" aria-live="polite">
          <strong>{fmtRelativeDay(d, today)}</strong>
          <small>{fmtDayLong(d)}</small>
        </div>
        <IconButton label="Próximo dia" disabled={d >= today} onClick={() => setPicked(addDays(d, 1))}>
          <ChevronRight size={22} aria-hidden />
        </IconButton>
      </div>

      <Section
        title="Metas do dia"
        action={
          can?.edit_nutrition ? (
            <button type="button" className="link-btn" onClick={() => setSheet({ kind: 'targets' })}>
              {hasMacro ? 'Editar' : 'Definir'}
            </button>
          ) : undefined
        }
      >
        <div className="card meter-list">
          <Meter label="Calorias" value={day.totals.kcal} max={t?.kcal ?? null} unit="kcal" hint={hasMacro ? 'Sem meta de calorias.' : null} />
          <Meter label="Proteína" value={day.totals.protein} max={t?.protein_g ?? null} unit="g" hint={hasMacro ? 'Sem meta de proteína.' : null} />
          <Meter label="Carboidratos" value={day.totals.carbs} max={t?.carbs_g ?? null} unit="g" hint={hasMacro ? 'Sem meta de carboidratos.' : null} />
          <Meter label="Gorduras" value={day.totals.fat} max={t?.fat_g ?? null} unit="g" hint={hasMacro ? 'Sem meta de gorduras.' : null} />
          {hasMacro && t ? (
            <p className="faint small">
              {t.source_label}
              {t.note ? ` · ${t.note}` : ''}
            </p>
          ) : (
            <p className="faint small">
              Nenhuma meta de calorias e macronutrientes ainda.
              {can?.edit_nutrition ? ' Toque em Definir para registrar as metas passadas pela nutricionista.' : ''}
            </p>
          )}
        </div>
      </Section>

      <Section title="Água">
        <div className="card">
          <Meter label={fmtRelativeDay(d, today) === 'hoje' ? 'Hoje' : 'No dia'} value={day.water_ml} max={t?.water_ml ?? null} unit="ml" tone="water" hint="Sem meta de água." />
          {t?.source === 'default' && t.water_ml ? <p className="faint small">Meta padrão de água · ajuste com sua nutricionista.</p> : null}
          {canLog && (
            <div className="row-wrap water-actions">
              <Button variant="secondary" icon={<Droplets size={18} aria-hidden />} loading={water.isPending} onClick={() => water.mutate(250, { onError: fail })}>
                +250 ml
              </Button>
              <Button variant="secondary" onClick={() => water.mutate(500, { onError: fail })} disabled={water.isPending}>
                +500 ml
              </Button>
              {lastWater && (
                <IconButton label={`Desfazer último registro (${lastWater.ml} ml)`} onClick={() => undoWater.mutate(lastWater.id, { onError: fail })}>
                  <Undo2 size={18} aria-hidden />
                </IconButton>
              )}
            </div>
          )}
        </div>
      </Section>

      {day.meal_plan ? (
        <Section
          title="Plano alimentar"
          action={
            can?.edit_nutrition ? (
              <button type="button" className="link-btn" onClick={() => setSheet({ kind: 'plan' })}>
                Editar
              </button>
            ) : undefined
          }
        >
          <div className="card plan-card">
            <p className="faint small">
              {day.meal_plan.title} · {day.meal_plan.source_label}
            </p>
            {day.meal_plan.meals.map((m) => (
              <div key={m.key} className="plan-meal">
                <div className="plan-meal-head">
                  <strong>{m.label}</strong>
                  {m.time && <span className="faint">{m.time}</span>}
                </div>
                {m.items.length > 0 && (
                  <ul className="plan-items">
                    {m.items.map((it, i) => (
                      <li key={i}>{it}</li>
                    ))}
                  </ul>
                )}
                {m.notes && <p className="small faint">{m.notes}</p>}
                {canLog && (
                  <PlanCheck label={m.label} value={day.checks[m.key] as CheckStatus | undefined} onChange={(status) => check.mutate({ ref: m.key, status }, { onError: fail })} />
                )}
              </div>
            ))}
            {day.meal_plan.supplements.length > 0 && (
              <div className="plan-meal">
                <div className="plan-meal-head">
                  <strong>Suplementos</strong>
                </div>
                {day.meal_plan.supplements.map((s) => {
                  const ref = `sup:${s.name}`
                  const on = day.checks[ref] === 'seguido'
                  return (
                    <div key={s.name} className="sup-row">
                      <span className="grow">
                        {s.name}
                        <small className="faint block">{[s.dose, s.time].filter(Boolean).join(' · ')}</small>
                      </span>
                      {canLog && (
                        <Chip selected={on} tone={on ? 'green' : undefined} onClick={() => check.mutate({ ref, status: on ? 'limpar' : 'seguido' }, { onError: fail })}>
                          {on ? 'Tomado' : 'Marcar'}
                        </Chip>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            {day.meal_plan.notes && <p className="small">{day.meal_plan.notes}</p>}
          </div>
        </Section>
      ) : (
        can?.edit_nutrition && (
          <Section title="Plano alimentar">
            <Empty
              icon={<UtensilsCrossed size={28} aria-hidden />}
              title="Nenhum plano alimentar"
              text="Cadastre o plano passado pela nutricionista para marcar o que seguiu em cada refeição."
              action={
                <Button variant="secondary" onClick={() => setSheet({ kind: 'plan' })}>
                  Cadastrar plano
                </Button>
              }
            />
          </Section>
        )
      )}

      <Section title="Refeições" action={<span className="faint small">{fmtNum(day.totals.kcal, 0)} kcal no dia</span>}>
        <div className="meal-list">
          {day.meals.map((m) => {
            const kcal = sum(m.entries.map((e) => e.kcal))
            return (
              <div key={m.key} className="meal-block">
                <div className="meal-head">
                  <strong className="grow">{m.label}</strong>
                  {kcal > 0 && <span className="faint">{fmtNum(kcal, 0)} kcal</span>}
                  {canLog && (
                    <IconButton label={`Adicionar alimento em ${m.label}`} className="icon-btn-soft" onClick={() => setSheet({ kind: 'food', meal: m.key, label: m.label })}>
                      <Plus size={18} aria-hidden />
                    </IconButton>
                  )}
                </div>
                {m.entries.map((e) => (
                  <div key={e.id} className="meal-entry">
                    <span className="grow">
                      {e.name}
                      <small className="faint block">
                        {fmtNum(e.grams, 0)} g · P {fmtNum(e.protein, 0)} · C {fmtNum(e.carbs, 0)} · G {fmtNum(e.fat, 0)}
                      </small>
                    </span>
                    <strong className="num">{fmtNum(e.kcal, 0)}</strong>
                    {canLog && (
                      <IconButton label={`Remover ${e.name}`} onClick={() => removeEntry.mutate(e.id, { onError: fail })}>
                        <Trash size={16} aria-hidden />
                      </IconButton>
                    )}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </Section>

      {summary.data && (
        <Section title="Últimos 7 dias">
          <div className="card">
            {summary.data.averages.days_logged === 0 ? (
              <p className="faint">Nenhuma refeição registrada nos últimos 7 dias. Os registros aparecem aqui em colunas, com a linha da meta.</p>
            ) : (
              <ColumnChart
                title="Calorias por dia"
                unit="kcal"
                data={summary.data.days.map((x) => ({
                  x: x.date,
                  label: WEEKDAYS_SHORT[weekdayIndex(x.date)],
                  value: x.kcal,
                  note: x.kcal === null ? 'sem registro' : undefined,
                }))}
                target={summary.data.target?.kcal ? { value: summary.data.target.kcal, label: 'meta' } : null}
              />
            )}
            <p className="small faint">
              {summary.data.averages.days_logged} de 7 dias com registro
              {summary.data.averages.kcal !== null ? ` · média ${fmtNum(summary.data.averages.kcal, 0)} kcal` : ''}
              {summary.data.averages.water_ml !== null ? ` · água ${fmtNum(summary.data.averages.water_ml, 0)} ml/dia` : ''}
            </p>
          </div>
        </Section>
      )}

      <FoodSheet
        open={sheet?.kind === 'food'}
        onClose={() => setSheet(null)}
        meal={sheet?.kind === 'food' ? sheet.meal : ''}
        mealLabel={sheet?.kind === 'food' ? sheet.label : ''}
        date={d}
      />
      <TargetsSheet open={sheet?.kind === 'targets'} onClose={() => setSheet(null)} target={t} isSelf={!!access.data?.is_self} />
      <MealPlanSheet open={sheet?.kind === 'plan'} onClose={() => setSheet(null)} plan={day.meal_plan} isSelf={!!access.data?.is_self} />
    </>
  )
}

function PlanCheck({ label, value, onChange }: { label: string; value?: CheckStatus; onChange: (s: CheckStatus | 'limpar') => void }) {
  const opts: {
    v: CheckStatus
    text: string
    tone: 'green' | 'yellow' | 'neutral'
  }[] = [
    { v: 'seguido', text: 'Segui', tone: 'green' },
    { v: 'parcial', text: 'Em parte', tone: 'yellow' },
    { v: 'nao', text: 'Não segui', tone: 'neutral' },
  ]
  return (
    <div className="chip-row" role="group" aria-label={`Como foi: ${label}`}>
      {opts.map((o) => (
        <Chip key={o.v} selected={value === o.v} tone={value === o.v ? o.tone : undefined} onClick={() => onChange(value === o.v ? 'limpar' : o.v)}>
          {o.text}
        </Chip>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ adicionar alimento

function FoodSheet({ open, onClose, meal, mealLabel, date }: { open: boolean; onClose: () => void; meal: string; mealLabel: string; date: string }) {
  const pid = usePid()
  const qc = useQueryClient()
  const toast = useToast()
  const [mode, setMode] = useState<'busca' | 'manual' | 'novo'>('busca')
  const [q, setQ] = useState('')
  const [food, setFood] = useState<Food | null>(null)
  const [grams, setGrams] = useState(100)
  const [manual, setManual] = useState({
    name: '',
    grams: '100',
    kcal: '',
    protein: '',
    carbs: '',
    fat: '',
  })
  const [nf, setNf] = useState({
    name: '',
    kcal: '',
    protein: '',
    carbs: '',
    fat: '',
    portion_name: '',
    portion_g: '',
  })
  const key = useRef(uuid())
  const foods = useFoods(q)
  const recent = useRecentFoods()

  useEffect(() => {
    if (!open) return
    setMode('busca')
    setQ('')
    setFood(null)
    setManual({
      name: '',
      grams: '100',
      kcal: '',
      protein: '',
      carbs: '',
      fat: '',
    })
    key.current = uuid()
  }, [open])

  const add = usePatientMutation(
    (base, body: Record<string, unknown>) =>
      post(`${base}/meals`, {
        client_uuid: key.current,
        local_date: date,
        meal,
        ...body,
      }),
    {
      onSuccess: () => {
        haptic('success')
        key.current = uuid()
        toast(`Adicionado em ${mealLabel}.`, 'success')
        onClose()
      },
    },
  )

  const createFood = async () => {
    const kcal = parseDecimal(nf.kcal)
    if (nf.name.trim().length < 2 || kcal === null) {
      toast('Informe nome e calorias por 100 g.', 'warning')
      return
    }
    try {
      const f = await post<Food>(`${P(pid)}/foods`, {
        name: nf.name.trim(),
        kcal,
        protein: parseDecimal(nf.protein) ?? 0,
        carbs: parseDecimal(nf.carbs) ?? 0,
        fat: parseDecimal(nf.fat) ?? 0,
        portion_name: nf.portion_name.trim() || null,
        portion_g: parseDecimal(nf.portion_g),
      })
      void qc.invalidateQueries({ queryKey: ['foods'] })
      setFood(f)
      setGrams(f.portion_g ?? 100)
      setMode('busca')
      setNf({
        name: '',
        kcal: '',
        protein: '',
        carbs: '',
        fat: '',
        portion_name: '',
        portion_g: '',
      })
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  const list = q.trim().length >= 2 ? (foods.data ?? []) : (recent.data ?? [])
  const factor = grams / 100

  return (
    <Sheet open={open} onClose={onClose} title={`Adicionar em ${mealLabel}`} size="full">
      {!food && (
        <Segmented
          label="Como adicionar"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'busca', label: 'Buscar' },
            { value: 'manual', label: 'Manual' },
            { value: 'novo', label: 'Cadastrar' },
          ]}
        />
      )}

      {food ? (
        <div className="food-pick">
          <div>
            <strong className="food-name">{food.name}</strong>
            <span className="faint small block">
              {food.group} · por 100 g: {fmtNum(food.kcal, 0)} kcal · {FOOD_SOURCE[food.source] ?? food.source}
            </span>
          </div>
          <Stepper label="Quantidade" value={grams} onChange={setGrams} step={10} min={5} max={2000} unit="g" big />
          {food.portion_g ? (
            <div className="chip-row">
              <Chip selected={grams === food.portion_g} onClick={() => setGrams(food.portion_g ?? 100)}>
                {food.portion_name ?? '1 porção'} ({fmtNum(food.portion_g, 0)} g)
              </Chip>
              <Chip selected={grams === food.portion_g * 2} onClick={() => setGrams((food.portion_g ?? 50) * 2)}>
                2 porções ({fmtNum(food.portion_g * 2, 0)} g)
              </Chip>
            </div>
          ) : null}
          <div className="macro-row" aria-live="polite">
            <span>
              <strong>{fmtNum(food.kcal * factor, 0)}</strong> kcal
            </span>
            <span>P {fmtNum(food.protein * factor, 1)} g</span>
            <span>C {fmtNum(food.carbs * factor, 1)} g</span>
            <span>G {fmtNum(food.fat * factor, 1)} g</span>
          </div>
          <Button block size="lg" loading={add.isPending} onClick={() => add.mutate({ food_id: food.id, grams }, { onError: (e) => toast(errorMessage(e), 'error') })}>
            Adicionar
          </Button>
          <Button block variant="ghost" onClick={() => setFood(null)}>
            Escolher outro alimento
          </Button>
        </div>
      ) : mode === 'busca' ? (
        <div className="food-search">
          <div className="search-wrap">
            <Search size={18} aria-hidden className="search-icon" />
            <input
              className="input search-input"
              type="search"
              placeholder="Buscar alimento (ex.: arroz, frango)"
              aria-label="Buscar alimento"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoComplete="off"
              enterKeyHint="search"
            />
          </div>
          <p className="faint small">{q.trim().length >= 2 ? (foods.isFetching ? 'Buscando…' : `${list.length} resultados`) : 'Usados recentemente'}</p>
          <div className="list">
            {list.map((f) => (
              <button
                key={f.id}
                type="button"
                className="row"
                onClick={() => {
                  haptic('tap')
                  setFood(f)
                  setGrams(f.portion_g ?? 100)
                }}
              >
                <span className="row-text">
                  <span className="row-title">{f.name}</span>
                  <span className="row-sub">
                    {f.group} · {fmtNum(f.kcal, 0)} kcal/100 g{f.custom ? ' · seu' : ''}
                  </span>
                </span>
              </button>
            ))}
            {q.trim().length >= 2 && !foods.isFetching && list.length === 0 && (
              <Empty
                title="Nada encontrado"
                text="Tente outro nome ou cadastre o alimento."
                action={
                  <Button variant="secondary" onClick={() => setMode('novo')}>
                    Cadastrar alimento
                  </Button>
                }
              />
            )}
          </div>
        </div>
      ) : mode === 'manual' ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            const kcal = parseDecimal(manual.kcal)
            const g = parseDecimal(manual.grams)
            if (!manual.name.trim() || kcal === null || !g) {
              toast('Informe nome, quantidade e calorias.', 'warning')
              return
            }
            add.mutate(
              {
                name: manual.name.trim(),
                grams: g,
                kcal,
                protein: parseDecimal(manual.protein),
                carbs: parseDecimal(manual.carbs),
                fat: parseDecimal(manual.fat),
              },
              { onError: (er) => toast(errorMessage(er), 'error') },
            )
          }}
        >
          <Input label="O que comeu" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} required />
          <div className="grid-2">
            <Input label="Quantidade (g)" inputMode="decimal" value={manual.grams} onChange={(e) => setManual({ ...manual, grams: e.target.value })} />
            <Input label="Calorias (kcal)" inputMode="decimal" value={manual.kcal} onChange={(e) => setManual({ ...manual, kcal: e.target.value })} />
          </div>
          <div className="grid-3">
            <Input label="Proteína (g)" inputMode="decimal" value={manual.protein} onChange={(e) => setManual({ ...manual, protein: e.target.value })} />
            <Input label="Carbo (g)" inputMode="decimal" value={manual.carbs} onChange={(e) => setManual({ ...manual, carbs: e.target.value })} />
            <Input label="Gordura (g)" inputMode="decimal" value={manual.fat} onChange={(e) => setManual({ ...manual, fat: e.target.value })} />
          </div>
          <Button type="submit" block size="lg" loading={add.isPending}>
            Adicionar
          </Button>
        </form>
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void createFood()
          }}
        >
          <p className="small faint">Valores por 100 g (veja a tabela nutricional da embalagem).</p>
          <Input label="Nome do alimento" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} required />
          <div className="grid-2">
            <Input label="Calorias (kcal)" inputMode="decimal" value={nf.kcal} onChange={(e) => setNf({ ...nf, kcal: e.target.value })} required />
            <Input label="Proteína (g)" inputMode="decimal" value={nf.protein} onChange={(e) => setNf({ ...nf, protein: e.target.value })} />
            <Input label="Carboidratos (g)" inputMode="decimal" value={nf.carbs} onChange={(e) => setNf({ ...nf, carbs: e.target.value })} />
            <Input label="Gorduras (g)" inputMode="decimal" value={nf.fat} onChange={(e) => setNf({ ...nf, fat: e.target.value })} />
          </div>
          <div className="grid-2">
            <Input label="Porção (nome)" placeholder="ex.: 1 pote" value={nf.portion_name} onChange={(e) => setNf({ ...nf, portion_name: e.target.value })} />
            <Input label="Porção (g)" inputMode="decimal" value={nf.portion_g} onChange={(e) => setNf({ ...nf, portion_g: e.target.value })} />
          </div>
          <Button type="submit" block size="lg">
            Salvar e escolher
          </Button>
        </form>
      )}
    </Sheet>
  )
}

// ------------------------------------------------------------------ metas

function TargetsSheet({ open, onClose, target, isSelf }: { open: boolean; onClose: () => void; target: NutritionTarget | null; isSelf: boolean }) {
  const toast = useToast()
  const init = () => ({
    kcal: target?.kcal?.toString() ?? '',
    protein_g: target?.protein_g?.toString() ?? '',
    carbs_g: target?.carbs_g?.toString() ?? '',
    fat_g: target?.fat_g?.toString() ?? '',
    water_ml: target?.water_ml?.toString() ?? '',
    author_name: '',
    note: '',
  })
  const [f, setF] = useState(init)
  useEffect(() => {
    if (open) setF(init())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const int = (s: string) => {
    const v = parseDecimal(s)
    return v === null ? null : Math.round(v)
  }
  const save = usePatientMutation(
    (base, _: void) =>
      put(`${base}/nutrition/targets`, {
        kcal: int(f.kcal),
        protein_g: int(f.protein_g),
        carbs_g: int(f.carbs_g),
        fat_g: int(f.fat_g),
        water_ml: int(f.water_ml),
        author_name: f.author_name.trim() || null,
        note: f.note.trim() || null,
      }),
    {
      onSuccess: () => {
        toast('Metas salvas.', 'success')
        onClose()
      },
    },
  )
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Metas diárias"
      footer={
        <Button
          block
          size="lg"
          loading={save.isPending}
          onClick={() =>
            save.mutate(undefined, {
              onError: (e) => toast(errorMessage(e), 'error'),
            })
          }
        >
          Salvar metas
        </Button>
      }
    >
      <div className="form">
        <div className="grid-2">
          <Input label="Calorias (kcal)" inputMode="numeric" value={f.kcal} onChange={(e) => setF({ ...f, kcal: e.target.value })} />
          <Input label="Água (ml)" inputMode="numeric" value={f.water_ml} onChange={(e) => setF({ ...f, water_ml: e.target.value })} />
          <Input label="Proteína (g)" inputMode="numeric" value={f.protein_g} onChange={(e) => setF({ ...f, protein_g: e.target.value })} />
          <Input label="Carboidratos (g)" inputMode="numeric" value={f.carbs_g} onChange={(e) => setF({ ...f, carbs_g: e.target.value })} />
          <Input label="Gorduras (g)" inputMode="numeric" value={f.fat_g} onChange={(e) => setF({ ...f, fat_g: e.target.value })} />
        </div>
        {isSelf && (
          <Input
            label="Quem definiu (opcional)"
            placeholder="ex.: Dra. Ana, nutricionista"
            hint="Sem nome, a meta aparece como “Relatada por você”."
            value={f.author_name}
            onChange={(e) => setF({ ...f, author_name: e.target.value })}
          />
        )}
        <TextArea label="Observação" rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </div>
    </Sheet>
  )
}

// ------------------------------------------------------------------ plano alimentar

interface MealDraft {
  key: string
  label: string
  time: string
  items: string
  notes: string
}

const DEFAULT_MEALS: MealDraft[] = [
  { key: 'cafe', label: 'Café da manhã', time: '07:00', items: '', notes: '' },
  { key: 'almoco', label: 'Almoço', time: '12:30', items: '', notes: '' },
  {
    key: 'lanche_tarde',
    label: 'Lanche da tarde',
    time: '16:00',
    items: '',
    notes: '',
  },
  { key: 'jantar', label: 'Jantar', time: '20:00', items: '', notes: '' },
]

function MealPlanSheet({ open, onClose, plan, isSelf }: { open: boolean; onClose: () => void; plan: MealPlan | null; isSelf: boolean }) {
  const toast = useToast()
  const [title, setTitle] = useState('Plano alimentar')
  const [meals, setMeals] = useState<MealDraft[]>(DEFAULT_MEALS)
  const [sups, setSups] = useState<{ name: string; dose: string; time: string }[]>([])
  const [notes, setNotes] = useState('')
  const [author, setAuthor] = useState('')

  useOpenEffect(open, () => {
    setTitle(plan?.title ?? 'Plano alimentar')
    setMeals(
      plan?.meals.length
        ? plan.meals.map((m) => ({
            key: m.key,
            label: m.label,
            time: m.time ?? '',
            items: m.items.join('\n'),
            notes: m.notes ?? '',
          }))
        : DEFAULT_MEALS,
    )
    setSups(
      plan?.supplements.map((s) => ({
        name: s.name,
        dose: s.dose ?? '',
        time: s.time ?? '',
      })) ?? [],
    )
    setNotes(plan?.notes ?? '')
    setAuthor('')
  })

  const setMeal = (i: number, patch: Partial<MealDraft>) => setMeals((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)))
  const save = usePatientMutation(
    (base, _: void) =>
      put(`${base}/meal-plan`, {
        title: title.trim() || 'Plano alimentar',
        meals: meals
          .filter((m) => m.label.trim())
          .map((m, i) => ({
            key: m.key || `refeicao_${i + 1}`,
            label: m.label.trim(),
            time: m.time.trim() || null,
            items: m.items
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
            notes: m.notes.trim() || null,
          })),
        supplements: sups
          .filter((s) => s.name.trim())
          .map((s) => ({
            name: s.name.trim(),
            dose: s.dose.trim() || null,
            time: s.time.trim() || null,
          })),
        notes: notes.trim() || null,
        author_name: author.trim() || null,
      }),
    {
      onSuccess: () => {
        toast('Plano alimentar salvo.', 'success')
        onClose()
      },
    },
  )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Plano alimentar"
      size="full"
      footer={
        <Button
          block
          size="lg"
          loading={save.isPending}
          onClick={() =>
            save.mutate(undefined, {
              onError: (e) => toast(errorMessage(e), 'error'),
            })
          }
        >
          Salvar plano
        </Button>
      }
    >
      <div className="form">
        <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} />
        {meals.map((m, i) => (
          <fieldset key={i} className="fieldset">
            <legend>{m.label || `Refeição ${i + 1}`}</legend>
            <div className="grid-2">
              <Input label="Nome" value={m.label} onChange={(e) => setMeal(i, { label: e.target.value })} />
              <Input label="Horário" type="time" value={m.time} onChange={(e) => setMeal(i, { time: e.target.value })} />
            </div>
            <TextArea label="Itens (um por linha)" rows={3} value={m.items} onChange={(e) => setMeal(i, { items: e.target.value })} />
            <Input label="Observação" value={m.notes} onChange={(e) => setMeal(i, { notes: e.target.value })} />
            <Button variant="ghost" size="sm" onClick={() => setMeals((ms) => ms.filter((_, j) => j !== i))}>
              Remover refeição
            </Button>
          </fieldset>
        ))}
        <Button
          variant="secondary"
          icon={<Plus size={18} aria-hidden />}
          onClick={() =>
            setMeals((ms) => [
              ...ms,
              {
                key: `refeicao_${Date.now().toString(36)}`,
                label: '',
                time: '',
                items: '',
                notes: '',
              },
            ])
          }
        >
          Adicionar refeição
        </Button>

        <fieldset className="fieldset">
          <legend>Suplementos</legend>
          {sups.map((s, i) => (
            <div key={i} className="grid-3">
              <Input label="Nome" value={s.name} onChange={(e) => setSups((xs) => xs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <Input label="Dose" value={s.dose} onChange={(e) => setSups((xs) => xs.map((x, j) => (j === i ? { ...x, dose: e.target.value } : x)))} />
              <Input label="Quando" value={s.time} onChange={(e) => setSups((xs) => xs.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)))} />
            </div>
          ))}
          <Button variant="ghost" size="sm" icon={<Plus size={16} aria-hidden />} onClick={() => setSups((xs) => [...xs, { name: '', dose: '', time: '' }])}>
            Suplemento
          </Button>
        </fieldset>

        <TextArea label="Observações gerais" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        {isSelf && <Input label="Passado por (opcional)" placeholder="ex.: Dra. Ana, nutricionista" value={author} onChange={(e) => setAuthor(e.target.value)} />}
      </div>
    </Sheet>
  )
}
