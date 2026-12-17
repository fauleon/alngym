import { useEffect, useMemo, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { post, usePatientMutation, useRedFlags } from '../api/hooks'
import type { CheckInResult, Hold, Session } from '../api/types'
import { errorMessage } from '../api/client'
import { REGION_LABELS } from '../lib/format'
import { haptic, uuid } from '../lib/device'
import { useAuth } from '../state/auth'
import { openUrgent } from '../state/urgent'
import { useToast } from '../state/toast'
import { Button, Check, Chip, Sheet, TextArea } from './ui'
import { WORSE_TEXT } from './Urgent'

export type Moment = 'pre_session' | 'next_day' | 'anytime' | 'during'

type RegionStatus = 'habitual' | 'igual' | 'melhor' | 'pior' | 'novo'

const STATUS_OPTIONS: Record<'normal' | 'next', { value: RegionStatus; label: string }[]> = {
  normal: [
    { value: 'habitual', label: 'Como sempre' },
    { value: 'melhor', label: 'Melhor' },
    { value: 'pior', label: 'Pior' },
    { value: 'novo', label: 'Algo novo' },
  ],
  next: [
    { value: 'igual', label: 'Igual' },
    { value: 'melhor', label: 'Melhor' },
    { value: 'pior', label: 'Pior' },
    { value: 'novo', label: 'Algo novo' },
  ],
}

const INTRO: Record<Moment, string> = {
  pre_session: 'Responda antes de começar. Deixar sem resposta não é o mesmo que estar sem sintomas.',
  next_day: 'Seu retorno ajusta a progressão. Se piorou, a progressão fica suspensa até a equipe revisar.',
  anytime: 'Registre quando notar algo diferente. A equipe vinculada vê este registro.',
  during: 'Pare a série atual. Conte o que sentiu para registrar e orientar o próximo passo.',
}

interface Props {
  open: boolean
  onClose: () => void
  moment: Moment
  title?: string
  sessionId?: string
  itemId?: string
  onDone?: (r: { hold: Hold | null; message: string | null; session?: Session }) => void
}

export function CheckinSheet({ open, onClose, moment, title, sessionId, itemId, onDone }: Props) {
  const { user } = useAuth()
  const toast = useToast()
  const flagsQ = useRedFlags()
  const baseRegions = useMemo(() => (user?.regions?.length ? user.regions : ['lombar']), [user])
  const [extra, setExtra] = useState<string[]>([])
  const [regions, setRegions] = useState<Record<string, { status: RegionStatus | null; pain: number | null }>>({})
  const [flags, setFlags] = useState<string[]>([])
  const [none, setNone] = useState(false)
  const [note, setNote] = useState('')
  const [leg, setLeg] = useState<null | 'nao' | 'igual' | 'novo' | 'pior'>(null)
  const [result, setResult] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const clientUuid = useMemo(() => (open ? uuid() : ''), [open])

  useEffect(() => {
    if (open) {
      setRegions({})
      setFlags([])
      setNone(false)
      setNote('')
      setLeg(null)
      setResult(null)
      setTried(false)
      setExtra([])
    }
  }, [open])

  const mut = usePatientMutation(async (base, _v: void) => {
    const regionsBody = Object.fromEntries(
      Object.entries(regions)
        .filter(([, r]) => r.status !== null || r.pain !== null)
        .map(([k, r]) => [k, { status: r.status, pain: r.pain }]),
    )
    if (moment === 'during') {
      return post<{ hold: Hold | null; message: string | null; session: Session }>(`${base}/sessions/${sessionId}/symptoms`, {
        client_uuid: clientUuid,
        item_id: itemId ?? null,
        regions: regionsBody,
        red_flags: flags,
        red_flags_none: none,
        note: note.trim() || null,
        leg_symptoms: leg,
      })
    }
    const r = await post<CheckInResult>(`${base}/checkins`, {
      client_uuid: clientUuid,
      moment,
      session_id: sessionId ?? null,
      regions: regionsBody,
      red_flags: flags,
      red_flags_none: none,
      note: note.trim() || null,
      leg_symptoms: moment === 'next_day' ? null : leg,
    })
    return { hold: r.hold, message: r.message ?? (r.day_mode === 'parar' ? r.day_mode_text ?? null : null), session: undefined as Session | undefined, dayMode: r.day_mode }
  })

  const answered = flags.length > 0 || none
  const allRegions = [...baseRegions, ...extra.filter((r) => !baseRegions.includes(r))]
  const others = Object.keys(REGION_LABELS).filter((r) => !allRegions.includes(r))
  const opts = STATUS_OPTIONS[moment === 'next_day' ? 'next' : 'normal']
  const flagLabels = new Map((flagsQ.data ?? []).map((f) => [f.code, f.label]))

  const submit = () => {
    setTried(true)
    if (!answered) {
      haptic('warning')
      return
    }
    mut.mutate(undefined, {
      onSuccess: (r) => {
        if (r.hold) {
          onClose()
          openUrgent(flags.map((f) => flagLabels.get(f) ?? f))
          onDone?.(r)
          return
        }
        const worse = moment === 'during' || leg === 'novo' || leg === 'pior' || ('dayMode' in r && r.dayMode === 'parar') || Object.values(regions).some((x) => x.status === 'pior' || x.status === 'novo')
        if (worse && r.message) {
          haptic('warning')
          setResult(moment === 'during' ? WORSE_TEXT : r.message)
          onDone?.(r)
          return
        }
        haptic('success')
        toast(moment === 'next_day' ? 'Obrigado! Retorno registrado.' : 'Registrado.', 'success')
        onDone?.(r)
        onClose()
      },
      onError: (e) => toast(errorMessage(e), 'error'),
    })
  }

  const heading = title ?? (moment === 'pre_session' ? 'Como você está hoje?' : moment === 'during' ? 'Senti algo' : moment === 'next_day' ? 'Como você acordou?' : 'Como você está?')

  if (result) {
    return (
      <Sheet open={open} onClose={onClose} title="Registro feito">
        <div className="state-panel s-yellow">
          <div className="state-panel-head">
            <TriangleAlert size={20} aria-hidden /> Atenção
          </div>
          <p className="state-panel-title">{result}</p>
          {moment !== 'during' && <p>Os exercícios ligados a essa região ficam em “Ajustar antes” hoje.</p>}
        </div>
        <Button block size="lg" onClick={onClose}>
          Entendi
        </Button>
      </Sheet>
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={heading}
      size="full"
      footer={
        <div className="stack-sm">
          {tried && !answered && (
            <p className="field-msg" role="alert">
              Responda se algum sinal de alerta apareceu.
            </p>
          )}
          <Button block size="lg" loading={mut.isPending} onClick={submit}>
            {moment === 'pre_session' ? 'Registrar e continuar' : 'Registrar'}
          </Button>
        </div>
      }
    >
      <p className="muted">{INTRO[moment]}</p>

      <div className="stack">
        {allRegions.map((rid) => {
          const r = regions[rid] ?? { status: null, pain: null }
          const setR = (patch: Partial<typeof r>) => setRegions((all) => ({ ...all, [rid]: { ...r, ...patch } }))
          return (
            <div key={rid} className="region-card">
              <div className="spread">
                <strong>{REGION_LABELS[rid] ?? rid}</strong>
                {r.status && (
                  <button type="button" className="link-btn" onClick={() => setRegions((all) => ({ ...all, [rid]: { status: null, pain: null } }))}>
                    Limpar
                  </button>
                )}
              </div>
              <div className="region-status" role="radiogroup" aria-label={`Como está ${REGION_LABELS[rid] ?? rid}`}>
                {opts.map((o) => (
                  <Chip
                    key={o.value}
                    radio
                    selected={r.status === o.value}
                    tone={r.status === o.value ? undefined : o.value === 'pior' || o.value === 'novo' ? 'neutral' : undefined}
                    onClick={() => setR({ status: o.value })}
                  >
                    {o.label}
                  </Chip>
                ))}
              </div>
              {r.status && (
                <div className="pain">
                  <span className="pain-label">
                    Dor agora (0 a 10){r.pain !== null ? `: ${r.pain}` : ''}
                  </span>
                  <div className="pain-scale" role="radiogroup" aria-label="Intensidade da dor de 0 a 10">
                    {Array.from({ length: 11 }, (_, n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={r.pain === n}
                        className={`pain-n ${r.pain === n ? 'on' : ''}`}
                        onClick={() => {
                          haptic('tap')
                          setR({ pain: r.pain === n ? null : n })
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        {others.length > 0 && (
          <div className="row-wrap">
            <span className="faint">Outra região:</span>
            {others.map((r) => (
              <Chip key={r} onClick={() => setExtra((e) => [...e, r])}>
                + {REGION_LABELS[r]}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {moment !== 'next_day' && (
        <div className="stack-sm" role="group" aria-labelledby="leg-title">
          <h3 id="leg-title" className="sheet-subtitle">
            Dor que desce para a perna, formigamento ou dormência?
          </h3>
          <div className="region-status" role="radiogroup" aria-labelledby="leg-title">
            {(
              [
                ['nao', 'Não tenho'],
                ['igual', 'Igual ao normal'],
                ['novo', 'Apareceu agora'],
                ['pior', 'Pior que o normal'],
              ] as const
            ).map(([v, label]) => (
              <Chip key={v} radio selected={leg === v} onClick={() => setLeg(leg === v ? null : v)}>
                {label}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <div className="stack-sm" role="group" aria-labelledby="rf-title">
        <h3 id="rf-title" className="sheet-subtitle">
          Algum destes sinais apareceu?
        </h3>
        {(flagsQ.data ?? []).map((f) => (
          <Check
            key={f.code}
            tone="red"
            checked={flags.includes(f.code)}
            onChange={(v) => {
              setNone(false)
              setFlags((all) => (v ? [...all, f.code] : all.filter((x) => x !== f.code)))
            }}
          >
            {f.label}
          </Check>
        ))}
        <Check
          checked={none}
          onChange={(v) => {
            setNone(v)
            if (v) setFlags([])
          }}
        >
          Nenhum destes sinais
        </Check>
      </div>

      <TextArea label="Observação (opcional)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: formigamento leve no fim da série" />
    </Sheet>
  )
}
