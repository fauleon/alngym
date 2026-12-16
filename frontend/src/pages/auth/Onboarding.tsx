import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, Share, SquarePlus } from 'lucide-react'
import { patch } from '../../api/client'
import type { User } from '../../api/types'
import { Button, Chip, Input, Select, TextArea } from '../../components/ui'
import { StatusBadge } from '../../components/status'
import { Logo } from '../../components/Logo'
import { useAuth, useUser } from '../../state/auth'
import { useToast } from '../../state/toast'
import { errorMessage } from '../../api/client'
import { REGION_LABELS, tzLabel } from '../../lib/format'
import { isIOS, isStandalone } from '../../lib/device'

export const TIMEZONES = [
  'America/Sao_Paulo',
  'America/Bahia',
  'America/Fortaleza',
  'America/Recife',
  'America/Belem',
  'America/Manaus',
  'America/Cuiaba',
  'America/Campo_Grande',
  'America/Porto_Velho',
  'America/Boa_Vista',
  'America/Rio_Branco',
  'America/Noronha',
  'Europe/Lisbon',
  'America/New_York',
  'UTC',
]

export default function Onboarding() {
  const user = useUser()
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [name, setName] = useState(user.display_name)
  const detected = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, [])
  const [tz, setTz] = useState(user.timezone || detected)
  const [regions, setRegions] = useState<string[]>(user.regions ?? [])
  const [goals, setGoals] = useState(user.goals ?? '')
  const [busy, setBusy] = useState(false)
  const showInstall = isIOS() && !isStandalone()
  const total = showInstall ? 4 : 3

  useEffect(() => {
    document.title = 'Boas-vindas · ALN Gym'
  }, [])

  const finish = async () => {
    setBusy(true)
    try {
      const r = await patch<{ user: User }>('/account/profile', {
        display_name: name.trim() || user.display_name,
        timezone: tz,
        regions,
        goals: goals.trim() || null,
        onboarded: true,
      })
      setUser(r.user)
      navigate('/', { replace: true })
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  const next = () => (step + 1 >= total ? void finish() : setStep(step + 1))
  const tzOptions = TIMEZONES.includes(tz) ? TIMEZONES : [tz, ...TIMEZONES]

  return (
    <div className="auth">
      <div className="auth-brand">
        <Logo className="auth-logo" />
        <span className="auth-name">ALN Gym</span>
      </div>
      <div className="onb-steps" aria-label={`Etapa ${step + 1} de ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i <= step ? 'is-on' : ''} />
        ))}
      </div>

      {step === 0 && (
        <>
          <div className="auth-hero">
            <h1 className="auth-title">
              Boas-vindas, <em>{name.split(' ')[0] || 'atleta'}.</em>
            </h1>
            <p className="hero-sub">Dois ajustes rápidos e o seu treino da semana aparece.</p>
          </div>
          <div className="auth-card">
            <Input label="Como quer ser chamado" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            <Select label="Fuso horário" hint="Define o que é “hoje” na sua ficha." value={tz} onChange={(e) => setTz(e.target.value)}>
              {tzOptions.map((z) => (
                <option key={z} value={z}>
                  {tzLabel(z)}
                  {z === detected ? ' (deste aparelho)' : ''}
                </option>
              ))}
            </Select>
            <TextArea label="Objetivo (opcional)" value={goals} maxLength={2000} onChange={(e) => setGoals(e.target.value)} placeholder="Ex.: voltar a treinar sem dor e ganhar força" />
            <Button size="lg" block onClick={next} trailing={<ArrowRight size={18} aria-hidden />}>
              Continuar
            </Button>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <div className="auth-hero">
            <h1 className="auth-title">
              Regiões que pedem <em>atenção.</em>
            </h1>
            <p className="hero-sub">Antes de cada treino, o app pergunta como elas estão. Você pode mudar depois no perfil.</p>
          </div>
          <div className="auth-card">
            <div className="row-wrap" role="group" aria-label="Regiões">
              {Object.entries(REGION_LABELS).map(([id, label]) => (
                <Chip key={id} selected={regions.includes(id)} onClick={() => setRegions((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]))}>
                  {label}
                </Chip>
              ))}
            </div>
            <div className="btn-row">
              <Button variant="secondary" onClick={() => setStep(0)}>
                Voltar
              </Button>
              <Button onClick={next}>Continuar</Button>
            </div>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <div className="auth-hero">
            <h1 className="auth-title">
              Cada exercício tem <em>uma cor.</em>
            </h1>
            <p className="hero-sub">E sempre um ícone e um texto — a cor nunca aparece sozinha.</p>
          </div>
          <div className="auth-card">
            <div className="legend-rows">
              <div>
                <StatusBadge state="green" />
                <p>Liberado nas condições registradas. Mostra quem orientou e até quando vale.</p>
              </div>
              <div>
                <StatusBadge state="yellow" />
                <p>Falta confirmar algo: liberação, dose, aparelho ou sintomas de hoje. Não inicia até resolver.</p>
              </div>
              <div>
                <StatusBadge state="red" />
                <p>Fora do treino agora, com o motivo. Nenhum botão de iniciar aparece.</p>
              </div>
            </div>
            <p className="note">
              Sua ficha veio do guia de referência. Itens marcados “verde se liberado” começam em <strong>Ajustar antes</strong> até você registrar a liberação
              recebida do profissional.
            </p>
            <div className="btn-row">
              <Button variant="secondary" onClick={() => setStep(1)}>
                Voltar
              </Button>
              <Button onClick={next} loading={busy && !showInstall}>
                {showInstall ? 'Continuar' : 'Começar'}
              </Button>
            </div>
          </div>
        </>
      )}

      {step === 3 && showInstall && (
        <>
          <div className="auth-hero">
            <h1 className="auth-title">
              Coloque na <em>tela de início.</em>
            </h1>
            <p className="hero-sub">Abre em tela cheia, como um app, e mantém a tela acesa durante o treino.</p>
          </div>
          <div className="auth-card">
            <ol className="steps">
              <li>
                Toque em <Share size={16} aria-label="Compartilhar" /> na barra do Safari.
              </li>
              <li>
                Escolha <strong>Adicionar à Tela de Início</strong> <SquarePlus size={16} aria-hidden />.
              </li>
              <li>Abra o ALN Gym pelo ícone novo.</li>
            </ol>
            <Button size="lg" block loading={busy} onClick={next}>
              Começar
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
