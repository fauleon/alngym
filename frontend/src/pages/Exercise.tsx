import { ExecutionAdjustmentForm } from '../components/Guidance'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Camera, ExternalLink, Link as LinkIcon, MessageSquareWarning, Pencil, Settings, ShieldCheck, Sparkles, Trash, Wind } from 'lucide-react'
import { api, errorMessage } from '../api/client'
import { del, P, post, useAccess, useVariant, usePatientMutation } from '../api/hooks'
import type { Can, VariantDetail } from '../api/types'
import { AppBar, Button, ConfirmSheet, ErrorBlock, IconButton, LoadingBlock, Page, Pill, Section, Segmented } from '../components/ui'
import { ExerciseFigure, type FigureMode } from '../components/Figure'
import { DecisionPanel, StatusBadge } from '../components/status'
import { ClearanceSheet, EquipmentSheet, LinkSheet, ReviewSheet } from '../components/ExerciseSheets'
import { setText } from './week/Evolution'
import { fmtDate, MUSCLE_LABELS, WEEKDAYS_TITLE } from '../lib/format'
import { prepareImage } from '../lib/image'
import { haptic } from '../lib/device'
import { useBase, usePid } from '../state/patient'
import { useToast } from '../state/toast'

type Stage = 'animate' | 'start' | 'end' | 'compare'

export default function Exercise() {
  const { vid } = useParams()
  const q = useVariant(vid)
  const access = useAccess()
  const base = useBase()

  useEffect(() => {
    if (q.data) document.title = `${q.data.variant.name} · ALN Gym`
  }, [q.data])

  return (
    <>
      <AppBar title={q.data?.variant.name ?? 'Exercício'} subtitle={q.data?.variant.alias ?? q.data?.variant.group} back={true} />
      <Page>
        {q.isPending ? (
          <LoadingBlock rows={4} />
        ) : q.isError || !q.data ? (
          <ErrorBlock error={q.error} retry={() => void q.refetch()} />
        ) : (
          <ExerciseBody d={q.data} can={access.data?.can} isSelf={access.data?.is_self ?? !base} accompanied={access.data?.accompanied ?? false} />
        )}
      </Page>
    </>
  )
}

function ExerciseBody({ d, can, isSelf, accompanied }: { d: VariantDetail; can?: Can; isSelf: boolean; accompanied: boolean }) {
  const v = d.variant
  const base = useBase()
  const pid = usePid()
  const toast = useToast()
  const [stage, setStage] = useState<Stage>('animate')
  const [sheet, setSheet] = useState<null | 'clearance' | 'review' | 'equipment' | 'link'>(null)
  const [removePhoto, setRemovePhoto] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const dec = d.decision
  const blocked = dec.state === 'red' || dec.state === 'hold'
  const currentEq = d.equipment.find((e) => e.gym_id === d.current_gym_id) ?? d.equipment.find((e) => e.gym_id === null) ?? null
  const canRecord = isSelf ? !accompanied && !!can?.record_clearance : !!can?.publish_clearance
  const needsClearance = ['CLEARANCE_MISSING', 'CLEARANCE_PENDING', 'CLEARANCE_EXPIRED', 'DOSE_ABOVE_LIMIT'].includes(dec.reason_code)

  const upload = usePatientMutation(async (b, file: File) => {
    const blob = await prepareImage(file)
    const fd = new FormData()
    fd.append('file', blob, 'foto.jpg')
    fd.append('variant_id', v.id)
    if (d.current_gym_id) fd.append('gym_id', d.current_gym_id)
    return api(`${b}/media`, { method: 'POST', form: fd })
  })
  const delPhoto = usePatientMutation((b, id: string) => del(`${b}/media/${id}`))
  const delLink = usePatientMutation((b, id: string) => del(`${b}/links/${id}`))
  const decide = usePatientMutation((b, x: { key: string; decision: 'accept' | 'decline' }) => post<{ status: string; message?: string }>(`${b}/suggestions/decide`, x))

  const caption =
    stage === 'start' ? `Início: ${v.setup[0] ?? 'posição inicial'}` : stage === 'end' ? `Fim: ${v.execution[0] ?? 'posição final'}` : stage === 'compare' ? 'Contorno claro = início · figura cheia = fim' : null

  const decisionPanel = (
    <DecisionPanel
      decision={dec}
      actions={
        <>
          {canRecord && needsClearance && !blocked && (
            <Button size="sm" variant="secondary" icon={<ShieldCheck size={16} aria-hidden />} onClick={() => setSheet('clearance')}>
              {isSelf ? 'Registrar liberação' : 'Publicar liberação'}
            </Button>
          )}
          {isSelf && can?.request_review && dec.state !== 'green' && dec.state !== 'hold' && (
            <Button size="sm" variant="secondary" icon={<MessageSquareWarning size={16} aria-hidden />} onClick={() => setSheet('review')}>
              Pedir revisão
            </Button>
          )}
          {(dec.reason_code === 'EQUIPMENT_DIFFERENT' || dec.reason_code === 'EQUIPMENT_UNAVAILABLE') && can?.manage_gyms && (
            <Button size="sm" variant="secondary" icon={<Settings size={16} aria-hidden />} onClick={() => setSheet('equipment')}>
              Ajustar aparelho
            </Button>
          )}
        </>
      }
    />
  )

  return (
    <>
      {blocked && decisionPanel}
      {isSelf && <ExecutionAdjustmentForm decision={dec} />}

      <div className="fig-stage">
        <ExerciseFigure figure={v.figure} muscles={v.muscles} mode={stage as FigureMode} markers={stage !== 'animate' || v.markers.length > 0} label={`Demonstração: ${v.name}`} />
      </div>
      <Segmented<Stage>
        label="Visualização"
        className="fig-stage-seg"
        value={stage}
        onChange={setStage}
        options={[
          { value: 'animate', label: 'Movimento' },
          { value: 'start', label: 'Início' },
          { value: 'end', label: 'Fim' },
        ]}
      />
      {caption && <p className="fig-caption">{caption}</p>}

      <div className="row-wrap">
        <StatusBadge state={dec.state} />
        <Pill>{v.group}</Pill>
        <Pill>{v.equipment}</Pill>
        {v.muscles.map((m) => (
          <Pill key={m} tone="brand">
            {MUSCLE_LABELS[m] ?? m}
          </Pill>
        ))}
      </div>

      {!blocked && decisionPanel}

      {v.markers.length > 0 && (
        <Section title="Pontos de ajuste">
          <div className="card marker-list">
            {v.markers.map((m) => (
              <div key={m.n} className="marker-item">
                <span className="marker-num">{m.n}</span>
                <span className="grow">{m.label}</span>
                {currentEq?.settings.find((s) => s.label === m.label) && <strong>{currentEq.settings.find((s) => s.label === m.label)?.value}</strong>}
              </div>
            ))}
          </div>
        </Section>
      )}

      {(d.plan_days.length > 0 || d.item) && (
        <Section title="Na sua ficha">
          <div className="list">
            {d.plan_days.map((p) => (
              <div key={p.item_id} className="row">
                <span className="row-text">
                  <span className="row-title">{WEEKDAYS_TITLE[p.weekday]}</span>
                  <span className="row-sub">
                    {p.dose.rest_text ? `Descanso ${p.dose.rest_text}` : 'Sem descanso definido'}
                    {p.optional ? ' · opcional' : ''}
                    {p.dose.load_note ? ` · ${p.dose.load_note}` : ''}
                  </span>
                </span>
                <span className="row-trailing dose-big">{p.dose.text}</span>
              </div>
            ))}
          </div>
          {d.item?.notes && <p className="note">{d.item.notes}</p>}
        </Section>
      )}

      {d.suggestions.length > 0 && isSelf && (
        <Section title="Sugestão de progressão">
          {d.suggestions.map((s) => (
            <div key={s.key} className="card suggestion">
              <div className="row-wrap">
                <Sparkles size={18} aria-hidden />
                <strong>
                  {s.from_text} → {s.to_text}
                </strong>
              </div>
              <p className="muted">{s.message}</p>
              <div className="btn-row">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={decide.isPending}
                  onClick={() => decide.mutate({ key: s.key, decision: 'decline' }, { onSuccess: () => toast('Mantido como está.', 'info') })}
                >
                  Manter
                </Button>
                <Button
                  size="sm"
                  loading={decide.isPending}
                  onClick={() =>
                    decide.mutate(
                      { key: s.key, decision: 'accept' },
                      {
                        onSuccess: (r) => toast(r.status === 'requested' ? 'Pedido enviado à equipe para aprovar.' : 'Progressão aplicada à ficha.', 'success'),
                        onError: (e) => toast(errorMessage(e), 'error'),
                      },
                    )
                  }
                >
                  {accompanied ? 'Pedir à equipe' : 'Aceitar'}
                </Button>
              </div>
            </div>
          ))}
        </Section>
      )}

      <Section
        title="Aparelho"
        action={
          can?.manage_gyms ? (
            <button type="button" className="section-link" onClick={() => setSheet('equipment')}>
              <Pencil size={15} aria-hidden /> Editar
            </button>
          ) : undefined
        }
      >
        {d.equipment.length === 0 ? (
          <p className="muted">Nenhuma regulagem salva. Anote altura do banco, encosto e posição para não perder tempo na próxima vez.</p>
        ) : (
          <div className="stack-sm">
            {d.equipment.map((e) => (
              <div key={e.id} className="card card-tight">
                <div className="spread">
                  <strong>{e.gym_name}</strong>
                  {e.availability && (
                    <Pill tone={e.availability === 'available' ? 'green' : e.availability === 'different' ? 'yellow' : 'red'}>
                      {e.availability === 'available' ? 'Igual' : e.availability === 'different' ? 'Modelo diferente' : 'Não tem'}
                    </Pill>
                  )}
                </div>
                {e.model && <p className="faint">{e.model}</p>}
                {e.settings.length > 0 && (
                  <dl className="kv">
                    {e.settings.map((s) => (
                      <div key={s.label} className="kv-row">
                        <dt>{s.label}</dt>
                        <dd>{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {e.notes && <p className="small muted">{e.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Como fazer">
        <div className="card stack">
          {v.setup.length > 0 && (
            <div className="stack-sm">
              <h3 className="mini-title">Preparação</h3>
              <ol className="steps">
                {v.setup.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
          )}
          {v.execution.length > 0 && (
            <div className="stack-sm">
              <h3 className="mini-title">Execução</h3>
              <ol className="steps">
                {v.execution.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
          )}
          {v.breathing && (
            <p className="breath">
              <Wind size={17} aria-hidden /> {v.breathing}
            </p>
          )}
        </div>
      </Section>

      {v.cues.length > 0 && (
        <Section title="Dúvidas comuns">
          <div className="stack-sm">
            {v.cues.map((c) => (
              <div key={c.q} className="cue">
                <p className="cue-q">{c.q}</p>
                <p className="cue-a">{c.a}</p>
              </div>
            ))}
          </div>
        </Section>
      )}

      {v.safety && (
        <div className="state-panel s-yellow">
          <p>{v.safety}</p>
        </div>
      )}

      <Section
        title="Fotos do aparelho"
        action={
          can?.manage_gyms ? (
            <button type="button" className="section-link" onClick={() => fileRef.current?.click()}>
              <Camera size={15} aria-hidden /> Adicionar
            </button>
          ) : undefined
        }
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f)
              upload.mutate(f, {
                onSuccess: () => {
                  haptic('success')
                  toast('Foto salva.', 'success')
                },
                onError: (err) => toast(errorMessage(err), 'error'),
              })
          }}
        />
        {d.photos.length === 0 ? (
          <p className="muted">{upload.isPending ? 'Enviando foto…' : 'Fotografe o aparelho e a regulagem para identificar rápido na academia.'}</p>
        ) : (
          <div className="photo-grid">
            {d.photos.map((p) => (
              <figure key={p.id} className="photo">
                <img src={`/api${P(pid)}/media/${p.id}`} alt={`Foto do aparelho de ${v.name}`} loading="lazy" />
                {can?.manage_gyms && (
                  <IconButton label="Remover foto" className="photo-del" onClick={() => setRemovePhoto(p.id)}>
                    <Trash size={16} aria-hidden />
                  </IconButton>
                )}
              </figure>
            ))}
            {upload.isPending && <div className="photo photo-loading" aria-label="Enviando" />}
          </div>
        )}
      </Section>

      <Section
        title="Vídeos e links"
        action={
          can?.manage_gyms ? (
            <button type="button" className="section-link" onClick={() => setSheet('link')}>
              <LinkIcon size={15} aria-hidden /> Adicionar
            </button>
          ) : undefined
        }
      >
        {d.links.length === 0 ? (
          <p className="muted">Guarde aqui o vídeo que a fisio ou o professor mandou.</p>
        ) : (
          <div className="list">
            {d.links.map((l) => (
              <div key={l.id} className="row">
                <a className="row-text" href={l.url} target="_blank" rel="noreferrer noopener">
                  <span className="row-title">
                    {l.title} <ExternalLink size={13} aria-hidden />
                  </span>
                  <span className="row-sub">{new URL(l.url).hostname}</span>
                </a>
                {can?.manage_gyms && (
                  <IconButton label="Remover link" onClick={() => delLink.mutate(l.id)}>
                    <Trash size={16} aria-hidden />
                  </IconButton>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>

      {d.history.length > 0 && (
        <Section
          title="Últimas sessões"
          action={
            <Link className="section-link" to={`${base}/semana?aba=evolucao`} viewTransition>
              Evolução
            </Link>
          }
        >
          <div className="list">
            {d.history.slice(0, 6).map((h) => (
              <Link key={h.session_id} className="row" to={`${base}/historico/${h.session_id}`} viewTransition>
                <span className="row-text">
                  <span className="row-title">
                    {fmtDate(h.date)}
                    {h.gym_name ? ` · ${h.gym_name}` : ''}
                  </span>
                  <span className="row-sub">{h.sets.length ? h.sets.map(setText).join('  ·  ') : 'sem séries'}</span>
                </span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {d.alternatives.length > 0 && (
        <Section title="Alternativas">
          <div className="list">
            {d.alternatives.map((a) => (
              <Link key={a.id} className="row" to={`${base}/exercicio/${a.id}`} viewTransition>
                <span className="row-icon alt-thumb" aria-hidden>
                  <ExerciseFigure figure={a.figure} mode="static" crop />
                </span>
                <span className="row-text">
                  <span className="row-title">{a.name}</span>
                  <span className="row-sub">{a.decision.label}</span>
                </span>
                <StatusBadge state={a.decision.state} />
              </Link>
            ))}
          </div>
          <p className="faint">Só variantes liberadas para você podem ser iniciadas no treino.</p>
        </Section>
      )}

      {(d.evidence?.length ?? 0) > 0 && (
        <Section title="Ver fonte">
          {v.limit && <p className="muted">{v.limit}</p>}
          <ul className="evidence-list">
            {d.evidence!.map((e) => (
              <li key={e.id}>
                <strong>{e.id}</strong> · {e.text}
                <span className="block small faint">
                  {e.title}
                  {e.year ? ` (${e.year})` : ''}
                  {e.url && (
                    <>
                      {' · '}
                      <a href={e.url} target="_blank" rel="noreferrer noopener">
                        abrir
                      </a>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="faint small">Conteúdo do catálogo, aguardando confirmação do seu profissional.</p>
        </Section>
      )}

      <ClearanceSheet open={sheet === 'clearance'} onClose={() => setSheet(null)} variant={v} pending={d.clearance} isSelf={isSelf} />
      <ReviewSheet open={sheet === 'review'} onClose={() => setSheet(null)} variant={v} defaultKind={dec.reason_code.startsWith('EQUIPMENT') ? 'equipment' : 'clearance_request'} />
      <EquipmentSheet open={sheet === 'equipment'} onClose={() => setSheet(null)} variant={v} markers={v.markers} current={currentEq} gymId={d.current_gym_id} />
      <LinkSheet open={sheet === 'link'} onClose={() => setSheet(null)} variantId={v.id} />
      <ConfirmSheet
        open={removePhoto !== null}
        onClose={() => setRemovePhoto(null)}
        title="Remover foto?"
        confirmLabel="Remover"
        danger
        loading={delPhoto.isPending}
        onConfirm={() => removePhoto && delPhoto.mutate(removePhoto, { onSuccess: () => setRemovePhoto(null) })}
      />
    </>
  )
}
