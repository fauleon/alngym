import { useEffect, useState } from 'react'
import { Plus, Trash } from 'lucide-react'
import { errorMessage } from '../api/client'
import { post, put, useGyms, usePatientMutation } from '../api/hooks'
import type { ClearanceBrief, EquipmentInfo, Marker, VariantBrief } from '../api/types'
import { Button, Check, Field, Input, Segmented, Select, Sheet, TextArea, useOpenEffect } from './ui'
import { useToast } from '../state/toast'
import { haptic } from '../lib/device'
import { parseDecimal, SPECIALTY_LABELS } from '../lib/format'

function cleanCondition(text: string | null | undefined) {
  let t = (text ?? '').trim()
  for (const p of ['Verde se liberado:', 'Opcional:']) if (t.toLowerCase().startsWith(p.toLowerCase())) t = t.slice(p.length).trim()
  return t ? t[0].toUpperCase() + t.slice(1) : ''
}

const intOrNull = (s: string) => {
  const n = parseInt(s, 10)
  return Number.isFinite(n) && n > 0 ? n : null
}

// ------------------------------------------------------------------ liberação

export function ClearanceSheet({
  open,
  onClose,
  variant,
  pending,
  isSelf,
}: {
  open: boolean
  onClose: () => void
  variant: Pick<VariantBrief, 'id' | 'name' | 'category'>
  pending?: ClearanceBrief | null
  isSelf: boolean
}) {
  const toast = useToast()
  const [conditions, setConditions] = useState('')
  const [maxSets, setMaxSets] = useState('')
  const [maxReps, setMaxReps] = useState('')
  const [maxLoad, setMaxLoad] = useState('')
  const [maxMin, setMaxMin] = useState('')
  const [rangeNote, setRangeNote] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [author, setAuthor] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [attest, setAttest] = useState(false)

  useOpenEffect(open, () => {
    setConditions(cleanCondition(pending?.conditions))
    setMaxSets(pending?.max_sets ? String(pending.max_sets) : '')
    setMaxReps(pending?.max_reps ? String(pending.max_reps) : '')
    setMaxLoad(pending?.max_load_kg != null ? String(pending.max_load_kg).replace('.', ',') : '')
    setMaxMin(pending?.max_duration_min ? String(pending.max_duration_min) : '')
    setRangeNote(pending?.range_note ?? '')
    setValidUntil('')
    setAuthor(pending?.author_name && pending.author_name !== 'Guia de referência' ? pending.author_name : '')
    setSpecialty('')
    setAttest(false)
  })

  const mut = usePatientMutation(
    (base, _v: void) =>
      post(`${base}/clearances`, {
        variant_id: variant.id,
        conditions: conditions.trim(),
        max_sets: intOrNull(maxSets),
        max_reps: intOrNull(maxReps),
        max_load_kg: parseDecimal(maxLoad),
        max_duration_min: intOrNull(maxMin),
        range_note: rangeNote.trim() || null,
        valid_until: validUntil || null,
        author_name: isSelf ? author.trim() || null : null,
        author_specialty: isSelf ? specialty || null : null,
        attest: isSelf ? attest : false,
      }),
    {
      onSuccess: () => {
        haptic('success')
        toast(isSelf ? 'Liberação registrada.' : 'Liberação publicada.', 'success')
        onClose()
      },
    },
  )

  const ok = conditions.trim().length >= 2 && (!isSelf || attest)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isSelf ? 'Registrar liberação' : 'Publicar liberação'}
      size="full"
      footer={
        <Button block size="lg" disabled={!ok} loading={mut.isPending} onClick={() => mut.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          {isSelf ? 'Registrar' : 'Publicar'}
        </Button>
      }
    >
      <p className="muted">
        <strong>{variant.name}</strong>.{' '}
        {isSelf
          ? 'Registre exatamente o que o profissional orientou. O exercício fica verde com a etiqueta “Relatada por você”.'
          : 'A liberação aparece como “Confirmada por você” na ficha do paciente.'}
      </p>
      <TextArea label="Condições" hint="Ex.: amplitude sem dor, carga leve, sem prender o ar." value={conditions} maxLength={500} onChange={(e) => setConditions(e.target.value)} />
      <div className="grid-2">
        {variant.category === 'cardio' ? (
          <Input label="Máx. de minutos" inputMode="numeric" value={maxMin} onChange={(e) => setMaxMin(e.target.value)} />
        ) : (
          <>
            <Input label="Máx. de séries" inputMode="numeric" value={maxSets} onChange={(e) => setMaxSets(e.target.value)} />
            <Input label="Máx. de repetições" inputMode="numeric" value={maxReps} onChange={(e) => setMaxReps(e.target.value)} />
            <Input label="Carga máxima (kg)" inputMode="decimal" value={maxLoad} onChange={(e) => setMaxLoad(e.target.value)} />
          </>
        )}
        <Input label="Válida até (opcional)" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
      </div>
      <Input label="Amplitude (opcional)" placeholder="Ex.: até 90° de joelho" value={rangeNote} maxLength={200} onChange={(e) => setRangeNote(e.target.value)} />
      {isSelf && (
        <>
          <div className="grid-2">
            <Input label="Quem orientou" placeholder="Nome do profissional" value={author} maxLength={120} onChange={(e) => setAuthor(e.target.value)} />
            <Select label="Especialidade" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
              <option value="">—</option>
              {Object.entries(SPECIALTY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          <Check checked={attest} onChange={setAttest}>
            Recebi esta orientação de um profissional habilitado e registrei as condições como foram passadas.
          </Check>
        </>
      )}
    </Sheet>
  )
}

// ------------------------------------------------------------------ pedido de revisão

export function ReviewSheet({ open, onClose, variant, defaultKind = 'clearance_request' }: { open: boolean; onClose: () => void; variant?: Pick<VariantBrief, 'id' | 'name'> | null; defaultKind?: 'clearance_request' | 'equipment' | 'other' }) {
  const toast = useToast()
  const [kind, setKind] = useState(defaultKind)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (open) {
      setKind(defaultKind)
      setMessage('')
    }
  }, [open, defaultKind])
  const mut = usePatientMutation((base, _v: void) => post(`${base}/reviews`, { kind, variant_id: variant?.id ?? null, message: message.trim() }), {
    onSuccess: () => {
      haptic('success')
      toast('Pedido enviado à equipe.', 'success')
      onClose()
    },
  })
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Pedir revisão"
      footer={
        <Button block size="lg" disabled={message.trim().length < 3} loading={mut.isPending} onClick={() => mut.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Enviar pedido
        </Button>
      }
    >
      {variant && <p className="muted">{variant.name}</p>}
      <Segmented
        label="Tipo de pedido"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'clearance_request', label: 'Liberação' },
          { value: 'equipment', label: 'Aparelho' },
          { value: 'other', label: 'Outro' },
        ]}
      />
      <TextArea
        label="Mensagem para a equipe"
        value={message}
        maxLength={2000}
        onChange={(e) => setMessage(e.target.value)}
        placeholder={kind === 'equipment' ? 'Ex.: o aparelho desta academia tem outro tipo de apoio.' : 'Ex.: posso fazer com amplitude completa?'}
      />
      <p className="faint">A equipe vinculada recebe o pedido na fila dela. Enquanto isso, o exercício segue como está.</p>
    </Sheet>
  )
}

// ------------------------------------------------------------------ aparelho e regulagens

export function EquipmentSheet({
  open,
  onClose,
  variant,
  markers,
  current,
  gymId,
}: {
  open: boolean
  onClose: () => void
  variant: Pick<VariantBrief, 'id' | 'name'>
  markers: Marker[]
  current: EquipmentInfo | null
  gymId: string | null
}) {
  const toast = useToast()
  const gyms = useGyms()
  const [gym, setGym] = useState<string>('')
  const [availability, setAvailability] = useState<'available' | 'different' | 'unavailable'>('available')
  const [model, setModel] = useState('')
  const [settings, setSettings] = useState<{ label: string; value: string }[]>([])
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (!open) return
    setGym(current?.gym_id ?? gymId ?? '')
    setAvailability(current?.availability ?? 'available')
    setModel(current?.model ?? '')
    setSettings(current?.settings?.length ? current.settings : markers.slice(0, 3).map((m) => ({ label: m.label, value: '' })))
    setNotes(current?.notes ?? '')
  }, [open, current, gymId, markers])

  const mut = usePatientMutation(
    (base, _v: void) =>
      put(`${base}/equipment/${variant.id}`, {
        gym_id: gym || null,
        availability,
        model: model.trim() || null,
        settings: settings.filter((s) => s.label.trim() && s.value.trim()).map((s) => ({ label: s.label.trim(), value: s.value.trim() })),
        notes: notes.trim() || null,
      }),
    {
      onSuccess: () => {
        haptic('success')
        toast('Regulagem salva.', 'success')
        onClose()
      },
    },
  )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Aparelho e regulagens"
      size="full"
      footer={
        <Button block size="lg" loading={mut.isPending} onClick={() => mut.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Salvar
        </Button>
      }
    >
      <p className="muted">{variant.name}</p>
      <Select label="Academia" value={gym} onChange={(e) => setGym(e.target.value)}>
        <option value="">Geral (qualquer academia)</option>
        {(gyms.data?.gyms ?? [])
          .filter((g) => !g.archived)
          .map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
      </Select>
      <Field label="Nesta academia o aparelho está">
        <Segmented
          label="Disponibilidade"
          value={availability}
          onChange={setAvailability}
          options={[
            { value: 'available', label: 'Igual' },
            { value: 'different', label: 'Diferente' },
            { value: 'unavailable', label: 'Não tem' },
          ]}
        />
      </Field>
      {availability === 'different' && <p className="note">Com modelo diferente, o exercício fica em “Ajustar antes” até você confirmar a regulagem com a equipe.</p>}
      <Input label="Modelo / marca (opcional)" value={model} maxLength={120} onChange={(e) => setModel(e.target.value)} placeholder="Ex.: Matrix G7, preto" />
      <Field label="Regulagens">
        <div className="stack-sm">
          {settings.map((s, i) => (
            <div key={i} className="setting-row">
              <input
                className="input"
                aria-label="Regulagem"
                value={s.label}
                placeholder="Ex.: Altura do banco"
                onChange={(e) => setSettings((all) => all.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              />
              <input
                className="input setting-val"
                aria-label={`Valor de ${s.label || 'regulagem'}`}
                value={s.value}
                placeholder="Ex.: 4"
                onChange={(e) => setSettings((all) => all.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
              />
              <button type="button" className="icon-btn" aria-label="Remover regulagem" onClick={() => setSettings((all) => all.filter((_, j) => j !== i))}>
                <Trash size={17} aria-hidden />
              </button>
            </div>
          ))}
          <Button variant="ghost" size="sm" icon={<Plus size={16} aria-hidden />} onClick={() => setSettings((all) => [...all, { label: '', value: '' }])}>
            Adicionar regulagem
          </Button>
        </div>
      </Field>
      <TextArea label="Observações (opcional)" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
    </Sheet>
  )
}

// ------------------------------------------------------------------ link de vídeo

export function LinkSheet({ open, onClose, variantId }: { open: boolean; onClose: () => void; variantId: string }) {
  const toast = useToast()
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  useEffect(() => {
    if (open) {
      setUrl('')
      setTitle('')
    }
  }, [open])
  const valid = /^https:\/\/\S{6,}$/.test(url.trim()) && title.trim().length >= 2
  const mut = usePatientMutation((base, _v: void) => post(`${base}/links`, { variant_id: variantId, url: url.trim(), title: title.trim() }), {
    onSuccess: () => {
      toast('Link salvo.', 'success')
      onClose()
    },
  })
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Adicionar link"
      footer={
        <Button block size="lg" disabled={!valid} loading={mut.isPending} onClick={() => mut.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Salvar link
        </Button>
      }
    >
      <Input label="Título" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Vídeo da fisio — execução" />
      <Input label="Endereço (https://)" type="url" inputMode="url" autoCapitalize="none" value={url} maxLength={500} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
      <p className="faint">O link abre fora do app. Use vídeos enviados pela sua equipe.</p>
    </Sheet>
  )
}
