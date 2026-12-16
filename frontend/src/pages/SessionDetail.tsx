import { useParams, useNavigate } from 'react-router'
import { OctagonAlert, Play } from 'lucide-react'
import { useAccess, useSession } from '../api/hooks'
import { AppBar, Button, ErrorBlock, LoadingBlock, Page, Pill, Section } from '../components/ui'
import { itemStatusInfo } from '../components/training'
import { setText } from './week/Evolution'
import { REASON_TEXT } from './runner/ItemPanel'
import { fmtDayLong, fmtDuration, fmtNum, fmtTime, REGION_LABELS } from '../lib/format'
import { useBase } from '../state/patient'

const REGION_STATUS: Record<string, string> = { habitual: 'como sempre', pior: 'pior', novo: 'sintoma novo', melhor: 'melhor', igual: 'igual' }

export default function SessionDetail() {
  const { sid } = useParams()
  const base = useBase()
  const navigate = useNavigate()
  const access = useAccess()
  const q = useSession(sid)
  const s = q.data

  return (
    <>
      <AppBar title={s ? fmtDayLong(s.local_date) : 'Treino'} subtitle={s?.gym?.name ?? undefined} back={`${base}/semana?aba=historico`} />
      <Page>
        {q.isPending && <LoadingBlock rows={4} />}
        {q.isError && <ErrorBlock error={q.error} retry={() => void q.refetch()} />}
        {s && (
          <>
            <div className="row-wrap">
              <Pill tone={s.status === 'finished' ? 'green' : s.status === 'open' ? 'brand' : 'yellow'}>
                {s.status === 'finished' ? 'Concluído' : s.status === 'open' ? 'Em andamento' : 'Interrompido'}
              </Pill>
              <span className="faint">
                {fmtTime(s.started_at)}
                {s.finished_at ? ` – ${fmtTime(s.finished_at)}` : ''}
              </span>
            </div>
            {s.interrupt_reason && <p className="small">Motivo: {REASON_TEXT[s.interrupt_reason] ?? s.interrupt_reason}</p>}

            {s.status === 'open' && access.data?.is_self && (
              <Button size="lg" block icon={<Play size={18} aria-hidden />} onClick={() => navigate(`/treino/${s.id}`)}>
                Voltar ao treino
              </Button>
            )}

            {s.hold && (
              <div className="state-panel s-hold" role="note">
                <div className="state-panel-title">
                  <OctagonAlert size={20} aria-hidden /> Pausa por sintomas de alerta
                </div>
                <p>{s.hold.instruction}</p>
              </div>
            )}

            <div className="stat-row">
              <div className="stat">
                <span className="stat-label">Duração</span>
                <span className="stat-value">{fmtDuration(s.totals.duration_s)}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Séries</span>
                <span className="stat-value">{s.totals.sets}</span>
              </div>
              <div className="stat">
                <span className="stat-label">{s.totals.cardio_min > 0 ? 'Cardio' : 'Volume'}</span>
                <span className="stat-value">
                  {s.totals.cardio_min > 0 ? `${fmtNum(s.totals.cardio_min, 0)} min` : `${fmtNum(s.totals.volume_kg, 0)} kg`}
                </span>
              </div>
            </div>

            <Section title="Exercícios">
              <div className="list">
                {s.items.map((it) => (
                  <div key={it.id} className="hist-item">
                    <div className="hist-item-head">
                      <strong>{it.variant.name}</strong>
                      <Pill tone={itemStatusInfo(it).tone}>{itemStatusInfo(it).label}</Pill>
                    </div>
                    {it.target.text && <span className="faint small">Meta: {it.target.text}</span>}
                    {it.sets.length > 0 ? (
                      <ol className="hist-sets">
                        {it.sets.map((st) => (
                          <li key={st.id} className={st.exceeded_limit ? 'is-over' : ''}>
                            {setText(st)}
                            {st.exceeded_limit && <span className="sr-only"> (acima do limite liberado)</span>}
                            {st.exceeded_limit && <span aria-hidden> · acima do limite</span>}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <span className="faint small">Sem séries registradas</span>
                    )}
                    {it.stop_reason && (
                      <span className="small">
                        Encerrado: {REASON_TEXT[it.stop_reason] ?? it.stop_reason}
                        {it.stop_note ? ` — ${it.stop_note}` : ''}
                      </span>
                    )}
                    {it.added && <span className="faint small">Adicionado durante o treino</span>}
                  </div>
                ))}
              </div>
            </Section>

            <Section title="Como foi o dia seguinte">
              {s.feedback ? (
                <div className="card">
                  {Object.entries(s.feedback.regions).length === 0 && <p className="small">Sem regiões informadas.</p>}
                  {Object.entries(s.feedback.regions).map(([r, v]) => (
                    <div key={r} className="kv-line">
                      <span>{REGION_LABELS[r] ?? r}</span>
                      <strong className={v.status === 'pior' || v.status === 'novo' ? 'text-warn' : ''}>
                        {v.status ? REGION_STATUS[v.status] ?? v.status : 'sem resposta'}
                        {v.pain !== null ? ` · dor ${v.pain}/10` : ''}
                      </strong>
                    </div>
                  ))}
                  {s.feedback.note && <p className="small">“{s.feedback.note}”</p>}
                </div>
              ) : (
                <p className="faint small">Sem retorno registrado. Sem resposta não é o mesmo que “sem sintomas”.</p>
              )}
            </Section>
          </>
        )}
      </Page>
    </>
  )
}
