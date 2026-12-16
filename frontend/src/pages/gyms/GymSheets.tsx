import { useEffect, useRef, useState } from 'react'
import { ExternalLink, LocateFixed, MapPin, Search } from 'lucide-react'
import { patch, post, put, usePatientMutation } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import type { Gym, WellhubInfo } from '../../api/types'
import { Button, Chip, Empty, Input, Segmented, Select, Sheet, Switch, TextArea, useOpenEffect } from '../../components/ui'
import { currentPosition, fmtDistance, nearbyGyms, searchPlaces, type OsmPlace } from '../../lib/osm'
import { parseDecimal, VIA_LABELS } from '../../lib/format'
import { haptic, uuid } from '../../lib/device'
import { useToast } from '../../state/toast'

// ------------------------------------------------------------------ academia (nova ou edição)

interface GymFields {
  name: string
  address: string
  city: string
  phone: string
  website: string
  hours: string
  wellhub: boolean
  wellhub_tier: string
  notes: string
  favorite: boolean
}

const emptyGym: GymFields = { name: '', address: '', city: '', phone: '', website: '', hours: '', wellhub: false, wellhub_tier: '', notes: '', favorite: false }

export function GymFormSheet({
  open,
  onClose,
  gym,
  known,
  plans,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  gym?: Gym | null
  known: Gym[]
  plans: string[]
  onCreated?: (g: Gym) => void
}) {
  const toast = useToast()
  const [mode, setMode] = useState<'perto' | 'busca' | 'manual'>(gym ? 'manual' : 'perto')
  const [f, setF] = useState<GymFields>(emptyGym)
  const [place, setPlace] = useState<OsmPlace | null>(null)
  const [results, setResults] = useState<OsmPlace[] | null>(null)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!open) abort.current?.abort()
  }, [open])
  useOpenEffect(open, () => {
    setMode(gym ? 'manual' : 'perto')
    setPlace(null)
    setResults(null)
    setErr(null)
    setQ('')
    setF(
      gym
        ? {
            name: gym.name,
            address: gym.address ?? '',
            city: gym.city ?? '',
            phone: gym.phone ?? '',
            website: gym.website ?? '',
            hours: gym.hours ?? '',
            wellhub: gym.wellhub,
            wellhub_tier: gym.wellhub_tier ?? '',
            notes: gym.notes ?? '',
            favorite: gym.favorite,
          }
        : emptyGym,
    )
  })

  const run = async (fn: (s: AbortSignal) => Promise<OsmPlace[]>) => {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setBusy(true)
    setErr(null)
    try {
      setResults(await fn(ctl.signal))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr((e as Error).message || 'Falha na busca.')
    } finally {
      setBusy(false)
    }
  }

  const pick = (p: OsmPlace) => {
    haptic('tap')
    setPlace(p)
    setF({ ...emptyGym, name: p.name, address: p.address ?? '', city: p.city ?? '', phone: p.phone ?? '', website: p.website ?? '', hours: p.hours ?? '' })
  }

  const n = (s: string) => s.trim() || null
  const save = usePatientMutation(
    (base, _: void) => {
      const common = { name: f.name.trim(), address: n(f.address), city: n(f.city), phone: n(f.phone), website: n(f.website), hours: n(f.hours), wellhub: f.wellhub, wellhub_tier: f.wellhub ? n(f.wellhub_tier) : null, notes: n(f.notes), favorite: f.favorite }
      if (gym) return patch<Gym>(`${base}/gyms/${gym.id}`, common)
      return post<Gym>(`${base}/gyms`, { ...common, source: place ? 'osm' : 'manual', osm_ref: place?.ref ?? null, lat: place?.lat ?? null, lng: place?.lng ?? null })
    },
    {
      onSuccess: (g) => {
        haptic('success')
        toast(gym ? 'Academia atualizada.' : `${g.name} adicionada.`, 'success')
        if (!gym) onCreated?.(g)
        onClose()
      },
    },
  )

  const knownRefs = new Set(known.map((g) => g.osm_ref).filter(Boolean))
  const showForm = !!gym || mode === 'manual' || !!place

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={gym ? 'Editar academia' : 'Adicionar academia'}
      size="full"
      footer={
        showForm ? (
          <Button block size="lg" loading={save.isPending} disabled={f.name.trim().length < 2} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
            {gym ? 'Salvar' : 'Adicionar academia'}
          </Button>
        ) : undefined
      }
    >
      {!gym && !place && (
        <Segmented
          label="Como encontrar"
          value={mode}
          onChange={(m) => {
            setMode(m)
            setResults(null)
            setErr(null)
          }}
          options={[
            { value: 'perto', label: 'Perto de mim' },
            { value: 'busca', label: 'Buscar' },
            { value: 'manual', label: 'Manual' },
          ]}
        />
      )}

      {!gym && !place && mode === 'perto' && (
        <div className="form">
          <p className="small">
            Para listar academias num raio de 3 km, o app envia sua localização uma vez ao OpenStreetMap. Ela não fica salva no app nem no servidor.
          </p>
          <Button block size="lg" icon={<LocateFixed size={18} aria-hidden />} loading={busy} onClick={() => void run(async (s) => {
            const pos = await currentPosition()
            return nearbyGyms(pos.lat, pos.lng, 3000, s)
          })}>
            Usar minha localização
          </Button>
        </div>
      )}

      {!gym && !place && mode === 'busca' && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            if (q.trim().length >= 3) void run((s) => searchPlaces(q.trim(), s))
          }}
        >
          <Input label="Nome e cidade" placeholder="ex.: Smart Fit Paulista São Paulo" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          <Button type="submit" block icon={<Search size={18} aria-hidden />} loading={busy} disabled={q.trim().length < 3}>
            Buscar no mapa
          </Button>
        </form>
      )}

      {!gym && !place && mode !== 'manual' && (
        <>
          {err && (
            <p className="form-error" role="alert">
              {err}
            </p>
          )}
          {results && results.length === 0 && (
            <Empty
              icon={<MapPin size={28} aria-hidden />}
              title="Nada encontrado no mapa"
              text="Nem toda academia está cadastrada no OpenStreetMap. Você pode adicionar manualmente."
              action={
                <Button variant="secondary" onClick={() => setMode('manual')}>
                  Adicionar manualmente
                </Button>
              }
            />
          )}
          {results && results.length > 0 && (
            <div className="list">
              {results.map((p) => {
                const added = knownRefs.has(p.ref)
                return (
                  <button key={p.ref} type="button" className="row" disabled={added} onClick={() => pick(p)}>
                    <span className="row-icon">
                      <MapPin size={18} aria-hidden />
                    </span>
                    <span className="row-text">
                      <span className="row-title">{p.name}</span>
                      <span className="row-sub">
                        {[fmtDistance(p.distance_m), p.address, p.city].filter(Boolean).join(' · ') || 'Endereço não informado no mapa'}
                        {added ? ' · já cadastrada' : ''}
                      </span>
                    </span>
                  </button>
                )
              })}
              <p className="small faint">Dados © colaboradores do OpenStreetMap.</p>
            </div>
          )}
        </>
      )}

      {showForm && (
        <div className="form">
          {place && (
            <div className="row-between">
              <span className="small faint">Do mapa · confira e complete</span>
              <Button size="sm" variant="ghost" onClick={() => setPlace(null)}>
                Escolher outra
              </Button>
            </div>
          )}
          <Input label="Nome" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <Input label="Endereço" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
          <div className="grid-2">
            <Input label="Cidade" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
            <Input label="Telefone" type="tel" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </div>
          <Input label="Site" type="url" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
          <TextArea label="Horário" rows={2} placeholder="seg–sex 6h–23h · sáb 8h–14h" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} />
          <Switch label="Aceita Wellhub" hint="Opcional — só para lembrar em quais você pode fazer check-in." checked={f.wellhub} onChange={(wellhub) => setF({ ...f, wellhub })} />
          {f.wellhub && (
            <Select label="Plano mínimo na Wellhub" value={f.wellhub_tier} onChange={(e) => setF({ ...f, wellhub_tier: e.target.value })}>
              <option value="">Não sei</option>
              {plans.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          )}
          <Switch label="Favorita" checked={f.favorite} onChange={(favorite) => setF({ ...f, favorite })} />
          <TextArea label="Observações" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </div>
      )}
    </Sheet>
  )
}

// ------------------------------------------------------------------ visita

export function VisitSheet({
  open,
  onClose,
  gyms,
  gymId,
  today,
  wellhub,
}: {
  open: boolean
  onClose: () => void
  gyms: Gym[]
  gymId: string | null
  today: string
  wellhub: WellhubInfo | undefined
}) {
  const toast = useToast()
  const [gid, setGid] = useState('')
  const [via, setVia] = useState<'wellhub' | 'mensalidade' | 'avulso' | 'app'>('mensalidade')
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const key = useRef(uuid())
  const whOn = !!wellhub?.settings.enabled

  useEffect(() => {
    if (!open) return
    const g = gyms.find((x) => x.id === gymId) ?? gyms[0]
    setGid(g?.id ?? '')
    setVia(whOn && g?.wellhub ? 'wellhub' : 'mensalidade')
    setDate(today)
    setNote('')
    key.current = uuid()
  }, [open, gymId, gyms, today, whOn])

  const save = usePatientMutation(
    (base, _: void) => post(`${base}/visits`, { client_uuid: key.current, gym_id: gid, via, local_date: date, note: note.trim() || null }),
    {
      onSuccess: () => {
        haptic('success')
        toast('Visita registrada.', 'success')
        onClose()
      },
    },
  )

  const vias = (['wellhub', 'mensalidade', 'avulso'] as const).filter((v) => v !== 'wellhub' || whOn)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Registrar visita"
      footer={
        <Button block size="lg" loading={save.isPending} disabled={!gid} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Registrar
        </Button>
      }
    >
      <div className="form">
        <Select label="Academia" value={gid} onChange={(e) => setGid(e.target.value)}>
          {gyms.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
        <div className="chip-row" role="group" aria-label="Como entrou">
          {vias.map((v) => (
            <Chip key={v} selected={via === v} onClick={() => setVia(v)}>
              {VIA_LABELS[v]}
            </Chip>
          ))}
        </div>
        {via === 'wellhub' && wellhub && (
          <p className="small">
            O check-in oficial continua no app da Wellhub.{' '}
            <a href={wellhub.integration.app_store_url} target="_blank" rel="noopener noreferrer">
              Abrir Wellhub <ExternalLink size={12} aria-hidden />
            </a>
          </p>
        )}
        <Input label="Data" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        <Input label="Observação" value={note} onChange={(e) => setNote(e.target.value)} />
        <p className="small faint">Treinos iniciados no app já contam visita na academia atual.</p>
      </div>
    </Sheet>
  )
}

// ------------------------------------------------------------------ wellhub (opcional)

export function WellhubSheet({ open, onClose, info }: { open: boolean; onClose: () => void; info: WellhubInfo }) {
  const toast = useToast()
  const s = info.settings
  const [f, setF] = useState({ plan: '', monthly_price: '', billing_day: '', company_paid: false, member_since: '', notes: '' })
  useOpenEffect(open, () => {
    setF({
      plan: s.plan ?? '',
      monthly_price: s.monthly_price?.toString().replace('.', ',') ?? '',
      billing_day: s.billing_day?.toString() ?? '',
      company_paid: !!s.company_paid,
      member_since: s.member_since ?? '',
      notes: s.notes ?? '',
    })
  })

  const save = usePatientMutation(
    (base, enabled: boolean) =>
      put(`${base}/wellhub`, {
        enabled,
        plan: f.plan || null,
        monthly_price: parseDecimal(f.monthly_price),
        billing_day: f.billing_day ? Math.min(31, Math.max(1, Number(f.billing_day))) : null,
        company_paid: f.company_paid,
        member_since: f.member_since || null,
        notes: f.notes.trim() || null,
      }),
    {
      onSuccess: (_, enabled) => {
        toast(enabled ? 'Wellhub configurada.' : 'Wellhub desativada no app.', 'success')
        onClose()
      },
    },
  )
  const fail = (e: unknown) => toast(errorMessage(e), 'error')

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Wellhub (antigo Gympass)"
      size="full"
      footer={
        <Button block size="lg" loading={save.isPending} onClick={() => save.mutate(true, { onError: fail })}>
          Salvar
        </Button>
      }
    >
      <div className="form">
        <p className="small">{info.integration.note}</p>
        <Select label="Seu plano" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}>
          <option value="">Não informar</option>
          {info.plans.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
        <div className="grid-2">
          <Input label="Mensalidade (R$)" inputMode="decimal" value={f.monthly_price} onChange={(e) => setF({ ...f, monthly_price: e.target.value })} />
          <Input label="Dia da cobrança" inputMode="numeric" value={f.billing_day} onChange={(e) => setF({ ...f, billing_day: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
        </div>
        <Switch label="Pago pela empresa" checked={f.company_paid} onChange={(company_paid) => setF({ ...f, company_paid })} />
        <Input label="Membro desde" type="date" value={f.member_since} onChange={(e) => setF({ ...f, member_since: e.target.value })} />
        <TextArea label="Observações" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        {s.enabled && (
          <Button variant="ghost" onClick={() => save.mutate(false, { onError: fail })}>
            Desativar Wellhub no app
          </Button>
        )}
      </div>
    </Sheet>
  )
}
