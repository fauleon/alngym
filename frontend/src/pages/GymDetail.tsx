import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Clock, Globe, MapPin, Pencil, Phone, Star } from 'lucide-react'
import { del, patch, put, useAccess, useGym, useGyms, usePatientMutation, useWellhub } from '../api/hooks'
import { errorMessage } from '../api/client'
import { AppBar, Button, ConfirmSheet, ErrorBlock, IconButton, LoadingBlock, Page, Pill, Section } from '../components/ui'
import { ExerciseFigure } from '../components/Figure'
import { GymFormSheet, VisitSheet } from './gyms/GymSheets'
import { fmtDate, todayIn, VIA_LABELS } from '../lib/format'
import { haptic, mapsUrl } from '../lib/device'
import { useToast } from '../state/toast'

const AVAIL: Record<string, { label: string; tone: 'green' | 'yellow' | 'red' | 'neutral' }> = {
  available: { label: 'igual ao da ficha', tone: 'green' },
  different: { label: 'diferente', tone: 'yellow' },
  unavailable: { label: 'não tem', tone: 'red' },
}

export default function GymDetail() {
  const { gid } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const access = useAccess()
  const q = useGym(gid)
  const gyms = useGyms()
  const wellhub = useWellhub()
  const g = q.data
  const [sheet, setSheet] = useState<null | 'edit' | 'visit' | 'archive'>(null)
  const today = access.data ? todayIn(access.data.patient.timezone) : ''
  const fail = (e: unknown) => toast(errorMessage(e), 'error')

  useEffect(() => {
    if (g) document.title = `${g.name} · ALN Gym`
  }, [g])

  const fav = usePatientMutation((base, favorite: boolean) => patch(`${base}/gyms/${gid}`, { favorite }), { onSuccess: () => haptic('success') })
  const setCurrent = usePatientMutation((base, _: void) => put(`${base}/current-gym`, { gym_id: gid }), {
    onSuccess: () => toast('Academia atual definida.', 'success'),
  })
  const archive = usePatientMutation((base, _: void) => del(`${base}/gyms/${gid}`), {
    onSuccess: () => {
      toast('Academia arquivada. As visitas continuam no histórico.', 'info')
      navigate('/academias', { replace: true })
    },
  })
  const delVisit = usePatientMutation((base, id: string) => del(`${base}/visits/${id}`))

  return (
    <>
      <AppBar
        title={g?.name ?? 'Academia'}
        subtitle={g?.city ?? undefined}
        back="/academias"
        actions={
          g ? (
            <>
              <IconButton label={g.favorite ? 'Remover dos favoritos' : 'Marcar como favorita'} aria-pressed={g.favorite} onClick={() => fav.mutate(!g.favorite, { onError: fail })}>
                <Star size={20} aria-hidden fill={g.favorite ? 'currentColor' : 'none'} />
              </IconButton>
              <IconButton label="Editar academia" onClick={() => setSheet('edit')}>
                <Pencil size={18} aria-hidden />
              </IconButton>
            </>
          ) : undefined
        }
      />
      <Page>
        {q.isPending && <LoadingBlock rows={4} />}
        {q.isError && <ErrorBlock error={q.error} retry={() => void q.refetch()} />}
        {g && (
          <>
            <div className="row-wrap">
              {g.is_current ? (
                <Pill tone="brand">academia atual</Pill>
              ) : (
                <Button size="sm" variant="secondary" loading={setCurrent.isPending} onClick={() => setCurrent.mutate(undefined, { onError: fail })}>
                  Usar como academia atual
                </Button>
              )}
              <Button size="sm" onClick={() => setSheet('visit')}>
                Registrar visita
              </Button>
              {g.wellhub && <Pill>Wellhub{g.wellhub_tier ? ` · ${g.wellhub_tier}` : ''}</Pill>}
            </div>

            <div className="card gym-info">
              {g.address && (
                <a className="info-line" href={mapsUrl(`${g.name} ${g.address} ${g.city ?? ''}`, g.lat, g.lng)} target="_blank" rel="noopener noreferrer">
                  <MapPin size={18} aria-hidden />
                  <span>{g.address}</span>
                </a>
              )}
              {!g.address && g.lat !== null && (
                <a className="info-line" href={mapsUrl(g.name, g.lat, g.lng)} target="_blank" rel="noopener noreferrer">
                  <MapPin size={18} aria-hidden />
                  <span>Ver no mapa</span>
                </a>
              )}
              {g.phone && (
                <a className="info-line" href={`tel:${g.phone.replace(/[^\d+]/g, '')}`}>
                  <Phone size={18} aria-hidden />
                  <span>{g.phone}</span>
                </a>
              )}
              {g.website && (
                <a className="info-line" href={g.website.startsWith('http') ? g.website : `https://${g.website}`} target="_blank" rel="noopener noreferrer">
                  <Globe size={18} aria-hidden />
                  <span>{g.website.replace(/^https?:\/\//, '')}</span>
                </a>
              )}
              {g.hours && (
                <div className="info-line">
                  <Clock size={18} aria-hidden />
                  <span className="pre-line">{g.hours}</span>
                </div>
              )}
              {g.notes && <p className="small">{g.notes}</p>}
              <p className="small faint">
                {g.stats.total ?? 0} visitas no total{g.source === 'osm' ? ' · dados do OpenStreetMap' : ''}
              </p>
            </div>

            <Section title="Aparelhos e ajustes">
              {g.equipment.length === 0 ? (
                <p className="faint small">Ao abrir um exercício nesta academia, use “Ajustar aparelho” para salvar banco, pino e altura. Eles aparecem aqui.</p>
              ) : (
                <div className="list">
                  {g.equipment.map((e) => (
                    <Link key={e.variant_id} to={`/exercicio/${e.variant_id}`} viewTransition className="row equip-row">
                      <span className="equip-thumb" aria-hidden>
                        {e.figure && <ExerciseFigure figure={e.figure} mode="static" crop />}
                      </span>
                      <span className="row-text">
                        <span className="row-title">
                          {e.variant_name} {e.availability && <Pill tone={AVAIL[e.availability].tone}>{AVAIL[e.availability].label}</Pill>}
                        </span>
                        <span className="row-sub">
                          {[e.model, ...e.settings.map((s) => `${s.label}: ${s.value}`)].filter(Boolean).join(' · ') || 'Sem ajustes anotados'}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Visitas recentes">
              {g.visits.length === 0 ? (
                <p className="faint small">Nenhuma visita ainda.</p>
              ) : (
                <div className="list">
                  {g.visits.slice(0, 20).map((v) => (
                    <div key={v.id} className="row">
                      <span className="row-text">
                        <span className="row-title">{fmtDate(v.local_date)}</span>
                        <span className="row-sub">{VIA_LABELS[v.via] ?? v.via}</span>
                      </span>
                      {!v.session_id && (
                        <Button size="sm" variant="ghost" onClick={() => delVisit.mutate(v.id, { onError: fail })}>
                          Remover
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Button variant="ghost" block className="text-danger" onClick={() => setSheet('archive')}>
              Arquivar academia
            </Button>
          </>
        )}
      </Page>

      {g && (
        <>
          <GymFormSheet open={sheet === 'edit'} onClose={() => setSheet(null)} gym={g} known={gyms.data?.gyms ?? []} plans={wellhub.data?.plans ?? []} />
          <VisitSheet open={sheet === 'visit'} onClose={() => setSheet(null)} gyms={(gyms.data?.gyms ?? []).filter((x) => !x.archived)} gymId={g.id} today={today} wellhub={wellhub.data} />
        </>
      )}
      <ConfirmSheet
        open={sheet === 'archive'}
        onClose={() => setSheet(null)}
        title="Arquivar academia?"
        text="Ela sai da lista. Visitas e ajustes de aparelho continuam no histórico."
        confirmLabel="Arquivar"
        danger
        loading={archive.isPending}
        onConfirm={() => archive.mutate(undefined, { onError: fail })}
      />
    </>
  )
}
