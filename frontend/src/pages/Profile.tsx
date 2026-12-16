import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { BookOpen, ClipboardList, Download, FileText, KeyRound, LogOut, ShieldCheck, ShieldPlus, UserRound, Users } from 'lucide-react'
import { patch, useClearances, useHolds, useReviews } from '../api/hooks'
import { errorMessage } from '../api/client'
import type { Prefs, User } from '../api/types'
import { AppBar, Avatar, Button, ListRow, Page, Pill, Section, Segmented, Stepper, Switch } from '../components/ui'
import { fmtClock, pluralWord, REGION_LABELS } from '../lib/format'
import { isStandalone, setLocalPrefs } from '../lib/device'
import { useAuth } from '../state/auth'
import { useToast } from '../state/toast'
import { WatchConnect } from '../components/WatchConnect'

export default function Profile() {
  const { user, setUser, logout } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const clearances = useClearances()
  const holds = useHolds()
  const reviews = useReviews('open')

  useEffect(() => {
    document.title = 'Perfil · ALN Gym'
  }, [])

  const save = useMutation({
    mutationFn: (prefs: Partial<Prefs>) => patch<{ user: User }>('/account/profile', { prefs }),
    onSuccess: (r) => setUser(r.user),
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  if (!user) return null
  const p = user.prefs ?? {}
  const set = (next: Partial<Prefs>) => {
    const merged = { ...p, ...next }
    setLocalPrefs({ theme: merged.theme ?? 'auto', sound: merged.rest_sound ?? true, haptics: merged.haptics ?? true })
    setUser({ ...user, prefs: merged })
    save.mutate(next)
  }

  const pending = (clearances.data ?? []).filter((c) => c.status === 'pending').length
  const activeHold = (holds.data ?? []).some((h) => h.status === 'active')
  const openReviews = reviews.data?.length ?? 0
  const step = p.load_step ?? 2.5

  return (
    <>
      <AppBar title="Perfil" />
      <Page>
        <div className="profile-head">
          <Avatar name={user.display_name} size={64} />
          <div>
            <h2 className="profile-name">{user.display_name}</h2>
            <p className="faint">@{user.username}</p>
            {user.regions.length > 0 && (
              <div className="row-wrap">
                {user.regions.map((r) => (
                  <Pill key={r}>{REGION_LABELS[r] ?? r}</Pill>
                ))}
              </div>
            )}
          </div>
        </div>

        <WatchConnect />
        <Section title="Saúde e treino">
          <div className="list">
            <ListRow
              icon={<ShieldCheck size={20} aria-hidden />}
              title="Liberações e restrições"
              subtitle={activeHold ? 'Pausa por sintomas ativa' : pending ? `${pending} ${pluralWord(pending, 'exercício aguardando', 'exercícios aguardando')} liberação` : 'O que está liberado e o que não está'}
              trailing={activeHold ? <Pill tone="red">pausa</Pill> : pending || openReviews ? <Pill tone="yellow">{pending + openReviews}</Pill> : undefined}
              to="/perfil/clinico"
            />
            <ListRow icon={<ClipboardList size={20} aria-hidden />} title="Ficha de treino" subtitle="Editar dias, exercícios, séries e descanso" to="/perfil/ficha" />
            <ListRow icon={<BookOpen size={20} aria-hidden />} title="Biblioteca de exercícios" subtitle="Todos os exercícios, com cor de liberação" to="/perfil/biblioteca" />
            <ListRow icon={<FileText size={20} aria-hidden />} title="Relatório para consulta" subtitle="Treino, sintomas e liberações do período" to="/relatorio" />
            <ListRow icon={<Users size={20} aria-hidden />} title="Equipe e consultas" subtitle="Médico do esporte, nutricionista, fisioterapeuta" to="/saude?aba=consultas" />
          </div>
        </Section>

        <Section title="Durante o treino">
          <div className="card form">
            <Stepper
              label="Descanso padrão (quando a ficha não define)"
              shortLabel="descanso padrão"
              value={p.default_rest_s ?? 90}
              onChange={(v) => set({ default_rest_s: v })}
              step={15}
              min={30}
              max={300}
              format={(v) => fmtClock(v)}
            />
            <p className="faint small">Usado quando a ficha não define o descanso do exercício.</p>
            <div>
              <span className="field-label">Incremento de carga</span>
              <Segmented
                label="Incremento de carga"
                value={String(step)}
                onChange={(v) => set({ load_step: Number(v) })}
                options={[
                  { value: '1', label: '1 kg' },
                  { value: '2', label: '2 kg' },
                  { value: '2.5', label: '2,5 kg' },
                  { value: '5', label: '5 kg' },
                ]}
              />
            </div>
            <Switch label="Som no fim do descanso" hint="Toca mesmo com o app em segundo plano enquanto a tela estiver acesa." checked={p.rest_sound ?? true} onChange={(v) => set({ rest_sound: v })} />
            <Switch label="Vibração" hint="Em aparelhos que permitem (no iPhone o navegador não vibra)." checked={p.haptics ?? true} onChange={(v) => set({ haptics: v })} />
          </div>
        </Section>

        <Section title="Aparência">
          <Segmented
            label="Tema"
            value={p.theme ?? 'auto'}
            onChange={(theme) => set({ theme })}
            options={[
              { value: 'auto', label: 'Automático' },
              { value: 'light', label: 'Claro' },
              { value: 'dark', label: 'Escuro' },
            ]}
          />
        </Section>

        <Section title="Conta">
          <div className="list">
            <ListRow icon={<UserRound size={20} aria-hidden />} title="Dados pessoais" subtitle="Nome, e-mail, fuso e regiões" to="/perfil/conta" />
            <ListRow icon={<KeyRound size={20} aria-hidden />} title="Senha e segurança" subtitle={user.has_recovery_codes ? 'Senha, códigos de recuperação e sessões' : 'Gere seus códigos de recuperação'} to="/perfil/seguranca" />
            {!isStandalone() && <ListRow icon={<Download size={20} aria-hidden />} title="Instalar na tela de início" subtitle="Abre em tela cheia, como app" to="/perfil/instalar" />}
            {user.is_admin && <ListRow icon={<ShieldPlus size={20} aria-hidden />} title="Administração" subtitle="Contas e acessos" to="/perfil/admin" />}
          </div>
        </Section>

        <Button
          variant="ghost"
          block
          icon={<LogOut size={18} aria-hidden />}
          onClick={async () => {
            await logout()
            navigate('/entrar', { replace: true })
          }}
        >
          Sair
        </Button>
        <p className="small faint center">
          ALN Gym · dados de saúde não ficam guardados no aparelho
          {isStandalone() ? '' : ' · versão web'}
        </p>
      </Page>
    </>
  )
}
