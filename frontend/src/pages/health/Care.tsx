import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CalendarPlus, CalendarClock, Mail, MapPin, MessageCircle, Pencil, Phone, Plus, Share2, UserPlus, Video } from 'lucide-react'
import { del, P, patch, post, useAccess, useAppointments, useClearances, usePatientMutation, useTeam } from '../../api/hooks'
import { download, errorMessage } from '../../api/client'
import type { Appointment, Invite, Professional, Team } from '../../api/types'
import { Avatar, Button, Check, ConfirmSheet, Empty, ErrorBlock, Input, LoadingBlock, Pill, Section, Segmented, Select, Sheet, Switch, TextArea, useOpenEffect } from '../../components/ui'
import { fmtDate, fmtDateTime, isoDay, MONTHS_SHORT, SCOPE_LABELS, SPECIALTY_LABELS } from '../../lib/format'
import { copyText, mapsUrl, shareText, whatsappUrl } from '../../lib/device'
import { useBase, usePid } from '../../state/patient'
import { useToast } from '../../state/toast'

type ApptSheet = null | { mode: 'new' } | { mode: 'edit'; appt: Appointment } | { mode: 'outcome'; appt: Appointment }

export default function Care() {
  const access = useAccess()
  const pid = usePid()
  const base = useBase()
  const toast = useToast()
  const upcoming = useAppointments('upcoming')
  const past = useAppointments('past')
  const team = useTeam()
  const isSelf = !!access.data?.is_self
  const canManage = !!access.data?.can.manage_team
  const [appt, setAppt] = useState<ApptSheet>(null)
  const [pro, setPro] = useState<null | { mode: 'new' } | { mode: 'edit'; pro: Professional }>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [revoke, setRevoke] = useState<null | { kind: 'link' | 'invite'; id: string; name: string }>(null)
  const [showPast, setShowPast] = useState(false)

  const cancel = usePatientMutation((base, id: string) => patch(`${base}/appointments/${id}`, { status: 'cancelada' }), {
    onSuccess: () => toast('Consulta cancelada.', 'info'),
  })
  const revokeMut = usePatientMutation(
    (base, r: { kind: 'link' | 'invite'; id: string }) => post(r.kind === 'link' ? `${base}/links/${r.id}/revoke` : `${base}/invites/${r.id}/revoke`),
    {
      onSuccess: () => {
        toast('Acesso removido.', 'success')
        setRevoke(null)
      },
    },
  )

  const ics = (a: Appointment) =>
    download(`${P(pid)}/appointments/${a.id}/calendar.ics`, `consulta-${isoDay(new Date(a.starts_at))}.ics`).catch((e) => toast(errorMessage(e), 'error'))

  if (upcoming.isPending || team.isPending) return <LoadingBlock rows={4} />
  if (upcoming.isError) return <ErrorBlock error={upcoming.error} retry={() => void upcoming.refetch()} />
  const t = team.data

  return (
    <>
      <Section
        title="Próximas consultas"
        action={
          canManage ? (
            <Button size="sm" variant="secondary" icon={<Plus size={16} aria-hidden />} onClick={() => setAppt({ mode: 'new' })}>
              Agendar
            </Button>
          ) : undefined
        }
      >
        {upcoming.data.length === 0 ? (
          <Empty
            icon={<CalendarClock size={28} aria-hidden />}
            title="Nenhuma consulta marcada"
            text="Anote consultas com médico do esporte, fisioterapeuta ou nutricionista para levar perguntas e relatório prontos."
          />
        ) : (
          <div className="appt-list">
            {upcoming.data.map((a) => (
              <ApptCard
                key={a.id}
                a={a}
                onIcs={() => void ics(a)}
                onEdit={canManage ? () => setAppt({ mode: 'edit', appt: a }) : undefined}
                onDone={canManage ? () => setAppt({ mode: 'outcome', appt: a }) : undefined}
                onCancel={canManage ? () => cancel.mutate(a.id, { onError: (e) => toast(errorMessage(e), 'error') }) : undefined}
              />
            ))}
          </div>
        )}
        <p className="small faint">
          Antes da consulta, gere o <Link to={`${base}/relatorio`}>relatório do período</Link> com treino, sintomas e liberações.
        </p>
      </Section>

      {t && (isSelf || t.professionals.length > 0) && (
        <Section
          title="Equipe"
          action={
            canManage ? (
              <Button size="sm" variant="secondary" icon={<Plus size={16} aria-hidden />} onClick={() => setPro({ mode: 'new' })}>
                Profissional
              </Button>
            ) : undefined
          }
        >
          {t.accompanied && <p className="small">Você é acompanhado pela equipe: liberações e restrições são registradas por ela.</p>}
          {t.professionals.length === 0 ? (
            <p className="faint small">Cadastre médico do esporte, fisioterapeuta, nutricionista e educador físico para ter contato e consultas num lugar só.</p>
          ) : (
            <div className="pro-list">
              {t.professionals.map((p) => (
                <ProCard key={p.id} p={p} onEdit={canManage ? () => setPro({ mode: 'edit', pro: p }) : undefined} />
              ))}
            </div>
          )}
        </Section>
      )}

      {t && isSelf && (
        <Section
          title="Acesso da equipe ao app"
          action={
            <Button size="sm" variant="secondary" icon={<UserPlus size={16} aria-hidden />} onClick={() => setInviteOpen(true)}>
              Convidar
            </Button>
          }
        >
          <p className="small faint">O profissional convidado vê só o que você liberar. Você pode remover o acesso quando quiser.</p>
          <div className="list">
            {t.access.map((a) => (
              <div key={a.link_id} className="row">
                <span className="row-text">
                  <span className="row-title">{a.name}</span>
                  <span className="row-sub">
                    {a.specialty_label} · desde {fmtDate(a.since)}
                  </span>
                  <span className="scope-list">
                    {a.scopes.map((s) => (
                      <Pill key={s}>{SCOPE_LABELS[s] ?? s}</Pill>
                    ))}
                  </span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setRevoke({ kind: 'link', id: a.link_id, name: a.name })}>
                  Remover
                </Button>
              </div>
            ))}
            {t.invites.map((i) => (
              <div key={i.id} className="row">
                <span className="row-text">
                  <span className="row-title">{i.recipient_name}</span>
                  <span className="row-sub">
                    Convite pendente · {SPECIALTY_LABELS[i.specialty] ?? i.specialty} · vale até {fmtDate(i.expires_at)}
                  </span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setRevoke({ kind: 'invite', id: i.id, name: i.recipient_name })}>
                  Cancelar
                </Button>
              </div>
            ))}
            {t.access.length === 0 && t.invites.length === 0 && <p className="faint small">Ninguém tem acesso aos seus dados.</p>}
          </div>
        </Section>
      )}

      <Section title="Consultas anteriores">
        {!showPast ? (
          <Button variant="ghost" onClick={() => setShowPast(true)}>
            Mostrar histórico
          </Button>
        ) : past.isPending ? (
          <LoadingBlock rows={2} />
        ) : (past.data ?? []).length === 0 ? (
          <p className="faint small">Nenhuma consulta anterior.</p>
        ) : (
          <div className="appt-list">
            {past.data!.map((a) => (
              <ApptCard key={a.id} a={a} past onEdit={canManage ? () => setAppt({ mode: 'outcome', appt: a }) : undefined} />
            ))}
          </div>
        )}
      </Section>

      {t && (
        <>
          <ApptFormSheet state={appt} onClose={() => setAppt(null)} team={t} />
          <ProSheet state={pro} onClose={() => setPro(null)} team={t} />
          <InviteSheet open={inviteOpen} onClose={() => setInviteOpen(false)} team={t} />
        </>
      )}
      <ConfirmSheet
        open={!!revoke}
        onClose={() => setRevoke(null)}
        title={revoke?.kind === 'link' ? 'Remover acesso?' : 'Cancelar convite?'}
        text={revoke?.kind === 'link' ? `${revoke?.name} deixa de ver seus dados a partir de agora.` : `O link enviado para ${revoke?.name} deixa de funcionar.`}
        confirmLabel={revoke?.kind === 'link' ? 'Remover acesso' : 'Cancelar convite'}
        danger
        loading={revokeMut.isPending}
        onConfirm={() => revoke && revokeMut.mutate(revoke, { onError: (e) => toast(errorMessage(e), 'error') })}
      />
    </>
  )
}

function ApptCard({ a, past, onIcs, onEdit, onDone, onCancel }: { a: Appointment; past?: boolean; onIcs?: () => void; onEdit?: () => void; onDone?: () => void; onCancel?: () => void }) {
  const d = new Date(a.starts_at)
  return (
    <article className={`appt-card ${a.status === 'cancelada' ? 'is-cancelled' : ''}`}>
      <div className="appt-date" aria-hidden>
        <span className="appt-day">{d.getDate()}</span>
        <span className="appt-mon">{MONTHS_SHORT[d.getMonth()]}</span>
      </div>
      <div className="appt-body">
        <div className="appt-title">
          <strong>{a.professional?.name ?? 'Consulta'}</strong>
          {a.status !== 'agendada' && <Pill tone={a.status === 'realizada' ? 'green' : 'neutral'}>{a.status}</Pill>}
        </div>
        <span className="faint small block">
          {a.professional?.specialty_label ? `${a.professional.specialty_label} · ` : ''}
          {fmtDateTime(a.starts_at)} · {a.duration_min} min
        </span>
        <span className="small block">{a.mode === 'online' ? 'Online' : a.location || 'Presencial'}</span>
        {a.reason && <p className="small">{a.reason}</p>}
        {!past && a.prep.length > 0 && (
          <ul className="prep-list" aria-label="Levar para a consulta">
            {a.prep.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        )}
        {a.questions && (
          <details className="appt-q">
            <summary>Perguntas para a consulta</summary>
            <p className="pre-line small">{a.questions}</p>
          </details>
        )}
        {a.outcome && (
          <details className="appt-q" open={past}>
            <summary>O que foi decidido</summary>
            <p className="pre-line small">{a.outcome}</p>
          </details>
        )}
        <div className="appt-actions">
          {!past && onIcs && (
            <Button size="sm" variant="secondary" icon={<CalendarPlus size={16} aria-hidden />} onClick={onIcs}>
              Calendário
            </Button>
          )}
          {!past && a.mode === 'online' && a.url && (
            <a className="btn btn-secondary btn-sm" href={a.url} target="_blank" rel="noopener noreferrer">
              <Video size={16} aria-hidden /> <span className="btn-label">Entrar</span>
            </a>
          )}
          {!past && a.mode === 'presencial' && a.location && (
            <a className="btn btn-ghost btn-sm" href={mapsUrl(a.location)} target="_blank" rel="noopener noreferrer">
              <MapPin size={16} aria-hidden /> <span className="btn-label">Rota</span>
            </a>
          )}
          {onDone && a.status === 'agendada' && (
            <Button size="sm" variant="ghost" onClick={onDone}>
              Registrar resultado
            </Button>
          )}
          {onEdit && (
            <Button size="sm" variant="ghost" icon={<Pencil size={14} aria-hidden />} onClick={onEdit}>
              {past ? 'Anotar' : 'Editar'}
            </Button>
          )}
          {onCancel && a.status === 'agendada' && (
            <Button size="sm" variant="ghost" onClick={onCancel}>
              Cancelar
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}

function ProCard({ p, onEdit }: { p: Professional; onEdit?: () => void }) {
  return (
    <article className="pro-card">
      <Avatar name={p.name} size={44} />
      <div className="pro-body">
        <div className="appt-title">
          <strong>{p.name}</strong>
          {p.linked && <Pill tone="green">no app</Pill>}
        </div>
        <span className="faint small block">
          {p.specialty_label}
          {p.registry ? ` · ${p.registry}` : ''}
        </span>
        {p.clinic && <span className="small block">{p.clinic}</span>}
        <div className="appt-actions">
          {p.phone && (
            <a className="btn btn-secondary btn-sm" href={`tel:${p.phone.replace(/[^\d+]/g, '')}`}>
              <Phone size={16} aria-hidden /> <span className="btn-label">Ligar</span>
            </a>
          )}
          {p.phone && p.whatsapp && (
            <a className="btn btn-secondary btn-sm" href={whatsappUrl(p.phone)} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={16} aria-hidden /> <span className="btn-label">WhatsApp</span>
            </a>
          )}
          {p.email && (
            <a className="btn btn-ghost btn-sm" href={`mailto:${p.email}`}>
              <Mail size={16} aria-hidden /> <span className="btn-label">E-mail</span>
            </a>
          )}
          {p.tele_url && (
            <a className="btn btn-ghost btn-sm" href={p.tele_url} target="_blank" rel="noopener noreferrer">
              <Video size={16} aria-hidden /> <span className="btn-label">Teleconsulta</span>
            </a>
          )}
          {p.address && (
            <a className="btn btn-ghost btn-sm" href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer">
              <MapPin size={16} aria-hidden /> <span className="btn-label">Endereço</span>
            </a>
          )}
          {onEdit && (
            <Button size="sm" variant="ghost" icon={<Pencil size={14} aria-hidden />} onClick={onEdit}>
              Editar
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}

// ------------------------------------------------------------------ consulta

const PREP_SUGGESTIONS = ['Relatório do app (Perfil › Relatório)', 'Exames recentes', 'Lista de medicamentos', 'Roupa para avaliação física']

function localParts(iso?: string) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: iso ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '09:00' }
}

function ApptFormSheet({ state, onClose, team }: { state: ApptSheet; onClose: () => void; team: Team }) {
  const toast = useToast()
  const clearances = useClearances()
  const open = !!state
  const editing = state && state.mode !== 'new' ? state.appt : null
  const outcomeOnly = state?.mode === 'outcome'
  const [f, setF] = useState({ professional_id: '', date: '', time: '09:00', duration_min: '60', mode: 'presencial' as 'presencial' | 'online', location: '', url: '', reason: '', prep: [] as string[], questions: '', outcome: '' })
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    const p = localParts(editing?.starts_at)
    setF({
      professional_id: editing?.professional?.id ?? team.professionals[0]?.id ?? '',
      date: p.date,
      time: p.time,
      duration_min: String(editing?.duration_min ?? 60),
      mode: editing?.mode ?? 'presencial',
      location: editing?.location ?? '',
      url: editing?.url ?? '',
      reason: editing?.reason ?? '',
      prep: editing?.prep ?? [],
      questions: editing?.questions ?? '',
      outcome: editing?.outcome ?? '',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id])

  const pending = (clearances.data ?? []).filter((c) => c.status === 'pending')
  const save = usePatientMutation(
    (base, _: void) => {
      if (outcomeOnly && editing) return patch(`${base}/appointments/${editing.id}`, { status: 'realizada', outcome: f.outcome.trim() || null })
      const body = {
        professional_id: f.professional_id || null,
        starts_at: new Date(`${f.date}T${f.time || '09:00'}`).toISOString(),
        duration_min: Number(f.duration_min) || 60,
        mode: f.mode,
        location: f.mode === 'presencial' ? f.location.trim() || null : null,
        url: f.mode === 'online' ? f.url.trim() || null : null,
        reason: f.reason.trim() || null,
        prep: f.prep,
        questions: f.questions.trim() || null,
      }
      return editing ? patch(`${base}/appointments/${editing.id}`, body) : post(`${base}/appointments`, body)
    },
    {
      onSuccess: () => {
        toast(outcomeOnly ? 'Resultado registrado.' : 'Consulta salva.', 'success')
        onClose()
      },
    },
  )
  const remove = usePatientMutation((base, id: string) => del(`${base}/appointments/${id}`), {
    onSuccess: () => {
      setConfirmDelete(false)
      onClose()
    },
  })
  const fail = (e: unknown) => toast(errorMessage(e), 'error')

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={outcomeOnly ? 'Como foi a consulta' : editing ? 'Editar consulta' : 'Agendar consulta'}
        size="full"
        footer={
          <Button block size="lg" loading={save.isPending} onClick={() => save.mutate(undefined, { onError: fail })}>
            Salvar
          </Button>
        }
      >
        {outcomeOnly ? (
          <div className="form">
            <p className="small">Anote o que foi decidido: exercícios liberados, limites, exames pedidos, retorno. As liberações em si são registradas em Perfil › Liberações.</p>
            <TextArea label="O que foi decidido" rows={6} value={f.outcome} onChange={(e) => setF({ ...f, outcome: e.target.value })} autoFocus />
          </div>
        ) : (
          <div className="form">
            <Select label="Profissional" value={f.professional_id} onChange={(e) => setF({ ...f, professional_id: e.target.value })}>
              <option value="">Sem profissional cadastrado</option>
              {team.professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.specialty_label}
                </option>
              ))}
            </Select>
            <div className="grid-2">
              <Input label="Data" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required />
              <Input label="Hora" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} required />
            </div>
            <Select label="Duração" value={f.duration_min} onChange={(e) => setF({ ...f, duration_min: e.target.value })}>
              {[30, 45, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </Select>
            <Segmented
              label="Formato"
              value={f.mode}
              onChange={(mode) => setF({ ...f, mode })}
              options={[
                { value: 'presencial', label: 'Presencial' },
                { value: 'online', label: 'Online' },
              ]}
            />
            {f.mode === 'presencial' ? (
              <Input label="Local" placeholder="Clínica, endereço" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
            ) : (
              <Input label="Link da teleconsulta" type="url" placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
            )}
            <TextArea label="Motivo" rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
            <fieldset className="fieldset">
              <legend>Levar para a consulta</legend>
              {PREP_SUGGESTIONS.map((p) => (
                <Check key={p} checked={f.prep.includes(p)} onChange={(on) => setF({ ...f, prep: on ? [...f.prep, p] : f.prep.filter((x) => x !== p) })}>
                  {p}
                </Check>
              ))}
            </fieldset>
            <TextArea label="Perguntas" rows={4} value={f.questions} onChange={(e) => setF({ ...f, questions: e.target.value })} />
            {pending.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setF({
                    ...f,
                    questions: [f.questions.trim(), ...pending.map((c) => `Posso fazer ${c.variant.name}? Com quais limites?`)].filter(Boolean).join('\n'),
                  })
                }
              >
                {pending.length === 1 ? 'Incluir o exercício aguardando liberação' : `Incluir os ${pending.length} exercícios aguardando liberação`}
              </Button>
            )}
            {editing && (
              <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
                Excluir consulta
              </Button>
            )}
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Excluir consulta?"
        text="A consulta sai da agenda e do relatório."
        confirmLabel="Excluir"
        danger
        loading={remove.isPending}
        onConfirm={() => editing && remove.mutate(editing.id, { onError: fail })}
      />
    </>
  )
}

// ------------------------------------------------------------------ profissional

function ProSheet({ state, onClose, team }: { state: null | { mode: 'new' } | { mode: 'edit'; pro: Professional }; onClose: () => void; team: Team }) {
  const toast = useToast()
  const editing = state?.mode === 'edit' ? state.pro : null
  const empty = { name: '', specialty: 'medico_esporte', registry: '', phone: '', whatsapp: true, email: '', clinic: '', address: '', tele_url: '', notes: '' }
  const [f, setF] = useState(empty)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    if (!state) return
    setF(
      editing
        ? {
            name: editing.name,
            specialty: editing.specialty,
            registry: editing.registry ?? '',
            phone: editing.phone ?? '',
            whatsapp: editing.whatsapp,
            email: editing.email ?? '',
            clinic: editing.clinic ?? '',
            address: editing.address ?? '',
            tele_url: editing.tele_url ?? '',
            notes: editing.notes ?? '',
          }
        : empty,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])
  const n = (s: string) => s.trim() || null
  const save = usePatientMutation(
    (base, _: void) => {
      const body = { name: f.name.trim(), specialty: f.specialty, registry: n(f.registry), phone: n(f.phone), whatsapp: f.whatsapp, email: n(f.email), clinic: n(f.clinic), address: n(f.address), tele_url: n(f.tele_url), notes: n(f.notes) }
      return editing ? patch(`${base}/professionals/${editing.id}`, body) : post(`${base}/professionals`, body)
    },
    {
      onSuccess: () => {
        toast('Profissional salvo.', 'success')
        onClose()
      },
    },
  )
  const remove = usePatientMutation((base, id: string) => del(`${base}/professionals/${id}`), {
    onSuccess: () => {
      setConfirm(false)
      onClose()
    },
  })
  const fail = (e: unknown) => toast(errorMessage(e), 'error')
  return (
    <>
      <Sheet
        open={!!state}
        onClose={onClose}
        title={editing ? 'Editar profissional' : 'Novo profissional'}
        size="full"
        footer={
          <Button block size="lg" loading={save.isPending} disabled={f.name.trim().length < 2} onClick={() => save.mutate(undefined, { onError: fail })}>
            Salvar
          </Button>
        }
      >
        <div className="form">
          <Input label="Nome" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <Select label="Especialidade" value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>
            {team.specialties.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
          <Input label="Registro (CRM, CREFITO, CRN…)" value={f.registry} onChange={(e) => setF({ ...f, registry: e.target.value })} />
          <Input label="Telefone" type="tel" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <Switch label="Atende por WhatsApp" checked={f.whatsapp} onChange={(whatsapp) => setF({ ...f, whatsapp })} />
          <Input label="E-mail" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Input label="Clínica" value={f.clinic} onChange={(e) => setF({ ...f, clinic: e.target.value })} />
          <Input label="Endereço" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
          <Input label="Link de teleconsulta" type="url" placeholder="https://" value={f.tele_url} onChange={(e) => setF({ ...f, tele_url: e.target.value })} />
          <TextArea label="Observações" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          {editing && (
            <Button variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
              Remover da equipe
            </Button>
          )}
        </div>
      </Sheet>
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Remover profissional?"
        text="Consultas antigas continuam no histórico."
        confirmLabel="Remover"
        danger
        loading={remove.isPending}
        onConfirm={() => editing && remove.mutate(editing.id, { onError: fail })}
      />
    </>
  )
}

// ------------------------------------------------------------------ convite

function InviteSheet({ open, onClose, team }: { open: boolean; onClose: () => void; team: Team }) {
  const toast = useToast()
  const [proId, setProId] = useState('')
  const [name, setName] = useState('')
  const [specialty, setSpecialty] = useState('medico_esporte')
  const [scopes, setScopes] = useState<string[]>([])
  const [result, setResult] = useState<Invite | null>(null)

  useOpenEffect(open, () => {
    const first = team.professionals.find((p) => !p.linked)
    setProId(first?.id ?? '')
    setName(first?.name ?? '')
    const sp = first?.specialty ?? 'medico_esporte'
    setSpecialty(sp)
    setScopes(team.default_scopes[sp] ?? [])
    setResult(null)
  })

  const create = usePatientMutation(
    (base, _: void) => post<Invite>(`${base}/invites`, { care_professional_id: proId || null, recipient_name: name.trim(), specialty, scopes }),
    { onSuccess: (r) => setResult(r) },
  )

  const pickPro = (id: string) => {
    setProId(id)
    const p = team.professionals.find((x) => x.id === id)
    if (p) {
      setName(p.name)
      setSpecialty(p.specialty)
      setScopes(team.default_scopes[p.specialty] ?? [])
    }
  }

  const share = async () => {
    if (!result) return
    const r = await shareText('Convite ALN Gym', `${name}, este é o convite para acompanhar meus treinos no ALN Gym. O link vale uma vez, até ${fmtDate(result.expires_at)}.`, result.link)
    if (r === 'copied') toast('Convite copiado.', 'success')
  }

  return (
    <Sheet open={open} onClose={onClose} title="Convidar profissional" size="full">
      {result ? (
        <div className="form">
          <p>
            Envie este link para <strong>{name}</strong>. Ele vale uma única vez, até {fmtDate(result.expires_at)}.
          </p>
          <div className="code-box" aria-label="Link do convite">
            {result.link}
          </div>
          <Button block size="lg" icon={<Share2 size={18} aria-hidden />} onClick={() => void share()}>
            Compartilhar
          </Button>
          <Button
            block
            variant="secondary"
            onClick={async () => {
              if (await copyText(result.link)) toast('Link copiado.', 'success')
            }}
          >
            Copiar link
          </Button>
          <p className="small faint">Por segurança, o link não fica salvo no app. Se perder, cancele e gere outro.</p>
        </div>
      ) : (
        <div className="form">
          {team.professionals.length > 0 && (
            <Select label="Da sua equipe" value={proId} onChange={(e) => pickPro(e.target.value)}>
              <option value="">Outra pessoa</option>
              {team.professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.specialty_label}
                </option>
              ))}
            </Select>
          )}
          <Input label="Nome de quem vai receber" value={name} onChange={(e) => setName(e.target.value)} />
          <Select
            label="Especialidade"
            value={specialty}
            onChange={(e) => {
              setSpecialty(e.target.value)
              setScopes(team.default_scopes[e.target.value] ?? [])
            }}
          >
            {team.specialties.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
          <fieldset className="fieldset">
            <legend>O que essa pessoa poderá fazer</legend>
            {Object.keys(SCOPE_LABELS).map((s) => (
              <Check key={s} checked={scopes.includes(s)} onChange={(on) => setScopes(on ? [...scopes, s] : scopes.filter((x) => x !== s))}>
                {SCOPE_LABELS[s]}
              </Check>
            ))}
          </fieldset>
          <Button
            block
            size="lg"
            loading={create.isPending}
            disabled={name.trim().length < 2 || scopes.length === 0}
            onClick={() => create.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}
          >
            Gerar convite
          </Button>
        </div>
      )}
    </Sheet>
  )
}
