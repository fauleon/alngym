import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router'
import { CalendarX, ClipboardList, FileText, HeartPulse, MessageSquareWarning, OctagonAlert, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useAccess, useQueue, useWeek } from '../../api/hooks'
import type { QueueItem } from '../../api/types'
import { AppBar, Empty, ErrorBlock, ListRow, LoadingBlock, Page, Section } from '../../components/ui'
import { CountChips, WeekStrip } from '../../components/training'
import { fmtDateTime, REGION_LABELS } from '../../lib/format'
import { useBase } from '../../state/patient'

function target(base: string, it: QueueItem) {
  if (it.type === 'hold') return `${base}/clinico`
  if (it.type === 'review') return `${base}/clinico`
  return `${base}/historico/${it.ref_id}`
}

function icon(it: QueueItem) {
  if (it.type === 'hold') return <OctagonAlert size={20} aria-hidden />
  if (it.type === 'review') return it.priority <= 1 ? <TriangleAlert size={20} aria-hidden /> : <MessageSquareWarning size={20} aria-hidden />
  return <CalendarX size={20} aria-hidden />
}

export default function ProPatient() {
  const access = useAccess()
  const base = useBase()
  const navigate = useNavigate()
  const queue = useQueue()
  const can = access.data?.can
  const week = useWeek(undefined)
  const a = access.data

  useEffect(() => {
    if (a) document.title = `${a.patient.display_name} · ALN Gym`
  }, [a])

  const today = week.data?.days.find((d) => d.is_today)

  return (
    <>
      <AppBar title={a?.patient.display_name ?? 'Paciente'} subtitle={a ? `Regiões: ${a.patient.regions.map((r) => REGION_LABELS[r] ?? r).join(', ') || '—'}` : undefined} back="/pro" />
      <Page>
        {access.isError && <ErrorBlock error={access.error} retry={() => void access.refetch()} />}

        <Section title="Pendências">
          {queue.isPending ? (
            <LoadingBlock rows={3} />
          ) : queue.isError ? (
            <ErrorBlock error={queue.error} retry={() => void queue.refetch()} />
          ) : queue.data.length === 0 ? (
            <Empty title="Nada pendente" text="Pausas, pedidos de liberação, pioras e treinos interrompidos aparecem aqui por prioridade." />
          ) : (
            <div className="list queue-list">
              {queue.data.map((it) => (
                <Link key={`${it.type}-${it.ref_id}`} to={target(base, it)} viewTransition className={`row queue-row prio-${Math.min(it.priority, 3)}`}>
                  <span className="row-icon">{icon(it)}</span>
                  <span className="row-text">
                    <span className="row-title">{it.title}</span>
                    {it.detail && <span className="row-sub">{it.detail}</span>}
                    <span className="row-sub">{fmtDateTime(it.date)}</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Section>

        {can?.view_training && (
          <Section title="Semana">
            {week.isPending ? (
              <LoadingBlock rows={1} />
            ) : week.data ? (
              <>
                <WeekStrip days={week.data.days} selected={today?.date} onSelect={(d) => navigate(`${base}/semana?dia=${d}`)} />
                {today && (
                  <div className="row-between">
                    <span className="small">
                      Hoje: <strong>{today.focus}</strong>
                    </span>
                    <CountChips counts={today.counts} />
                  </div>
                )}
              </>
            ) : null}
          </Section>
        )}

        <Section title="Atalhos">
          <div className="list">
            {can?.view_training && <ListRow icon={<ShieldCheck size={20} aria-hidden />} title="Liberações e restrições" subtitle={can.publish_clearance ? 'Você pode liberar e restringir' : 'Somente leitura'} to={`${base}/clinico`} />}
            {can?.view_training && <ListRow icon={<ClipboardList size={20} aria-hidden />} title="Ficha de treino" subtitle={can.edit_plan ? 'Você pode editar e publicar versões' : 'Somente leitura'} to={`${base}/ficha`} />}
            {(can?.view_health || can?.view_nutrition) && <ListRow icon={<HeartPulse size={20} aria-hidden />} title="Saúde" subtitle="Sintomas, medidas, alimentação e consultas" to={`${base}/saude`} />}
            <ListRow icon={<FileText size={20} aria-hidden />} title="Relatório do período" subtitle="Para imprimir ou salvar em PDF" to={`${base}/relatorio`} />
          </div>
        </Section>
      </Page>
    </>
  )
}
