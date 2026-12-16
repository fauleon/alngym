import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError, post } from '../../api/client'
import { Button, Input } from '../../components/ui'
import { PasswordInput, PasswordRules, passwordChecks } from '../../components/password'
import { Logo } from '../../components/Logo'
import { useToast } from '../../state/toast'
import { haptic } from '../../lib/device'

export default function Recover() {
  const navigate = useNavigate()
  const toast = useToast()
  const [username, setUsername] = useState('')
  const [code, setCode] = useState('')
  const [pw, setPw] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.title = 'Recuperar acesso · ALN Gym'
  }, [])

  const valid = username.trim() && code.trim().length >= 8 && passwordChecks(pw, username).every((c) => c.ok)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const r = await post<{ message: string }>('/auth/recover', { username: username.trim(), code: code.trim(), new_password: pw })
      haptic('success')
      toast(r.message, 'success')
      navigate('/entrar', { replace: true })
    } catch (err) {
      haptic('error')
      setError(err instanceof ApiError ? err.message : 'Não foi possível redefinir.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth-brand">
        <Logo className="auth-logo" />
        <span className="auth-name">ALN Gym</span>
      </div>
      <div className="auth-hero">
        <h1 className="auth-title">
          Recuperar <em>acesso.</em>
        </h1>
        <p className="hero-sub">Use um dos códigos de recuperação que você guardou no primeiro acesso.</p>
      </div>
      <form className="auth-card" onSubmit={submit} noValidate>
        <Input label="Usuário" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
        <Input
          label="Código de recuperação"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="one-time-code"
          placeholder="ABCD-EFGH"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        <PasswordInput label="Nova senha" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <PasswordRules pw={pw} username={username} />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" block loading={busy} disabled={!valid}>
          Redefinir senha
        </Button>
        <p className="faint center">Sem códigos? Peça ao administrador do app uma senha provisória.</p>
        <Link className="auth-link" to="/entrar">
          Voltar ao login
        </Link>
      </form>
    </div>
  )
}
