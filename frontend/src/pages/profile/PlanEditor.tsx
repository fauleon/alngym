import { ScheduleEditor } from './ScheduleEditor'
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ClipboardCheck, History, Pencil, Plus, Search, Star, Trash, Upload } from 'lucide-react'
import { del, patch, post, put, useAccess, useDraftDiff, useLibrary, usePatientMutation, usePlan, usePlanVersion, useWeek } from '../../api/hooks'
import { ApiError, errorMessage } from '../../api/client'
import type { PlanDay, PlanItem, PlanVersion } from '../../api/types'
import { AppBar, Button, ConfirmSheet, Empty, ErrorBlock, IconButton, Input, LoadingBlock, Page, Pill, Section, Select, Sheet, Switch, TextArea } from '../../components/ui'
import { STATE_META, StateDot } from '../../components/status'
import { fmtDate, pluralWord, todayIn, WEEKDAYS_SHORT, WEEKDAYS_TITLE } from '../../lib/format'
import { haptic } from '../../lib/device'
import { useBase } from '../../state/patient'
import { CheckSheet, ProfileButton, ProfileSheet, TemplatesSection, UndoButton, WarningsConfirm } from './PlanExtras'
import type { RuleIssue } from '../../api/types'
import { useToast } from '../../state/toast'

function dayOf(v: PlanVersion | null | undefined, wd: number): PlanDay {
  return v?.days.find((d) => d.weekday === wd) ?? { weekday: wd, focus: 'Descanso', note: null, items: [] }
}

export default function PlanEditor() {
  const access = useAccess()
  const base = useBase()
  const toast = useToast()
  const q = usePlan()
  const o = q.data
  const draft = o?.draft ?? null
  const shown = draft ?? o?.current ?? null
  const [wd, setWd] = useState(() => (new Date().getDay() + 6) % 7)
  const [sheet, setSheet] = useState<null | { kind: 'add' } | { kind: 'dose'; item: PlanItem } | { kind: 'publish' } | { kind: 'discard' } | { kind: 'version'; n: number } | { kind: 'remove'; item: PlanItem } | { kind: 'check' } | { kind: 'profile' }>(null)
  const fail = (e: unknown) => toast(errorMessage(e), 'error')

  useEffect(() => {
    document.title = 'Ficha · ALN Gym'
  }, [])

  const open = usePatientMutation((b, _: void) => post<PlanVersion>(`${b}/plan/draft`), { onSuccess: () => toast('Rascunho aberto. Nada muda no treino até você publicar.', 'info') })
  const move = usePatientMutation((b, v: { id: string; direction: 'up' | 'down' }) => post(`${b}/plan/draft/items/${v.id}/move`, { direction: v.direction }), { onSuccess: () => haptic('tap') })
  const remove = usePatientMutation((b, id: string) => del(`${b}/plan/draft/items/${id}`), { onSuccess: () => setSheet(null) })
  const discard = usePatientMutation((b, _: void) => del(`${b}/plan/draft`), {
    onSuccess: () => {
      setSheet(null)
      toast('Rascunho descartado.', 'info')
    },
  })

  const currentInfo = o?.versions.find((v) => v.is_current)
  const day = dayOf(shown, wd)

  return (
    <>
      <AppBar title="Ficha de treino" subtitle={base ? access.data?.patient.display_name : undefined} back={base || '/perfil'} />
      <Page>
        {q.isPending && <LoadingBlock rows={5} />}
        {q.isError && <ErrorBlock error={q.error} retry={() => void q.refetch()} />}
        {o && (
          <>
            <div className={`plan-status ${draft ? 'is-draft' : ''}`}>
              {draft ? (
                <>
                  <strong>Rascunho da versão {draft.number}</strong>
                  <span className="small">Baseado na versão {draft.base_number ?? '—'}. O treino continua seguindo a versão em vigor até você publicar.</span>
                  <div className="row-wrap">
                    <Button size="sm" variant="secondary" icon={<ClipboardCheck size={16} aria-hidden />} onClick={() => setSheet({ kind: 'check' })}>
                      Conferir
                    </Button>
                    <Button size="sm" icon={<Upload size={16} aria-hidden />} onClick={() => setSheet({ kind: 'publish' })}>
                      Revisar e publicar
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setSheet({ kind: 'discard' })}>
                      Descartar
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <strong>{o.plan?.name ?? 'Ficha'}</strong>
                  <span className="small">
                    {currentInfo ? `Versão ${currentInfo.number} em vigor desde ${fmtDate(currentInfo.effective_from)} · ${currentInfo.author_name}` : 'Nenhuma versão publicada.'}
                  </span>
                  {o.upcoming.map((u) => (
                    <span key={u.number} className="small">
                      Versão {u.number} começa em {fmtDate(u.effective_from)} ({u.author_name})
                    </span>
                  ))}
                  {shown?.program && <span className="small">Programa de 4 semanas desde {fmtDate(shown.program.start)}{shown.needs_review ? ' · marcado para o profissional revisar' : ''}</span>}
                  {o.can_edit ? (
                    <div className="row-wrap">
                      <Button size="sm" icon={<Pencil size={16} aria-hidden />} loading={open.isPending} onClick={() => open.mutate(undefined, { onError: fail })}>
                        Editar ficha
                      </Button>
                      <UndoButton latest={o.latest_number ?? 0} />
                    </div>
                  ) : (
                    <span className="small faint">{access.data?.is_self ? 'Sua ficha é editada pela equipe que acompanha você.' : 'Seu acesso permite ver a ficha, sem editar.'}</span>
                  )}
                </>
              )}
            </div>

            {draft && <ScheduleEditor draft={draft} />}
            <div className="day-tabs" role="tablist" aria-label="Dia da semana">
              {WEEKDAYS_SHORT.map((label, i) => {
                const d = dayOf(shown, i)
                return (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    aria-selected={i === wd}
                    className={`day-tab ${i === wd ? 'is-on' : ''} ${d.items.length ? '' : 'is-rest'}`}
                    onClick={() => setWd(i)}
                    aria-label={`${WEEKDAYS_TITLE[i]}: ${d.items.length ? `${d.items.length} ${pluralWord(d.items.length, 'exercício', 'exercícios')}` : 'descanso'}`}
                  >
                    <span>{label}</span>
                    <small>{d.items.length || '–'}</small>
                  </button>
                )
              })}
            </div>

            {draft ? (
              <DayEditor key={`${draft.id}-${wd}`} day={day} />
            ) : (
              <div className="day-head">
                <h2 className="section-title">{WEEKDAYS_TITLE[wd]}</h2>
                <p className="faint">{day.focus}</p>
                {day.note && <p className="small">{day.note}</p>}
              </div>
            )}

            {day.items.length === 0 ? (
              <Empty title="Dia de descanso" text={draft ? 'Adicione exercícios para transformar em dia de treino.' : undefined} />
            ) : (
              <ol className="plan-items-list">
                {day.items.map((it, i) => (
                  <li key={it.id} className="plan-item">
                    <span className="plan-item-n">{i + 1}</span>
                    <div className="plan-item-body">
                      <strong>
                        {it.dose.essential && <Star size={13} aria-label="essencial" className="ico-star" />} {it.variant.name} {it.optional && <Pill>opcional</Pill>}
                        {it.variant.base_color === 'amarelo' && <Pill tone="yellow">precaução</Pill>}
                      </strong>
                      {it.variant.limit && it.variant.base_color === 'amarelo' && <span className="small faint">{it.variant.limit}</span>}
                      <span className="small">
                        {it.dose.text}
                        {it.dose.rest_text ? ` · descanso ${it.dose.rest_text}` : ''}
                      </span>
                      {it.dose.load_note && <span className="small faint">{it.dose.load_note}</span>}
                      {it.notes && <span className="small faint">{it.notes}</span>}
                    </div>
                    {draft && (
                      <div className="plan-item-actions">
                        <IconButton label={`Subir ${it.variant.name}`} disabled={i === 0} onClick={() => move.mutate({ id: it.id, direction: 'up' }, { onError: fail })}>
                          <ArrowUp size={16} aria-hidden />
                        </IconButton>
                        <IconButton label={`Descer ${it.variant.name}`} disabled={i === day.items.length - 1} onClick={() => move.mutate({ id: it.id, direction: 'down' }, { onError: fail })}>
                          <ArrowDown size={16} aria-hidden />
                        </IconButton>
                        <IconButton label={`Editar dose de ${it.variant.name}`} onClick={() => setSheet({ kind: 'dose', item: it })}>
                          <Pencil size={16} aria-hidden />
                        </IconButton>
                        <IconButton label={`Remover ${it.variant.name}`} onClick={() => setSheet({ kind: 'remove', item: it })}>
                          <Trash size={16} aria-hidden />
                        </IconButton>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}

            {draft && (
              <Button variant="secondary" block icon={<Plus size={18} aria-hidden />} onClick={() => setSheet({ kind: 'add' })}>
                Adicionar exercício em {WEEKDAYS_TITLE[wd].toLowerCase()}
              </Button>
            )}

            <p className="small faint">Restrições e pausas valem sobre qualquer ficha: um exercício suspenso continua fora do treino mesmo se estiver aqui.</p>

            {o.can_edit && (
              <>
                <TemplatesSection hasDraft={!!draft} onProfile={() => setSheet({ kind: 'profile' })} />
                <ProfileButton onClick={() => setSheet({ kind: 'profile' })} />
              </>
            )}

            {o.versions.length > 0 && (
              <Section title="Versões publicadas">
                <div className="list">
                  {o.versions.map((v) => (
                    <button key={v.number} type="button" className="row" onClick={() => setSheet({ kind: 'version', n: v.number })}>
                      <span className="row-icon">
                        <History size={18} aria-hidden />
                      </span>
                      <span className="row-text">
                        <span className="row-title">
                          Versão {v.number} {v.is_current && <Pill tone="brand">em vigor</Pill>}
                        </span>
                        <span className="row-sub">
                          desde {fmtDate(v.effective_from)} · {v.author_name}
                          {v.note ? ` · ${v.note}` : ''}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </Section>
            )}
          </>
        )}
      </Page>

      <CheckSheet open={sheet?.kind === 'check'} onClose={() => setSheet(null)} />
      <ProfileSheet open={sheet?.kind === 'profile'} onClose={() => setSheet(null)} />
      <AddItemSheet open={sheet?.kind === 'add'} onClose={() => setSheet(null)} weekday={wd} existing={day.items.map((i) => i.variant.id)} />
      <DoseSheet item={sheet?.kind === 'dose' ? sheet.item : null} onClose={() => setSheet(null)} />
      <PublishSheet open={sheet?.kind === 'publish'} onClose={() => setSheet(null)} timezone={access.data?.patient.timezone} onDiscard={() => setSheet({ kind: 'discard' })} />
      <VersionSheet n={sheet?.kind === 'version' ? sheet.n : null} onClose={() => setSheet(null)} canEdit={!!o?.can_edit} hasDraft={!!draft} />
      <ConfirmSheet
        open={sheet?.kind === 'discard'}
        onClose={() => setSheet(null)}
        title="Descartar rascunho?"
        text="As mudanças não publicadas se perdem. A versão em vigor não muda."
        confirmLabel="Descartar"
        danger
        loading={discard.isPending}
        onConfirm={() => discard.mutate(undefined, { onError: fail })}
      />
      <ConfirmSheet
        open={sheet?.kind === 'remove'}
        onClose={() => setSheet(null)}
        title={sheet?.kind === 'remove' ? `Remover ${sheet.item.variant.name}?` : ''}
        text="Sai deste dia no rascunho."
        confirmLabel="Remover"
        danger
        loading={remove.isPending}
        onConfirm={() => sheet?.kind === 'remove' && remove.mutate(sheet.item.id, { onError: fail })}
      />
    </>
  )
}

function DayEditor({ day }: { day: PlanDay }) {
  const toast = useToast()
  const [focus, setFocus] = useState(day.focus)
  const [note, setNote] = useState(day.note ?? '')
  const dirty = focus !== day.focus || note !== (day.note ?? '')
  const save = usePatientMutation((b, _: void) => put(`${b}/plan/draft/days/${day.weekday}`, { focus: focus.trim() || 'Treino', note: note.trim() || null }), {
    onSuccess: () => toast('Dia atualizado.', 'success'),
  })
  return (
    <div className="day-editor form">
      <Input label={`Foco de ${WEEKDAYS_TITLE[day.weekday].toLowerCase()}`} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="ex.: Inferiores + core" />
      <TextArea label="Observação do dia" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      {dirty && (
        <Button size="sm" loading={save.isPending} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Salvar dia
        </Button>
      )}
    </div>
  )
}

function AddItemSheet({ open, onClose, weekday, existing }: { open: boolean; onClose: () => void; weekday: number; existing: string[] }) {
  const toast = useToast()
  const lib = useLibrary()
  const [q, setQ] = useState('')
  useEffect(() => {
    if (open) setQ('')
  }, [open])
  const add = usePatientMutation((b, variant_id: string) => post(`${b}/plan/draft/items`, { weekday, variant_id }), {
    onSuccess: () => {
      haptic('success')
      toast('Adicionado com a dose padrão — toque no lápis para ajustar.', 'success')
      onClose()
    },
  })
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const list = useMemo(() => {
    const t = norm(q.trim())
    return (lib.data ?? []).filter((v) => !t || norm(`${v.name} ${v.alias ?? ''} ${v.group}`).includes(t))
  }, [lib.data, q])
  return (
    <Sheet open={open} onClose={onClose} title={`Adicionar em ${WEEKDAYS_TITLE[weekday].toLowerCase()}`} size="full">
      <div className="search-wrap">
        <Search size={18} aria-hidden className="search-icon" />
        <input className="input search-input" type="search" placeholder="Buscar exercício" aria-label="Buscar exercício" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {lib.isPending ? (
        <LoadingBlock rows={4} />
      ) : (
        <div className="list">
          {list.map((v) => (
            <button key={v.id} type="button" className="row" disabled={existing.includes(v.id) || add.isPending} onClick={() => add.mutate(v.id, { onError: (e) => toast(redMessage(e), 'error') })}>
              <span className="row-icon">
                <StateDot state={v.decision.state} title={v.decision.label} />
              </span>
              <span className="row-text">
                <span className="row-title">{v.name}</span>
                <span className="row-sub">
                  {v.decision.label}
                  {existing.includes(v.id) ? ' · já está neste dia' : v.in_plan ? ' · na ficha em outro dia' : ''}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
      <p className="small faint">Vermelho não entra na ficha. Amarelo entra com o limite à vista e pede “Entendi o limite” antes de começar.</p>
    </Sheet>
  )
}

function redMessage(e: unknown): string {
  if (e instanceof ApiError && Array.isArray(e.data.substitutos) && e.data.substitutos.length) {
    const names = (e.data.substitutos as { name: string }[]).slice(0, 3).map((x) => x.name)
    return `${e.message} ${names.join(', ')}.`
  }
  return errorMessage(e)
}

const num = (s: string) => {
  const v = Number(s.replace(',', '.'))
  return s.trim() === '' || Number.isNaN(v) ? null : v
}
const str = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n))

function DoseSheet({ item, onClose }: { item: PlanItem | null; onClose: () => void }) {
  const toast = useToast()
  const kind = item?.variant.dose_kind ?? 'reps'
  const [f, setF] = useState<Record<string, string>>({})
  const [perSide, setPerSide] = useState(false)
  const [optional, setOptional] = useState(false)
  const [weekday, setWeekday] = useState(0)

  useEffect(() => {
    if (!item) return
    const d = item.dose
    setF({
      sets_min: str(d.sets_min),
      sets_max: str(d.sets_max),
      reps_min: str(d.reps_min),
      reps_max: str(d.reps_max),
      hold_s: str(d.hold_s),
      dur_min: d.duration_min_s ? String(Math.round(d.duration_min_s / 60)) : '',
      dur_max: d.duration_max_s ? String(Math.round(d.duration_max_s / 60)) : '',
      warmup: d.warmup_s ? String(Math.round(d.warmup_s / 60)) : '',
      rest_min: str(d.rest_s_min),
      rest_max: str(d.rest_s_max),
      load_kg: str(d.load_kg),
      load_note: d.load_note ?? '',
      notes: item.notes ?? '',
    })
    setPerSide(d.per_side)
    setOptional(item.optional)
    setWeekday(-1)
  }, [item])

  const set = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  const save = usePatientMutation(
    (b, _: void) => {
      const minutes = (s: string) => {
        const v = num(s)
        return v === null ? null : Math.round(v * 60)
      }
      const body: Record<string, unknown> = {
        optional,
        notes: f.notes.trim() || null,
        rest_s_min: num(f.rest_min),
        rest_s_max: num(f.rest_max),
      }
      if (kind === 'duration') {
        Object.assign(body, { duration_min_s: minutes(f.dur_min), duration_max_s: minutes(f.dur_max), warmup_s: minutes(f.warmup) })
      } else {
        Object.assign(body, { sets_min: num(f.sets_min), sets_max: num(f.sets_max), reps_min: num(f.reps_min), reps_max: num(f.reps_max), per_side: perSide })
        if (kind === 'hold') body.hold_s = num(f.hold_s)
        else Object.assign(body, { load_kg: num(f.load_kg), load_note: f.load_note.trim() || null })
      }
      if (weekday >= 0) body.weekday = weekday
      return patch(`${b}/plan/draft/items/${item?.id}`, body)
    },
    {
      onSuccess: () => {
        toast('Dose atualizada.', 'success')
        onClose()
      },
    },
  )

  return (
    <Sheet
      open={!!item}
      onClose={onClose}
      title={item?.variant.name ?? ''}
      size="full"
      footer={
        <Button block size="lg" loading={save.isPending} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Salvar
        </Button>
      }
    >
      <div className="form">
        {kind === 'duration' ? (
          <>
            <div className="grid-2">
              <Input label="Duração mínima (min)" inputMode="numeric" value={f.dur_min ?? ''} onChange={set('dur_min')} />
              <Input label="Duração máxima (min)" inputMode="numeric" value={f.dur_max ?? ''} onChange={set('dur_max')} />
            </div>
            <Input label="Aquecimento incluído (min)" inputMode="numeric" value={f.warmup ?? ''} onChange={set('warmup')} />
          </>
        ) : (
          <>
            <div className="grid-2">
              <Input label="Séries (mín.)" inputMode="numeric" value={f.sets_min ?? ''} onChange={set('sets_min')} />
              <Input label="Séries (máx.)" inputMode="numeric" value={f.sets_max ?? ''} onChange={set('sets_max')} />
              <Input label={kind === 'hold' ? 'Repetições da sustentação (mín.)' : 'Repetições (mín.)'} inputMode="numeric" value={f.reps_min ?? ''} onChange={set('reps_min')} />
              <Input label={kind === 'hold' ? 'Repetições (máx.)' : 'Repetições (máx.)'} inputMode="numeric" value={f.reps_max ?? ''} onChange={set('reps_max')} />
            </div>
            {kind === 'hold' && <Input label="Sustentar por (s)" inputMode="numeric" value={f.hold_s ?? ''} onChange={set('hold_s')} />}
            <Switch
              label={`Contar por ${item?.dose.side_label || 'lado'}`}
              hint="As séries e repetições valem para cada lado."
              checked={perSide}
              onChange={setPerSide}
            />
            {kind === 'reps' && (
              <div className="grid-2">
                <Input label="Carga (kg)" inputMode="decimal" value={f.load_kg ?? ''} onChange={set('load_kg')} />
                <Input label="Nota de carga" placeholder="ex.: leve, sem dor" value={f.load_note ?? ''} onChange={set('load_note')} />
              </div>
            )}
          </>
        )}
        <div className="grid-2">
          <Input label="Descanso mín. (s)" inputMode="numeric" value={f.rest_min ?? ''} onChange={set('rest_min')} />
          <Input label="Descanso máx. (s)" inputMode="numeric" value={f.rest_max ?? ''} onChange={set('rest_max')} />
        </div>
        <Switch label="Opcional" hint="Aparece como “se der tempo”; não conta como pendente." checked={optional} onChange={setOptional} />
        <Select label="Dia" value={String(weekday)} onChange={(e) => setWeekday(Number(e.target.value))}>
          <option value="-1">Manter no mesmo dia</option>
          {WEEKDAYS_TITLE.map((w, i) => (
            <option key={w} value={i}>
              Mover para {w.toLowerCase()}
            </option>
          ))}
        </Select>
        <TextArea label="Observação" rows={2} value={f.notes ?? ''} onChange={set('notes')} />
      </div>
    </Sheet>
  )
}

function PublishSheet({ open, onClose, timezone, onDiscard }: { open: boolean; onClose: () => void; timezone?: string; onDiscard: () => void }) {
  const toast = useToast()
  const diff = useDraftDiff(open)
  const today = timezone ? todayIn(timezone) : ''
  const [from, setFrom] = useState(today)
  const [note, setNote] = useState('')
  const [conflict, setConflict] = useState<string | null>(null)
  const [warn, setWarn] = useState<RuleIssue[] | null>(null)
  const [errs, setErrs] = useState<RuleIssue[] | null>(null)
  useEffect(() => {
    if (!open) return
    setFrom(today)
    setNote('')
    setConflict(null)
    setWarn(null)
    setErrs(null)
  }, [open, today])
  const publish = usePatientMutation((b, confirm: boolean) => post<PlanVersion>(`${b}/plan/draft/publish`, { effective_from: from, note: note.trim() || null, confirm_warnings: confirm }), {
    onSuccess: (v) => {
      haptic('success')
      setWarn(null)
      toast(`Versão ${v.number} publicada. Vale a partir de ${fmtDate(v.effective_from)}.`, 'success')
      onClose()
    },
  })
  const onPublishError = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'VERSION_CONFLICT') return setConflict(e.message)
    if (e instanceof ApiError && e.code === 'CONFIRMAR_AVISOS') return setWarn((e.data.avisos as RuleIssue[]) ?? [])
    if (e instanceof ApiError && Array.isArray(e.data.erros)) {
      setErrs(e.data.erros as RuleIssue[])
      return toast(e.message, 'error')
    }
    toast(errorMessage(e), 'error')
  }
  const d = diff.data
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Publicar nova versão"
      size="full"
      footer={
        conflict || d?.conflict ? (
          <Button block size="lg" variant="secondary" onClick={onDiscard}>
            Descartar rascunho
          </Button>
        ) : (
          <Button
            block
            size="lg"
            loading={publish.isPending}
            disabled={!from || !d || d.changes.length === 0}
            onClick={() =>
              publish.mutate(false, { onError: onPublishError })
            }
          >
            Publicar
          </Button>
        )
      }
    >
      {diff.isPending ? (
        <LoadingBlock rows={3} />
      ) : !d ? (
        <ErrorBlock error={diff.error} />
      ) : (
        <div className="form">
          {(conflict || d.conflict) && (
            <div className="state-panel s-yellow" role="alert">
              <p>{conflict ?? `O plano mudou enquanto você editava (versão ${d.latest_number} publicada).`} Descarte este rascunho e edite a partir da versão nova.</p>
            </div>
          )}
          {errs && errs.length > 0 && (
            <div className="state-panel s-red" role="alert">
              <p>Corrija antes de publicar:</p>
              <ul className="issue-list">
                {errs.map((x, i) => (
                  <li key={i}>
                    {x.dia !== undefined && x.dia !== null && <strong>{WEEKDAYS_TITLE[x.dia]} · </strong>}
                    {x.mensagem}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <h3 className="mini-title">O que muda</h3>
          {d.changes.length === 0 ? (
            <p className="faint small">Nenhuma diferença em relação à versão {d.base_number}.</p>
          ) : (
            <ul className="diff-list">
              {d.changes.map((c, i) => (
                <li key={i} className={`diff-${c.type}`}>
                  {c.weekday !== undefined && <strong>{WEEKDAYS_SHORT[c.weekday]} · </strong>}
                  {c.text}
                </li>
              ))}
            </ul>
          )}
          {d.changes.length > 0 && <DraftEffects />}
          <Input label="Começa a valer em" type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
          <TextArea label="Nota da versão (opcional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex.: troca do agachamento pela cadeira extensora" />
          <p className="small faint">Versões publicadas não mudam depois: cada treino continua ligado à versão que usou.</p>
        </div>
      )}
      <WarningsConfirm issues={warn} onCancel={() => setWarn(null)} loading={publish.isPending} onConfirm={() => publish.mutate(true, { onError: onPublishError })} />
    </Sheet>
  )
}

/** Efeito do rascunho nas liberações: compara, item a item, a decisão de hoje com a do rascunho. */
function DraftEffects() {
  const current = useWeek()
  const preview = useWeek(undefined, 'draft')
  if (!current.data || !preview.data) return null
  const before = new Map(current.data.days.flatMap((d) => d.items).map((i) => [i.key, i.decision.state]))
  const effects = preview.data.days
    .flatMap((d) => d.items)
    .filter((i) => {
      const b = before.get(i.key)
      return b ? b !== i.decision.state : i.decision.state !== 'green'
    })
  if (effects.length === 0) return null
  return (
    <>
      <h3 className="mini-title">Efeito nas liberações</h3>
      <ul className="effect-list">
        {effects.map((i) => (
          <li key={i.key}>
            <StateDot state={i.decision.state} />
            <span>
              <strong>
                {WEEKDAYS_SHORT[i.weekday]} · {i.variant.name}
              </strong>
              : {before.has(i.key) ? 'passa a' : 'entra como'} “{STATE_META[i.decision.state].label}”
              <span className="block small faint">{i.decision.detail || i.decision.label}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function VersionSheet({ n, onClose, canEdit, hasDraft }: { n: number | null; onClose: () => void; canEdit: boolean; hasDraft: boolean }) {
  const toast = useToast()
  const q = usePlanVersion(n)
  const [confirm, setConfirm] = useState(false)
  const restore = usePatientMutation((b, num_: number) => post(`${b}/plan/versions/${num_}/restore`), {
    onSuccess: () => {
      setConfirm(false)
      toast('Versão copiada para um rascunho. Revise e publique.', 'success')
      onClose()
    },
  })
  const v = q.data
  return (
    <>
      <Sheet
        open={n !== null}
        onClose={onClose}
        title={n ? `Versão ${n}` : ''}
        size="full"
        footer={
          canEdit && v ? (
            <Button block variant="secondary" onClick={() => (hasDraft ? setConfirm(true) : restore.mutate(v.number, { onError: (e) => toast(errorMessage(e), 'error') }))} loading={restore.isPending}>
              Restaurar como rascunho
            </Button>
          ) : undefined
        }
      >
        {q.isPending ? (
          <LoadingBlock rows={4} />
        ) : !v ? (
          <ErrorBlock error={q.error} />
        ) : (
          <div className="version-view">
            <p className="small faint">
              {v.effective_from ? `Vigência desde ${fmtDate(v.effective_from)}` : ''} · {v.author_name}
              {v.note ? ` · ${v.note}` : ''}
            </p>
            {v.days
              .filter((d) => d.items.length)
              .map((d) => (
                <div key={d.weekday} className="version-day">
                  <strong>
                    {WEEKDAYS_TITLE[d.weekday]} · {d.focus}
                  </strong>
                  <ul>
                    {d.items.map((it) => (
                      <li key={it.id}>
                        {it.variant.name} — {it.dose.text}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Substituir o rascunho atual?"
        text="O rascunho em edição é trocado pelo conteúdo desta versão."
        confirmLabel="Substituir"
        danger
        loading={restore.isPending}
        onConfirm={() => n && restore.mutate(n, { onError: (e) => toast(errorMessage(e), 'error') })}
      />
    </>
  )
}
