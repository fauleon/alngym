import { useEffect, useState } from 'react'
import { errorMessage, post } from '../../api/client'
import { useLibrary, useVariant } from '../../api/hooks'
import type { Session, SessionItem } from '../../api/types'
import { Button, Chip, Empty, LoadingBlock, Segmented, Sheet, TextArea } from '../../components/ui'
import { ExerciseFigure } from '../../components/Figure'
import { StatusBadge } from '../../components/status'
import { isOpenItem } from '../../components/training'
import { useToast } from '../../state/toast'
import { usePid } from '../../state/patient'
import { haptic } from '../../lib/device'

const PARTIAL_REASONS = [
  { v: 'cansaco', label: 'Cansaço' },
  { v: 'tempo', label: 'Falta de tempo' },
  { v: 'aparelho', label: 'Aparelho ocupado' },
  { v: 'outro', label: 'Outro' },
]

/** Encerrar exercício: concluído, parcial (com motivo opcional) ou pulado. Dor vai para "Senti algo". */
export function FinishItemSheet({
  open,
  onClose,
  session,
  item,
  onDone,
  onPain,
}: {
  open: boolean
  onClose: () => void
  session: Session
  item: SessionItem | null
  onDone: (s: Session) => void
  onPain: () => void
}) {
  const pid = usePid()
  const toast = useToast()
  const [reason, setReason] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) {
      setReason(null)
      setNote('')
    }
  }, [open])
  if (!item) return null
  const sets = item.sets.length
  const total = item.target.sets_max ?? item.target.sets_min ?? 0
  const distinct = new Set(item.sets.map((s) => s.set_index)).size
  const daySeconds = item.sets.reduce((a, s) => a + (s.duration_s ?? 0), 0) + (item.day_other_min ?? 0) * 60
  const complete = item.target.kind === 'duration' ? daySeconds >= (item.target.duration_min_s ?? Infinity) : total > 0 && distinct >= total

  const finish = async (status: 'done' | 'partial' | 'skipped') => {
    setBusy(true)
    try {
      const s = await post<Session>(`/p/${pid}/sessions/${session.id}/items/${item.id}/finish`, { status, reason, note: note.trim() || null })
      haptic(status === 'done' ? 'success' : 'tap')
      onDone(s)
      onClose()
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={sets ? 'Encerrar exercício' : 'Pular exercício'}>
      <p className="muted">
        <strong>{item.variant.name}</strong> · {sets ? `${distinct} ${distinct === 1 ? 'série registrada' : 'séries registradas'}` : 'nenhuma série registrada'}
        {total ? ` de ${total}` : ''}.
      </p>
      {sets > 0 && complete && (
        <Button variant="success" size="lg" block loading={busy} onClick={() => void finish('done')}>
          Concluído
        </Button>
      )}
      <div className="stack-sm">
        <p className="sheet-subtitle">{sets ? (complete ? 'Ou encerre com observação' : 'Encerrar como parcial') : 'Motivo (opcional)'}</p>
        <div className="row-wrap">
          {PARTIAL_REASONS.map((r) => (
            <Chip key={r.v} selected={reason === r.v} onClick={() => setReason(reason === r.v ? null : r.v)}>
              {r.label}
            </Chip>
          ))}
          <Chip
            tone="red"
            onClick={() => {
              onClose()
              onPain()
            }}
          >
            Dor ou desconforto
          </Chip>
        </div>
        <TextArea label="Observação (opcional)" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </div>
      {sets > 0 ? (
        <Button variant={complete ? 'secondary' : 'primary'} size="lg" block loading={busy} onClick={() => void finish(complete ? 'done' : 'partial')}>
          {complete ? 'Concluir com observação' : 'Encerrar como parcial'}
        </Button>
      ) : (
        <Button size="lg" block loading={busy} onClick={() => void finish('skipped')}>
          Pular exercício
        </Button>
      )}
      <p className="faint">O que você já registrou fica salvo. Nada é marcado como feito sem você confirmar.</p>
    </Sheet>
  )
}

/** Trocar por uma alternativa liberada (só variantes verdes podem ser iniciadas). */
export function ReplaceSheet({ open, onClose, session, item, onDone }: { open: boolean; onClose: () => void; session: Session; item: SessionItem | null; onDone: (s: Session, newVariant: string) => void }) {
  const pid = usePid()
  const toast = useToast()
  const q = useVariant(open && item ? item.variant.id : undefined)
  const [busy, setBusy] = useState<string | null>(null)
  const [scope, setScope] = useState<'today' | 'always'>('today')
  if (!item) return null
  const alts = (q.data?.alternatives ?? []).filter((a) => a.decision.can_start)
  const others = (q.data?.alternatives ?? []).filter((a) => !a.decision.can_start)

  const pick = async (vid: string) => {
    setBusy(vid)
    try {
      const s = await post<Session>(`/p/${pid}/sessions/${session.id}/items`, { variant_id: vid, replaces_item_id: item.id, reason: `Substituiu ${item.variant.name}`, scope: item.plan_item_id ? scope : 'today' })
      haptic('success')
      onDone(s, vid)
      onClose()
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Trocar exercício">
      <p className="muted">Alternativas de {item.variant.name}. Só as liberadas para você podem entrar no treino.</p>
      {item.plan_item_id && (
        <Segmented
          label="Vale para"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'today', label: 'Só hoje' },
            { value: 'always', label: 'Sempre' },
          ]}
        />
      )}
      {scope === 'always' && <p className="faint small">A ficha ganha uma versão nova com a troca. Dá para desfazer no editor.</p>}
      {q.isPending ? (
        <LoadingBlock rows={2} />
      ) : alts.length === 0 ? (
        <Empty title="Nenhuma alternativa liberada" text="Peça revisão à equipe ou siga para o próximo exercício." />
      ) : (
        <div className="list">
          {alts.map((a) => (
            <button key={a.id} type="button" className="row" onClick={() => void pick(a.id)} disabled={busy !== null}>
              <span className="row-icon alt-thumb" aria-hidden>
                <ExerciseFigure figure={a.figure} mode="static" crop />
              </span>
              <span className="row-text">
                <span className="row-title">{a.name}</span>
                <span className="row-sub">{a.decision.source_label ?? a.decision.label}</span>
              </span>
              {busy === a.id ? <span className="faint">…</span> : <StatusBadge state={a.decision.state} />}
            </button>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <div className="stack-sm">
          <p className="sheet-subtitle">Não disponíveis agora</p>
          {others.map((a) => (
            <div key={a.id} className="spread small">
              <span>{a.name}</span>
              <StatusBadge state={a.decision.state} />
            </div>
          ))}
        </div>
      )}
    </Sheet>
  )
}

/** Adicionar um exercício liberado que não está na ficha de hoje. */
export function AddItemSheet({ open, onClose, session, onDone }: { open: boolean; onClose: () => void; session: Session; onDone: (s: Session) => void }) {
  const pid = usePid()
  const toast = useToast()
  const lib = useLibrary()
  const [busy, setBusy] = useState<string | null>(null)
  const inSession = new Set(session.items.map((i) => i.variant.id))
  const list = (lib.data ?? []).filter((v) => v.decision.state === 'green' && !inSession.has(v.id))
  const add = async (vid: string) => {
    setBusy(vid)
    try {
      const s = await post<Session>(`/p/${pid}/sessions/${session.id}/items`, { variant_id: vid })
      haptic('success')
      onDone(s)
      onClose()
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusy(null)
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Adicionar exercício" size="full">
      <p className="muted">Somente exercícios liberados para você aparecem aqui.</p>
      {lib.isPending ? (
        <LoadingBlock rows={3} />
      ) : list.length === 0 ? (
        <Empty title="Nada para adicionar" text="Todos os exercícios liberados já estão no treino de hoje." />
      ) : (
        <div className="list">
          {list.map((v) => (
            <button key={v.id} type="button" className="row" disabled={busy !== null} onClick={() => void add(v.id)}>
              <span className="row-icon alt-thumb" aria-hidden>
                <ExerciseFigure figure={v.figure} mode="static" crop />
              </span>
              <span className="row-text">
                <span className="row-title">{v.name}</span>
                <span className="row-sub">{v.group}</span>
              </span>
              {busy === v.id && <span className="faint">…</span>}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
}

const STOP_REASONS = [
  { v: 'cansaco', label: 'Cansaço' },
  { v: 'tempo', label: 'Falta de tempo' },
  { v: 'dor', label: 'Dor ou desconforto' },
  { v: 'outro', label: 'Outro' },
]

/** Encerrar o treino: concluído ou interrompido. Itens pendentes ficam como não feitos. */
export function FinishSessionSheet({ open, onClose, session, onDone }: { open: boolean; onClose: () => void; session: Session; onDone: (s: Session) => void }) {
  const pid = usePid()
  const toast = useToast()
  const [reason, setReason] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) {
      setReason(null)
      setNote('')
    }
  }, [open])
  // Em aberto = ainda a fazer; com séries vira "em parte" ao encerrar, sem séries fica "sem registro".
  const pending = session.items.filter(isOpenItem).filter((i) => !i.target.optional)
  const doneCount = session.items.filter((i) => i.status === 'done').length
  const partialCount = session.items.filter((i) => i.status === 'partial').length + pending.filter((i) => i.sets.length > 0).length
  const unlogged = pending.filter((i) => i.sets.length === 0).length

  const finish = async (status: 'finished' | 'interrupted') => {
    setBusy(true)
    try {
      const s = await post<Session>(`/p/${pid}/sessions/${session.id}/finish`, { status, reason: status === 'interrupted' ? reason ?? 'encerrado_pelo_aluno' : null, note: note.trim() || null })
      haptic('success')
      onDone(s)
      onClose()
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Encerrar treino">
      <p className="muted">
        {doneCount} {doneCount === 1 ? 'exercício concluído' : 'exercícios concluídos'}
        {partialCount ? ` · ${partialCount} em parte` : ''}
        {unlogged ? ` · ${unlogged} sem registro` : ''}.
      </p>
      {pending.length > 0 && (
        <div className="stack-sm">
          <p className="sheet-subtitle">Ficou em aberto:</p>
          <p className="small muted">{pending.map((p) => `${p.variant.name}${p.sets.length ? ' (em parte)' : ''}`).join(', ')}</p>
          <p className="small faint">Se parou por algum motivo, marque abaixo (opcional).</p>
          <div className="row-wrap">
            {STOP_REASONS.map((r) => (
              <Chip key={r.v} selected={reason === r.v} onClick={() => setReason(reason === r.v ? null : r.v)}>
                {r.label}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <TextArea label="Como foi o treino? (opcional)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      <div className="stack-sm">
        <Button variant="success" size="lg" block loading={busy} onClick={() => void finish(pending.length && reason ? 'interrupted' : 'finished')}>
          {pending.length && reason ? 'Encerrar treino' : 'Concluir treino'}
        </Button>
        <Button variant="secondary" block onClick={onClose}>
          Continuar treinando
        </Button>
      </div>
    </Sheet>
  )
}
