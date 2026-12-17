import { GuidanceForm } from '../../components/Guidance'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Ban, CircleCheck, OctagonAlert, Plus, TriangleAlert } from 'lucide-react'
import { post, useAccess, useActivities, useClearances, useHolds, useLibrary, usePatientMutation, useRestrictions, useReviews } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import type { Clearance, Hold, Restriction, Review } from '../../api/types'
import { AppBar, Button, Check, Empty, ErrorBlock, Input, LoadingBlock, Page, Pill, Section, Segmented, Select, Sheet, TextArea } from '../../components/ui'
import { ClearanceSheet } from '../../components/ExerciseSheets'
import { fmtDate, fmtDateTime, fmtKg, REGION_LABELS, SPECIALTY_LABELS, todayIn } from '../../lib/format'
import { haptic } from '../../lib/device'
import { useBase } from '../../state/patient'
import { useToast } from '../../state/toast'

const REVIEW_KIND: Record<string, string> = {
  pain_during: 'Piora durante o exercício',
  next_day_worse: 'Piora no dia seguinte',
  dose_above: 'Carga acima do limite',
  clearance_request: 'Pedido de liberação',
  progression: 'Sugestão de progressão',
  equipment: 'Equipamento',
  other: 'Outro pedido',
}

const stripPending = (t: string) => t.replace(/^\s*verde se liberado:?\s*/i, '')

function limitsText(c: Clearance) {
  const out: string[] = []
  if (c.max_sets || c.max_reps) out.push(`até ${c.max_sets ?? '—'} × ${c.max_reps ?? '—'}`)
  if (c.max_load_kg) out.push(`carga até ${fmtKg(c.max_load_kg)}`)
  if (c.max_duration_min) out.push(`até ${c.max_duration_min} min`)
  if (c.load_note) out.push(c.load_note)
  if (c.range_note) out.push(c.range_note)
  return out.join(' · ')
}

export default function Clinical() {
  const access = useAccess()
  const base = useBase()
  const [showOld, setShowOld] = useState(false)
  const clearances = useClearances(showOld)
  const restrictions = useRestrictions(showOld)
  const holds = useHolds()
  const reviews = useReviews('open')
  const [selected, setSelected] = useState<string[]>([])
  const [sheet, setSheet] = useState<
    | null
    | { kind: 'bulk' }
    | { kind: 'release'; hold: Hold }
    | { kind: 'revokeC'; c: Clearance }
    | { kind: 'revokeR'; r: Restriction }
    | { kind: 'restriction' }
    | { kind: 'resolve'; review: Review }
    | { kind: 'clearance'; c: Clearance }
  >(null)

  useEffect(() => {
    document.title = 'Liberações · ALN Gym'
  }, [])

  const a = access.data
  const can = a?.can
  const isSelf = !!a?.is_self
  const pending = useMemo(() => (clearances.data ?? []).filter((c) => c.status === 'pending'), [clearances.data])
  const active = (clearances.data ?? []).filter((c) => c.status === 'active')
  const revoked = (clearances.data ?? []).filter((c) => c.status === 'revoked')
  const activeHold = (holds.data ?? []).find((h) => h.status === 'active')
  const canConfirm = isSelf ? !!can?.record_clearance : !!can?.publish_clearance
  const canRevokeR = (r: Restriction) => (isSelf ? !a?.accompanied && r.source !== 'professional_review' : !!can?.publish_clearance)

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  return (
    <>
      <AppBar title="Liberações e restrições" subtitle={base ? a?.patient.display_name : undefined} back={base || '/perfil'} />
      <Page>
        {canConfirm && <GuidanceForm />}
        {(clearances.isPending || access.isPending) && <LoadingBlock rows={4} />}
        {clearances.isError && <ErrorBlock error={clearances.error} retry={() => void clearances.refetch()} />}

        {activeHold && (
          <div className="state-panel s-hold" role="alert">
            <div className="state-panel-title">
              <OctagonAlert size={22} aria-hidden /> Pausa por sintomas de alerta
            </div>
            <p>{activeHold.instruction}</p>
            <p className="small">
              Desde {fmtDateTime(activeHold.created_at)}
              {activeHold.reasons?.length ? ` · ${activeHold.reasons.join('; ')}` : ''}
            </p>
            {can?.release_hold ? (
              <div className="state-actions">
                <Button variant="secondary" onClick={() => setSheet({ kind: 'release', hold: activeHold })}>
                  Registrar reavaliação e liberar
                </Button>
              </div>
            ) : (
              <p className="small">A liberação é feita pela equipe que acompanha você, depois da reavaliação.</p>
            )}
          </div>
        )}

        {pending.length > 0 && (
          <Section title={`Aguardando liberação (${pending.length})`}>
            <p className="small">
              Vieram do guia importado como “verde se liberado”. Ficam em amarelo até alguém habilitado confirmar — {isSelf ? 'você registra quem liberou e quando.' : 'você pode confirmar como profissional.'}
            </p>
            {canConfirm ? (
              <>
                <div className="row-between">
                  <Check checked={selected.length === pending.length} onChange={(on) => setSelected(on ? pending.map((c) => c.variant.id) : [])}>
                    Selecionar todos
                  </Check>
                </div>
                <div className="list">
                  {pending.map((c) => (
                    <div key={c.id} className={`pending-row ${selected.includes(c.variant.id) ? 'is-on' : ''}`}>
                      <Check checked={selected.includes(c.variant.id)} onChange={() => toggle(c.variant.id)}>
                        <span>
                          <strong>{c.variant.name}</strong>
                          <span className="small faint block">{stripPending(c.conditions)}</span>
                        </span>
                      </Check>
                      <Button size="sm" variant="ghost" onClick={() => setSheet({ kind: 'clearance', c })}>
                        Com limites
                      </Button>
                    </div>
                  ))}
                </div>
                <Button block size="lg" icon={<CircleCheck size={20} aria-hidden />} disabled={selected.length === 0} onClick={() => setSheet({ kind: 'bulk' })}>
                  Confirmar {selected.length || ''} {selected.length === 1 ? 'liberação' : 'liberações'}
                </Button>
              </>
            ) : (
              <div className="list">
                {pending.map((c) => (
                  <Link key={c.id} to={`${base}/exercicio/${c.variant.id}`} viewTransition className="row">
                    <span className="row-icon s-yellow">
                      <TriangleAlert size={18} aria-hidden />
                    </span>
                    <span className="row-text">
                      <span className="row-title">{c.variant.name}</span>
                      <span className="row-sub">{stripPending(c.conditions)}</span>
                    </span>
                  </Link>
                ))}
                {isSelf && a?.accompanied && <p className="small">No modo acompanhado, a equipe confirma as liberações. Peça revisão pelo exercício.</p>}
              </div>
            )}
          </Section>
        )}

        {(reviews.data ?? []).length > 0 && (
          <Section title="Pedidos em aberto">
            <div className="list">
              {reviews.data!.map((r) => (
                <div key={r.id} className="review-row">
                  <div className="row-between">
                    <strong>{REVIEW_KIND[r.kind] ?? r.kind}</strong>
                    <span className="small faint">{fmtDate(r.created_at)}</span>
                  </div>
                  {r.variant && (
                    <Link to={`${base}/exercicio/${r.variant.id}`} className="small">
                      {r.variant.name}
                    </Link>
                  )}
                  <p className="small">{r.message}</p>
                  {can?.resolve_review && (
                    <Button size="sm" variant="secondary" onClick={() => setSheet({ kind: 'resolve', review: r })}>
                      Responder
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Section>
        )}

        <Section title="Liberados">
          {active.length === 0 ? (
            <p className="faint small">Nenhuma liberação registrada ainda.</p>
          ) : (
            <div className="list">
              {active.map((c) => (
                <div key={c.id} className={`clear-row ${c.expired ? 'is-expired' : ''}`}>
                  <div className="row-between">
                    <Link to={`${base}/exercicio/${c.variant.id}`} className="clear-name">
                      {c.variant.name}
                    </Link>
                    {c.expired ? <Pill tone="yellow">vencida</Pill> : <Pill tone="green">liberado</Pill>}
                  </div>
                  <p className="small">{c.conditions}</p>
                  {limitsText(c) && <p className="small faint">{limitsText(c)}</p>}
                  <p className="small faint">
                    {c.source_label}
                    {c.valid_until ? ` · até ${fmtDate(c.valid_until)}` : ''}
                  </p>
                  {(isSelf || can?.publish_clearance) && (
                    <Button size="sm" variant="ghost" onClick={() => setSheet({ kind: 'revokeC', c })}>
                      Revogar
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section
          title="Restrições"
          action={
            can?.record_restriction ? (
              <Button size="sm" variant="secondary" icon={<Plus size={16} aria-hidden />} onClick={() => setSheet({ kind: 'restriction' })}>
                Restrição
              </Button>
            ) : undefined
          }
        >
          {restrictions.isPending ? (
            <LoadingBlock rows={2} />
          ) : (restrictions.data ?? []).filter((r) => r.status === 'active').length === 0 ? (
            <p className="faint small">Nenhuma restrição ativa.</p>
          ) : (
            <div className="list">
              {restrictions.data!
                .filter((r) => r.status === 'active')
                .map((r) => (
                  <div key={r.id} className="clear-row is-red">
                    <div className="row-between">
                      <strong className="clear-name">
                        <Ban size={16} aria-hidden /> {r.label}
                      </strong>
                      <Pill tone="red">suspenso</Pill>
                    </div>
                    <p className="small">{r.reason}</p>
                    <p className="small faint">
                      {r.source_label}
                      {r.region ? ` · ${REGION_LABELS[r.region] ?? r.region}` : ''}
                      {r.valid_until ? ` · até ${fmtDate(r.valid_until)}` : ''}
                    </p>
                    {r.variants.length > 0 && <p className="small faint">Afeta: {r.variants.map((v) => v.name).join(', ')}</p>}
                    {canRevokeR(r) && (
                      <Button size="sm" variant="ghost" onClick={() => setSheet({ kind: 'revokeR', r })}>
                        Retirar restrição
                      </Button>
                    )}
                  </div>
                ))}
            </div>
          )}
        </Section>

        <Section title="Histórico">
          <Check checked={showOld} onChange={setShowOld}>
            Mostrar liberações e restrições encerradas
          </Check>
          {showOld && (
            <div className="list">
              {revoked.map((c) => (
                <div key={c.id} className="row">
                  <span className="row-text">
                    <span className="row-title">{c.variant.name} · liberação revogada</span>
                    <span className="row-sub">
                      {fmtDate(c.revoked_at)} · {c.revoked_reason}
                    </span>
                  </span>
                </div>
              ))}
              {(restrictions.data ?? [])
                .filter((r) => r.status === 'revoked')
                .map((r) => (
                  <div key={r.id} className="row">
                    <span className="row-text">
                      <span className="row-title">{r.label} · restrição retirada</span>
                      <span className="row-sub">
                        {fmtDate(r.revoked_at)} · {r.revoked_reason}
                      </span>
                    </span>
                  </div>
                ))}
              {(holds.data ?? [])
                .filter((h) => h.status === 'released')
                .map((h) => (
                  <div key={h.id} className="row">
                    <span className="row-text">
                      <span className="row-title">Pausa por sintomas · liberada</span>
                      <span className="row-sub">
                        {fmtDate(h.released_at)} · avaliado por {h.evaluator_name ?? '—'} em {fmtDate(h.evaluated_on)}
                      </span>
                    </span>
                  </div>
                ))}
              {revoked.length === 0 && (restrictions.data ?? []).every((r) => r.status !== 'revoked') && <p className="faint small">Nada encerrado.</p>}
            </div>
          )}
        </Section>

        {!clearances.isPending && active.length === 0 && pending.length === 0 && (restrictions.data ?? []).length === 0 && (
          <Empty title="Tudo em branco por aqui" text="Liberações e restrições registradas aparecem nesta tela e colorem a semana de treino." />
        )}
      </Page>

      <BulkSheet open={sheet?.kind === 'bulk'} onClose={() => setSheet(null)} ids={selected} isSelf={isSelf} onDone={() => setSelected([])} />
      {sheet?.kind === 'clearance' && <ClearanceSheet open onClose={() => setSheet(null)} variant={sheet.c.variant} pending={sheet.c} isSelf={isSelf} />}
      <ReleaseSheet hold={sheet?.kind === 'release' ? sheet.hold : null} onClose={() => setSheet(null)} today={a ? todayIn(a.patient.timezone) : ''} />
      <RevokeSheet
        target={sheet?.kind === 'revokeC' ? { kind: 'clearance', id: sheet.c.id, name: sheet.c.variant.name } : sheet?.kind === 'revokeR' ? { kind: 'restriction', id: sheet.r.id, name: sheet.r.label } : null}
        onClose={() => setSheet(null)}
      />
      <RestrictionSheet open={sheet?.kind === 'restriction'} onClose={() => setSheet(null)} isSelf={isSelf} />
      <ResolveSheet review={sheet?.kind === 'resolve' ? sheet.review : null} onClose={() => setSheet(null)} />
    </>
  )
}

// ------------------------------------------------------------------ confirmação em lote

function BulkSheet({ open, onClose, ids, isSelf, onDone }: { open: boolean; onClose: () => void; ids: string[]; isSelf: boolean; onDone: () => void }) {
  const toast = useToast()
  const [author, setAuthor] = useState('')
  const [specialty, setSpecialty] = useState('medico_esporte')
  const [until, setUntil] = useState('')
  const [attest, setAttest] = useState(false)
  useEffect(() => {
    if (open) setAttest(false)
  }, [open])
  const save = usePatientMutation(
    (base, _: void) =>
      post<Clearance[]>(`${base}/clearances/bulk`, {
        variant_ids: ids,
        author_name: isSelf ? author.trim() || null : null,
        author_specialty: isSelf ? specialty : null,
        valid_until: until || null,
        attest,
      }),
    {
      onSuccess: (r) => {
        haptic('success')
        toast(`${r.length} ${r.length === 1 ? 'exercício liberado' : 'exercícios liberados'}.`, 'success')
        onDone()
        onClose()
      },
    },
  )
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Confirmar ${ids.length} ${ids.length === 1 ? 'liberação' : 'liberações'}`}
      footer={
        <Button block size="lg" loading={save.isPending} disabled={isSelf && (!attest || author.trim().length < 2)} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Confirmar
        </Button>
      }
    >
      <div className="form">
        <p className="small">Cada exercício vira uma liberação com os limites da dose atual da ficha (séries, repetições e tempo). Para limites diferentes, use “Com limites” no exercício.</p>
        {isSelf && (
          <>
            <Input label="Quem liberou" placeholder="ex.: Dr. Paulo Lima" value={author} onChange={(e) => setAuthor(e.target.value)} />
            <Select label="Especialidade" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
              {Object.entries(SPECIALTY_LABELS).map(([id, l]) => (
                <option key={id} value={id}>
                  {l}
                </option>
              ))}
            </Select>
          </>
        )}
        <Input label="Válida até (opcional)" type="date" value={until} onChange={(e) => setUntil(e.target.value)} hint="Depois da data, o exercício volta para amarelo." />
        {isSelf && (
          <Check checked={attest} onChange={setAttest}>
            Recebi esta orientação de um profissional habilitado. A liberação aparece como “Relatada por você”.
          </Check>
        )}
      </div>
    </Sheet>
  )
}

// ------------------------------------------------------------------ liberar pausa

function ReleaseSheet({ hold, onClose, today }: { hold: Hold | null; onClose: () => void; today: string }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [on, setOn] = useState(today)
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    if (!hold) return
    setName('')
    setOn(today)
    setNote('')
    setConfirm(false)
  }, [hold, today])
  const save = usePatientMutation(
    (base, _: void) => post(`${base}/holds/${hold?.id}/release`, { evaluator_name: name.trim(), evaluated_on: on, decision_note: note.trim(), confirm }),
    {
      onSuccess: () => {
        toast('Pausa liberada. O treino volta a ficar disponível conforme as liberações.', 'success')
        onClose()
      },
    },
  )
  return (
    <Sheet
      open={!!hold}
      onClose={onClose}
      title="Liberar pausa"
      footer={
        <Button block size="lg" loading={save.isPending} disabled={!confirm || name.trim().length < 2 || note.trim().length < 3} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Liberar pausa
        </Button>
      }
    >
      <div className="form">
        <p className="small">Só libere depois de uma reavaliação presencial ou por teleconsulta.</p>
        <Input label="Quem avaliou" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="Data da avaliação" type="date" value={on} max={today} onChange={(e) => setOn(e.target.value)} />
        <TextArea label="O que foi decidido" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        <Check checked={confirm} onChange={setConfirm}>
          Confirmo que a reavaliação foi feita
        </Check>
      </div>
    </Sheet>
  )
}

// ------------------------------------------------------------------ revogar

function RevokeSheet({ target, onClose }: { target: null | { kind: 'clearance' | 'restriction'; id: string; name: string }; onClose: () => void }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  useEffect(() => {
    if (target) setReason('')
  }, [target])
  const save = usePatientMutation(
    (base, _: void) => post(`${base}/${target?.kind === 'clearance' ? 'clearances' : 'restrictions'}/${target?.id}/revoke`, { reason: reason.trim() }),
    {
      onSuccess: () => {
        toast(target?.kind === 'clearance' ? 'Liberação revogada: o exercício volta para amarelo.' : 'Restrição retirada.', 'success')
        onClose()
      },
    },
  )
  return (
    <Sheet
      open={!!target}
      onClose={onClose}
      title={target?.kind === 'clearance' ? `Revogar liberação de ${target?.name}` : `Retirar restrição: ${target?.name}`}
      footer={
        <Button block size="lg" variant={target?.kind === 'clearance' ? 'danger' : 'primary'} loading={save.isPending} disabled={reason.trim().length < 3} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Confirmar
        </Button>
      }
    >
      <TextArea label="Motivo" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
    </Sheet>
  )
}

// ------------------------------------------------------------------ nova restrição

function RestrictionSheet({ open, onClose, isSelf }: { open: boolean; onClose: () => void; isSelf: boolean }) {
  const toast = useToast()
  const library = useLibrary()
  const activities = useActivities()
  const [type, setType] = useState<'variant' | 'activity'>('variant')
  const [target, setTarget] = useState('')
  const [reason, setReason] = useState('')
  const [region, setRegion] = useState('')
  const [until, setUntil] = useState('')
  const [author, setAuthor] = useState('')
  const [specialty, setSpecialty] = useState('medico_esporte')
  useEffect(() => {
    if (!open) return
    setType('variant')
    setTarget('')
    setReason('')
    setRegion('')
    setUntil('')
  }, [open])
  const save = usePatientMutation(
    (base, _: void) =>
      post(`${base}/restrictions`, {
        target_type: type,
        target,
        reason: reason.trim(),
        region: region || null,
        valid_until: until || null,
        author_name: isSelf ? author.trim() || null : null,
        author_specialty: isSelf && author.trim() ? specialty : null,
      }),
    {
      onSuccess: () => {
        toast('Restrição registrada. O exercício fica vermelho e sai do treino.', 'success')
        onClose()
      },
    },
  )
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nova restrição"
      size="full"
      footer={
        <Button block size="lg" loading={save.isPending} disabled={!target || reason.trim().length < 3} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Registrar restrição
        </Button>
      }
    >
      <div className="form">
        <Segmented
          label="O que fica suspenso"
          value={type}
          onChange={(t) => {
            setType(t)
            setTarget('')
          }}
          options={[
            { value: 'variant', label: 'Exercício' },
            { value: 'activity', label: 'Atividade' },
          ]}
        />
        <Select label={type === 'variant' ? 'Exercício' : 'Atividade (ex.: corrida, impacto)'} value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Escolha…</option>
          {type === 'variant'
            ? (library.data ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))
            : (activities.data ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
        </Select>
        <TextArea label="Motivo" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ex.: orientação médica até nova avaliação" />
        <Select label="Região (opcional)" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">—</option>
          {Object.entries(REGION_LABELS).map(([id, l]) => (
            <option key={id} value={id}>
              {l}
            </option>
          ))}
        </Select>
        <Input label="Até (opcional)" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        {isSelf && (
          <>
            <Input label="Quem orientou (opcional)" value={author} onChange={(e) => setAuthor(e.target.value)} />
            {author.trim() && (
              <Select label="Especialidade" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
                {Object.entries(SPECIALTY_LABELS).map(([id, l]) => (
                  <option key={id} value={id}>
                    {l}
                  </option>
                ))}
              </Select>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}

// ------------------------------------------------------------------ responder pedido

function ResolveSheet({ review, onClose }: { review: Review | null; onClose: () => void }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [status, setStatus] = useState<'resolved' | 'declined'>('resolved')
  useEffect(() => {
    if (review) {
      setText('')
      setStatus('resolved')
    }
  }, [review])
  const save = usePatientMutation((base, _: void) => post(`${base}/reviews/${review?.id}/resolve`, { resolution: text.trim(), status }), {
    onSuccess: () => {
      toast('Resposta registrada.', 'success')
      onClose()
    },
  })
  return (
    <Sheet
      open={!!review}
      onClose={onClose}
      title={review ? REVIEW_KIND[review.kind] ?? 'Pedido' : ''}
      footer={
        <Button block size="lg" loading={save.isPending} disabled={text.trim().length < 3} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Registrar resposta
        </Button>
      }
    >
      <div className="form">
        {review && <p className="small">“{review.message}”</p>}
        <Segmented
          label="Decisão"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'resolved', label: 'Resolvido' },
            { value: 'declined', label: 'Não atendido' },
          ]}
        />
        <TextArea label="Resposta" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="small faint">Para liberar ou restringir o exercício, registre a liberação ou a restrição nesta tela.</p>
      </div>
    </Sheet>
  )
}
