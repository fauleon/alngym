import { useEffect, useState } from 'react'
import { ClipboardCheck, LayoutTemplate, Undo2, UserRound } from 'lucide-react'
import { get, post, put, usePatientMutation } from '../../api/hooks'
import { ApiError, errorMessage } from '../../api/client'
import type { ClinicalProfile, PlanCheck, PlanVersion, RuleIssue, TemplateBrief } from '../../api/types'
import { Button, Check, ConfirmSheet, LoadingBlock, Pill, Section, Segmented, Sheet } from '../../components/ui'
import { WEEKDAYS_TITLE } from '../../lib/format'
import { haptic } from '../../lib/device'
import { usePid } from '../../state/patient'
import { useToast } from '../../state/toast'
import { useQuery } from '@tanstack/react-query'

const P = (pid: string) => `/p/${pid}`

export function useTemplates(enabled = true) {
  const pid = usePid()
  return useQuery({ queryKey: ['p', pid, 'templates'], queryFn: () => get<{ templates: TemplateBrief[]; situacao: string }>(`${P(pid)}/plan/templates`), enabled })
}

export function useClinicalProfile() {
  const pid = usePid()
  return useQuery({ queryKey: ['p', pid, 'clinical-profile'], queryFn: () => get<ClinicalProfile>(`${P(pid)}/clinical-profile`) })
}

function IssueList({ items, tone }: { items: RuleIssue[]; tone: 'red' | 'yellow' }) {
  if (!items.length) return null
  return (
    <ul className={`issue-list issue-${tone}`}>
      {items.map((i, n) => (
        <li key={n}>
          {i.dia !== undefined && i.dia !== null && <strong>{WEEKDAYS_TITLE[i.dia]} · </strong>}
          {i.mensagem}
        </li>
      ))}
    </ul>
  )
}

/** Treinos prontos: "Usar este treino" copia para um rascunho com as cores recalculadas. */
export function TemplatesSection({ hasDraft, onProfile }: { hasDraft: boolean; onProfile: () => void }) {
  const toast = useToast()
  const q = useTemplates()
  const [pick, setPick] = useState<TemplateBrief | null>(null)
  const use = usePatientMutation(
    (b, slug: string) => post<PlanVersion & { changes: { de: string; para: string | null }[]; check: PlanCheck }>(`${b}/plan/templates/${slug}/use`, {}),
    {
      onSuccess: (r) => {
        haptic('success')
        setPick(null)
        const swaps = r.changes.filter((c) => c.para).map((c) => `${c.de} → ${c.para}`)
        toast(swaps.length ? `Rascunho criado. Trocados para você: ${swaps.join('; ')}.` : 'Rascunho criado. Confira e publique.', 'success')
      },
    },
  )
  const list = (q.data?.templates ?? []).filter((t) => t.location !== 'casa')
  if (q.isPending) return <LoadingBlock rows={2} />
  if (!list.length) return null
  return (
    <Section title="Treinos prontos">
      <div className="list">
        {list.map((t) => (
          <button key={t.slug} type="button" className="row" onClick={() => setPick(t)}>
            <span className="row-icon">
              <LayoutTemplate size={18} aria-hidden />
            </span>
            <span className="row-text">
              <span className="row-title">
                {t.name} {t.status === 'aguardando_confirmacao' && <Pill tone="yellow">aguardando confirmação</Pill>}
              </span>
              <span className="row-sub">
                {t.days} dias · {t.colors.green} verdes · {t.colors.yellow} amarelos
                {t.colors.red ? ` · ${t.colors.red} trocados` : ''}
                {t.fit_text ? ` · ${t.fit_text}` : ''}
              </span>
            </span>
          </button>
        ))}
      </div>
      <p className="small faint">Em casa fica no botão “Hoje não vou à academia”, na tela do dia.</p>
      <ConfirmSheet
        open={!!pick}
        onClose={() => setPick(null)}
        title={pick ? `Usar “${pick.name}”?` : ''}
        text={
          pick && !pick.can_apply
            ? 'Não indicado para o seu perfil. Preencha o perfil ou peça ao profissional para aplicar.'
            : `Vira um rascunho da ficha${hasDraft ? ' (substitui o rascunho atual)' : ''}, com 4 semanas de progressão. Exercício vermelho para você é trocado pelo primeiro substituto permitido. Nada muda no treino até publicar.`
        }
        confirmLabel={pick && !pick.can_apply ? 'Abrir perfil' : 'Usar este treino'}
        loading={use.isPending}
        onConfirm={() => {
          if (!pick) return
          if (!pick.can_apply) {
            setPick(null)
            onProfile()
            return
          }
          use.mutate(pick.slug, {
            onError: (e) => {
              if (e instanceof ApiError && e.code === 'MODELO_FORA_DO_PERFIL') {
                setPick(null)
                onProfile()
              }
              toast(errorMessage(e), 'error')
            },
          })
        }}
      />
    </Section>
  )
}

/** Conferir: erros impedem publicar; avisos amarelos pedem ciência. */
export function CheckSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pid = usePid()
  const q = useQuery({ queryKey: ['p', pid, 'plan', 'check'], queryFn: () => post<PlanCheck>(`${P(pid)}/plan/draft/check`), enabled: open, staleTime: 0, gcTime: 0 })
  const c = q.data
  return (
    <Sheet open={open} onClose={onClose} title="Conferir ficha" size="full">
      {q.isPending ? (
        <LoadingBlock rows={3} />
      ) : !c ? (
        <p className="muted">{errorMessage(q.error)}</p>
      ) : (
        <div className="stack">
          <div className={`state-panel ${c.pode_publicar ? (c.avisos.length ? 's-yellow' : 's-green') : 's-red'}`}>
            <div className="state-panel-head">
              <ClipboardCheck size={18} aria-hidden /> {c.pode_publicar ? (c.avisos.length ? 'Pode publicar, com avisos' : 'Tudo certo para publicar') : 'Ainda não dá para publicar'}
            </div>
          </div>
          <IssueList items={c.erros} tone="red" />
          <IssueList items={c.avisos} tone="yellow" />
          {!c.regras_novas && <p className="small faint">Esta ficha ainda usa exercícios do catálogo antigo. As regras novas valem quando você usar um treino pronto.</p>}
        </div>
      )}
    </Sheet>
  )
}

/** Avisos devolvidos ao publicar: confirmar e publicar mesmo assim. */
export function WarningsConfirm({ issues, onCancel, onConfirm, loading }: { issues: RuleIssue[] | null; onCancel: () => void; onConfirm: () => void; loading: boolean }) {
  const [ok, setOk] = useState(false)
  useEffect(() => setOk(false), [issues])
  return (
    <Sheet
      open={!!issues}
      onClose={onCancel}
      title="Confira os avisos"
      footer={
        <Button block size="lg" disabled={!ok} loading={loading} onClick={onConfirm}>
          Publicar mesmo assim
        </Button>
      }
    >
      <IssueList items={issues ?? []} tone="yellow" />
      <Check checked={ok} onChange={setOk}>
        Entendi os limites. Os itens marcados ficam para o profissional ver.
      </Check>
    </Sheet>
  )
}

export function UndoButton({ latest }: { latest: number }) {
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const undo = usePatientMutation((b, _: void) => post<PlanVersion>(`${b}/plan/undo`), {
    onSuccess: (v) => {
      setConfirm(false)
      toast(`Desfeito. Versão ${v.number} publicada com o conteúdo anterior.`, 'success')
    },
  })
  if (latest < 2) return null
  return (
    <>
      <Button variant="ghost" size="sm" icon={<Undo2 size={16} aria-hidden />} onClick={() => setConfirm(true)}>
        Desfazer última publicação
      </Button>
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Voltar para a versão anterior?"
        text="Nada é apagado: o conteúdo anterior volta como uma versão nova, valendo a partir de hoje."
        confirmLabel="Desfazer"
        loading={undo.isPending}
        onConfirm={() => undo.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}
      />
    </>
  )
}

/** Perfil clínico usado pelos treinos prontos e pelas regras do catálogo. */
export function ProfileSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const q = useClinicalProfile()
  const [conds, setConds] = useState<string[]>([])
  const [lig, setLig] = useState<'tendao' | 'lcp' | 'nao_sei'>('nao_sei')
  const [kneel, setKneel] = useState<'sim' | 'nao' | 'nao_sei'>('nao_sei')
  useEffect(() => {
    if (!open || !q.data) return
    setConds(q.data.conditions)
    setLig(q.data.knee_ligament ?? 'nao_sei')
    setKneel(q.data.kneeling_pain === null ? 'nao_sei' : q.data.kneeling_pain ? 'sim' : 'nao')
  }, [open, q.data])
  const save = usePatientMutation(
    (b, _: void) => put<ClinicalProfile>(`${b}/clinical-profile`, { conditions: conds, knee_ligament: lig, kneeling_pain: kneel === 'nao_sei' ? null : kneel === 'sim' }),
    {
      onSuccess: () => {
        haptic('success')
        toast('Perfil salvo. As cores foram recalculadas.', 'success')
        onClose()
      },
    },
  )
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Perfil para o treino"
      size="full"
      footer={
        <Button block size="lg" loading={save.isPending} onClick={() => save.mutate(undefined, { onError: (e) => toast(errorMessage(e), 'error') })}>
          Salvar perfil
        </Button>
      }
    >
      {!q.data ? (
        <LoadingBlock rows={3} />
      ) : (
        <div className="stack">
          <p className="muted">Fica só no seu perfil e serve para escolher as cores do catálogo. Não aparece em notificação nem relatório.</p>
          <div className="stack-sm">
            <h3 className="sheet-subtitle">Condições</h3>
            {q.data.condition_options.map((c) => (
              <Check key={c.id} checked={conds.includes(c.id)} onChange={(v) => setConds((all) => (v ? [...all, c.id] : all.filter((x) => x !== c.id)))}>
                {c.label}
              </Check>
            ))}
          </div>
          <Segmented
            label="Ligamento do joelho operado"
            value={lig}
            onChange={setLig}
            options={[
              { value: 'tendao', label: 'Tendão (patelar)' },
              { value: 'lcp', label: 'LCP' },
              { value: 'nao_sei', label: 'Não sei' },
            ]}
          />
          <Segmented
            label="Dói ao ajoelhar?"
            value={kneel}
            onChange={setKneel}
            options={[
              { value: 'nao', label: 'Não' },
              { value: 'sim', label: 'Sim' },
              { value: 'nao_sei', label: 'Não sei' },
            ]}
          />
          <p className="small faint">Fase atual: {q.data.phase}. Passar de fase depende do OK do profissional.</p>
        </div>
      )}
    </Sheet>
  )
}

export function ProfileButton({ onClick }: { onClick: () => void }) {
  const q = useClinicalProfile()
  const pending = q.data ? q.data.conditions.length === 0 || q.data.pending_questions.length > 0 : false
  return (
    <Button variant="secondary" size="sm" icon={<UserRound size={16} aria-hidden />} onClick={onClick}>
      {pending ? 'Completar perfil para o treino' : 'Perfil para o treino'}
    </Button>
  )
}
