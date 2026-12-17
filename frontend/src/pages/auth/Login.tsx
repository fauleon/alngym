import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { Dumbbell, HeartPulse, ShieldCheck, Timer } from 'lucide-react'
import { ApiError, post } from '../../api/client'
import type { User } from '../../api/types'
import { Button, Input } from '../../components/ui'
import { PasswordInput } from '../../components/password'
import { BrandLogo } from '../../components/Logo'
import { rememberLoginPassword, useAuth } from '../../state/auth'
import { haptic, unlockAudio } from '../../lib/device'

export default function Login() {
  const { user, setUser } = useAuth()
  const navigate = useNavigate()
  const loc = useLocation()
  const from = (loc.state as { from?: string } | null)?.from
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const userRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.title = 'Entrar · ALN Gym'
  }, [])

  if (user) return <Navigate to={from && from !== '/entrar' ? from : '/'} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    unlockAudio()
    setError(null)
    if (!username.trim() || !password) {
      setError('Informe usuário e senha.')
      return
    }
    setBusy(true)
    try {
      const r = await post<{ user: User }>('/auth/login', { username: username.trim(), password })
      haptic('success')
      if (r.user.must_change_password) rememberLoginPassword(password)
      setUser(r.user)
      navigate(r.user.must_change_password ? '/primeiro-acesso' : from && from !== '/entrar' ? from : '/', { replace: true })
    } catch (err) {
      haptic('error')
      if (err instanceof ApiError) setError(err.message)
      else setError('Não foi possível entrar. Tente de novo.')
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth auth-login">
      <div className="auth-brand">
        <BrandLogo />
      </div>
      <div className="auth-hero">
        <p className="auth-eyebrow">SEU RITMO. SUA EVOLUÇÃO.</p>
        <h1 className="auth-title">
          Mais força. Mais saúde. <em>Mais você.</em>
        </h1>
        <p className="auth-description">Seu treino, sua saúde e cada conquista. Tudo no mesmo lugar, um dia de cada vez.</p>
        <div className="auth-features" aria-hidden>
          <span className="count-chip">
            <Dumbbell size={14} /> Ficha semanal
          </span>
          <span className="count-chip">
            <Timer size={14} /> Descanso cronometrado
          </span>
          <span className="count-chip">
            <HeartPulse size={14} /> Consultas e dieta
          </span>
        </div>
      </div>
      <form className="auth-card" onSubmit={submit} noValidate aria-labelledby="login-title">
        <div className="login-heading"><span className="auth-eyebrow">VAMOS CONTINUAR?</span><h2 id="login-title">Seu próximo passo começa aqui.</h2><p>Acesse sua conta para cuidar de você.</p></div>
        <Input
          ref={userRef}
          label="Usuário"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="seu.usuario"
        />
        <PasswordInput label="Senha" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" block loading={busy}>
          Entrar
        </Button>
        <Link className="auth-link" to="/recuperar">
          Esqueci a senha
        </Link>
      </form>
      <p className="auth-foot">
        <ShieldCheck size={14} aria-hidden /> Sessão protegida. Dados de saúde não ficam guardados no aparelho.
      </p>
    </div>
  )
}
