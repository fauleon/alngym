import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Stethoscope } from 'lucide-react'
import { ApiError, post } from '../../api/client'
import type { InvitePreview, Me, User } from '../../api/types'
import { Button, Input } from '../../components/ui'
import { PasswordInput, PasswordRules, passwordChecks } from '../../components/password'
import { Logo } from '../../components/Logo'
import { fmtDate, SCOPE_LABELS } from '../../lib/format'
import { useAuth } from '../../state/auth'

function readToken() {
  const h = window.location.hash.replace(/^#/, '')
  return h.startsWith('token=') ? h.slice(6) : h
}

export default function InviteAccept() {
  const { user, logout } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [token] = useState(readToken)
  const [preview, setPreview] = useState<InvitePreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [pw, setPw] = useState('')
  const [registry, setRegistry] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Convite · ALN Gym'
    // O token sai da barra de endereço (e do histórico) assim que é lido.
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
    if (!token || token.length < 10) {
      setError('Link de convite incompleto. Peça um novo ao paciente.')
      return
    }
    post<InvitePreview>('/invites/preview', { token })
      .then((p) => {
        setPreview(p)
        setName(p.recipient_name)
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Não foi possível abrir o convite.'))
  }, [token])

  const accept = useMutation({
    mutationFn: (body: Record<string, string | null>) => post<{ user: User; patient_id: string }>('/invites/accept', { token, ...body }),
    onSuccess: (r) => {
      qc.setQueryData<Me | null>(['me'], (old) => ({ session_id: old?.session_id ?? '', user: r.user }))
      navigate(`/pro/p/${r.patient_id}`, { replace: true })
    },
    onError: (e) => setFormError(e instanceof ApiError ? e.message : 'Não foi possível aceitar o convite.'),
  })

  const pwOk = passwordChecks(pw, username).every((c) => c.ok)

  return (
    <div className="auth">
      <div className="auth-brand">
        <Logo size={44} className="auth-logo" />
        <span className="auth-name">ALN Gym</span>
      </div>
      <div className="auth-hero">
        <h1 className="auth-title">
          Convite para <em>acompanhar.</em>
        </h1>
      </div>
      <div className="auth-card">
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {!error && !preview && <p className="muted">Abrindo convite…</p>}
        {preview && (
          <>
            <div className="invite-head">
              <Stethoscope size={22} aria-hidden />
              <p>
                <strong>{preview.patient_name}</strong> convidou <strong>{preview.recipient_name}</strong> para acompanhar como {preview.specialty_label}.
              </p>
            </div>
            <p className="small">Você poderá:</p>
            <ul className="bullets small">
              {preview.scopes.map((s) => (
                <li key={s}>{SCOPE_LABELS[s] ?? s}</li>
              ))}
            </ul>
            <p className="small faint">O convite vale até {fmtDate(preview.expires_at)} e funciona uma única vez. O paciente pode remover o acesso quando quiser.</p>

            {user?.role === 'professional' ? (
              <Button block size="lg" loading={accept.isPending} onClick={() => accept.mutate({})}>
                Aceitar como {user.display_name}
              </Button>
            ) : user ? (
              <>
                <p className="small">
                  Você está conectado como aluno (@{user.username}). Para aceitar como profissional, saia desta conta.
                </p>
                <Button block variant="secondary" onClick={() => void logout()}>
                  Sair e continuar
                </Button>
              </>
            ) : (
              <form
                className="form"
                onSubmit={(e) => {
                  e.preventDefault()
                  setFormError(null)
                  if (!pwOk) {
                    setFormError('A senha ainda não atende às regras.')
                    return
                  }
                  accept.mutate({ display_name: name.trim(), username: username.trim().toLowerCase(), password: pw, registry: registry.trim() || null })
                }}
              >
                <p className="small">Crie seu acesso profissional:</p>
                <Input label="Seu nome" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
                <Input label="Usuário" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} autoComplete="username" autoCapitalize="none" hint="Letras minúsculas, números, ponto, hífen ou sublinhado." required />
                <PasswordInput label="Senha" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
                <PasswordRules pw={pw} username={username} />
                <Input label="Registro profissional (CRM, CREFITO, CRN…)" value={registry} onChange={(e) => setRegistry(e.target.value)} />
                {formError && (
                  <p className="form-error" role="alert">
                    {formError}
                  </p>
                )}
                <Button type="submit" block size="lg" loading={accept.isPending}>
                  Criar acesso e aceitar
                </Button>
                <p className="auth-link small">
                  Já tem acesso profissional?{' '}
                  <Link to="/entrar" state={{ from: `/convite#${token}` }}>
                    Entrar
                  </Link>
                </p>
              </form>
            )}
            {user?.role === 'professional' && formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
