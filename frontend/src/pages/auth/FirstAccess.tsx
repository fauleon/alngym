import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Copy, KeyRound, Share } from 'lucide-react'
import { ApiError, post } from '../../api/client'
import type { User } from '../../api/types'
import { Button, Check } from '../../components/ui'
import { PasswordInput, PasswordRules, passwordChecks } from '../../components/password'
import { Logo } from '../../components/Logo'
import { rememberLoginPassword, takeLoginPassword, useAuth, useUser } from '../../state/auth'
import { useToast } from '../../state/toast'
import { copyText, haptic, shareText } from '../../lib/device'

/** Primeiro acesso: troca obrigatória da senha inicial e entrega dos códigos de recuperação. */
export default function FirstAccess() {
  const user = useUser()
  const { setUser, logout } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const remembered = takeLoginPassword()
  const [current, setCurrent] = useState(remembered ?? '')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [saved, setSaved] = useState(false)
  const [nextUser, setNextUser] = useState<User | null>(null)

  useEffect(() => {
    document.title = 'Primeiro acesso · ALN Gym'
  }, [])

  const checks = passwordChecks(pw, user.username, current || undefined)
  const valid = checks.every((c) => c.ok) && pw === pw2 && current.length > 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (pw !== pw2) {
      setError('As duas senhas não são iguais.')
      return
    }
    if (!valid) {
      setError('A nova senha ainda não atende às regras.')
      return
    }
    setBusy(true)
    try {
      const r = await post<{ user: User; recovery_codes: string[] | null }>('/auth/change-password', { current_password: current, new_password: pw })
      rememberLoginPassword(null)
      haptic('success')
      if (r.recovery_codes?.length) {
        setCodes(r.recovery_codes)
        setNextUser(r.user)
      } else {
        setUser(r.user)
        navigate(r.user.onboarded ? '/' : '/boas-vindas', { replace: true })
      }
    } catch (err) {
      haptic('error')
      setError(err instanceof ApiError ? err.message : 'Não foi possível trocar a senha.')
    } finally {
      setBusy(false)
    }
  }

  const finish = () => {
    if (!nextUser) return
    setUser(nextUser)
    navigate(nextUser.onboarded ? '/' : '/boas-vindas', { replace: true })
  }

  if (codes) {
    const text = `ALN Gym — códigos de recuperação de ${user.username}\n${codes.join('\n')}\nCada código funciona uma vez.`
    return (
      <div className="auth">
        <div className="auth-brand">
          <Logo className="auth-logo" />
          <span className="auth-name">ALN Gym</span>
        </div>
        <div className="auth-hero">
          <h1 className="auth-title">
            Guarde seus <em>códigos de recuperação.</em>
          </h1>
        </div>
        <div className="auth-card">
          <p className="muted">
            Se esquecer a senha, um destes códigos permite criar outra. Cada código funciona uma vez. Guarde num gerenciador de senhas ou em papel — eles não
            aparecem de novo.
          </p>
          <div className="codes" aria-label="Códigos de recuperação">
            {codes.map((c) => (
              <span key={c} className="code">
                {c}
              </span>
            ))}
          </div>
          <div className="btn-row">
            <Button
              variant="secondary"
              icon={<Copy size={18} aria-hidden />}
              onClick={async () => toast((await copyText(codes.join('\n'))) ? 'Códigos copiados.' : 'Não foi possível copiar.', 'info')}
            >
              Copiar
            </Button>
            <Button
              variant="secondary"
              icon={<Share size={18} aria-hidden />}
              onClick={async () => {
                const r = await shareText('Códigos ALN Gym', text)
                if (r === 'copied') toast('Códigos copiados.', 'info')
              }}
            >
              Salvar
            </Button>
          </div>
          <Check checked={saved} onChange={setSaved}>
            Guardei os códigos em um lugar seguro.
          </Check>
          <Button size="lg" block disabled={!saved} onClick={finish}>
            Continuar
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="auth">
      <div className="auth-brand">
        <Logo className="auth-logo" />
        <span className="auth-name">ALN Gym</span>
      </div>
      <div className="auth-hero">
        <h1 className="auth-title">
          Primeiro acesso: <em>crie sua senha.</em>
        </h1>
        <p className="hero-sub">A senha inicial é provisória e precisa ser trocada agora.</p>
      </div>
      <form className="auth-card" onSubmit={submit} noValidate>
        <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
        {!remembered && (
          <PasswordInput label="Senha atual (provisória)" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        )}
        <PasswordInput label="Nova senha" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <PasswordRules pw={pw} username={user.username} current={current || undefined} />
        <PasswordInput
          label="Repita a nova senha"
          autoComplete="new-password"
          value={pw2}
          onChange={(e) => setPw2(e.target.value)}
          error={pw2 && pw !== pw2 ? 'As senhas não são iguais.' : null}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" block loading={busy} disabled={!valid} icon={<KeyRound size={18} aria-hidden />}>
          Salvar nova senha
        </Button>
        <button type="button" className="auth-link" onClick={() => void logout()}>
          Sair
        </button>
      </form>
    </div>
  )
}
