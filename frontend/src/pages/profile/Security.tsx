import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, Download, LogOut, Share, Smartphone } from 'lucide-react'
import { del, post, useAuthSessions } from '../../api/hooks'
import { download, errorMessage } from '../../api/client'
import type { User } from '../../api/types'
import { AppBar, Button, Check, ErrorBlock, Input, LoadingBlock, Page, Pill, Section, Sheet } from '../../components/ui'
import { PasswordInput, PasswordRules, passwordChecks } from '../../components/password'
import { fmtDateTime } from '../../lib/format'
import { copyText, shareText } from '../../lib/device'
import { useAuth } from '../../state/auth'
import { useToast } from '../../state/toast'

export default function Security() {
  const { user, setUser, logout } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const sessions = useAuthSessions()
  const [current, setCurrent] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [tried, setTried] = useState(false)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [regen, setRegen] = useState(false)
  const [regenPw, setRegenPw] = useState('')
  const [delOpen, setDelOpen] = useState(false)
  const [delPw, setDelPw] = useState('')
  const [delConfirm, setDelConfirm] = useState('')
  const pro = user?.role === 'professional'

  const leave = async () => {
    await logout()
    navigate('/entrar', { replace: true })
  }

  const change = useMutation({
    mutationFn: () => post<{ user: User; recovery_codes: string[] | null }>('/auth/change-password', { current_password: current, new_password: pw }),
    onSuccess: (r) => {
      setUser(r.user)
      setCurrent('')
      setPw('')
      setPw2('')
      setTried(false)
      toast('Senha alterada.', 'success')
      if (r.recovery_codes?.length) setCodes(r.recovery_codes)
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const regenerate = useMutation({
    mutationFn: () => post<{ recovery_codes: string[] }>('/auth/recovery-codes', { password: regenPw }),
    onSuccess: (r) => {
      setRegen(false)
      setRegenPw('')
      setCodes(r.recovery_codes)
      if (user) setUser({ ...user, has_recovery_codes: true })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const endSession = useMutation({
    mutationFn: (id: string) => del<{ ok: boolean; current: boolean }>(`/account/sessions/${id}`),
    onSuccess: async (r) => {
      if (r.current) await leave()
      else {
        toast('Sessão encerrada.', 'success')
        void qc.invalidateQueries({ queryKey: ['auth-sessions'] })
      }
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const endAll = useMutation({ mutationFn: () => post('/account/sessions/revoke-all'), onSuccess: leave, onError: (e) => toast(errorMessage(e), 'error') })
  const remove = useMutation({
    mutationFn: () => post('/account/delete', { password: delPw, confirm: delConfirm }),
    onSuccess: async () => {
      setDelOpen(false)
      await leave()
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  if (!user) return null
  const ok = passwordChecks(pw, user.username, current).every((c) => c.ok) && pw === pw2 && !!current
  const codesText = codes ? `ALN Gym — códigos de recuperação de ${user.username}\n${codes.join('\n')}\nCada código funciona uma vez.` : ''

  return (
    <>
      <AppBar title="Senha e segurança" back={pro ? '/pro' : '/perfil'} />
      <Page>
        <Section title="Trocar senha">
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              setTried(true)
              if (ok) change.mutate()
            }}
          >
            <PasswordInput label="Senha atual" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
            <PasswordInput label="Nova senha" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <PasswordRules pw={pw} username={user.username} current={current} />
            <PasswordInput
              label="Repita a nova senha"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              autoComplete="new-password"
              error={tried && pw2 !== pw ? 'As senhas não conferem.' : null}
            />
            <Button type="submit" block loading={change.isPending} disabled={!current || !pw}>
              Trocar senha
            </Button>
          </form>
        </Section>

        <Section title="Códigos de recuperação">
          <p className="small">
            {user.has_recovery_codes
              ? 'Você tem códigos ativos. Gerar novos invalida os anteriores.'
              : 'Você ainda não tem códigos. Sem eles, esquecer a senha significa pedir ajuda ao administrador.'}
          </p>
          <Button variant="secondary" onClick={() => setRegen(true)}>
            Gerar novos códigos
          </Button>
        </Section>

        <Section title="Aparelhos conectados">
          {sessions.isPending ? (
            <LoadingBlock rows={2} />
          ) : sessions.isError ? (
            <ErrorBlock error={sessions.error} retry={() => void sessions.refetch()} />
          ) : (
            <div className="list">
              {sessions.data.map((s) => (
                <div key={s.id} className="row">
                  <span className="row-icon">
                    <Smartphone size={18} aria-hidden />
                  </span>
                  <span className="row-text">
                    <span className="row-title">
                      {s.device_label} {s.current && <Pill tone="brand">este aparelho</Pill>}
                    </span>
                    <span className="row-sub">Último uso: {fmtDateTime(s.last_seen_at)}</span>
                  </span>
                  <Button size="sm" variant="ghost" loading={endSession.isPending && endSession.variables === s.id} onClick={() => endSession.mutate(s.id)}>
                    Encerrar
                  </Button>
                </div>
              ))}
            </div>
          )}
          <Button variant="ghost" icon={<LogOut size={18} aria-hidden />} loading={endAll.isPending} onClick={() => endAll.mutate()}>
            Sair de todos os aparelhos
          </Button>
        </Section>

        <Section title="Seus dados">
          <p className="small">O arquivo contém dados de saúde. Guarde em lugar seguro.</p>
          <Button
            variant="secondary"
            icon={<Download size={18} aria-hidden />}
            onClick={() => download('/account/export', 'alngym-meus-dados.json').catch((e) => toast(errorMessage(e), 'error'))}
          >
            Baixar meus dados (JSON)
          </Button>
          <Button variant="ghost" className="text-danger" onClick={() => setDelOpen(true)}>
            Excluir conta
          </Button>
        </Section>
      </Page>

      <Sheet open={regen} onClose={() => setRegen(false)} title="Gerar novos códigos">
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            if (regenPw) regenerate.mutate()
          }}
        >
          <p className="small">Os códigos atuais deixam de funcionar.</p>
          <PasswordInput label="Sua senha" value={regenPw} onChange={(e) => setRegenPw(e.target.value)} autoComplete="current-password" />
          <Button type="submit" block loading={regenerate.isPending} disabled={!regenPw}>
            Gerar
          </Button>
        </form>
      </Sheet>

      <CodesSheet codes={codes} text={codesText} onClose={() => setCodes(null)} />

      <Sheet open={delOpen} onClose={() => setDelOpen(false)} title="Excluir conta" tone="danger">
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            if (delConfirm === 'EXCLUIR' && delPw) remove.mutate()
          }}
        >
          <p>
            Isso apaga treinos, sintomas, liberações, alimentação e academias, e encerra todos os acessos da equipe. <strong>Não dá para desfazer.</strong>
          </p>
          <p className="small">Se quiser guardar uma cópia, baixe seus dados antes.</p>
          <PasswordInput label="Sua senha" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoComplete="current-password" />
          <Input label="Digite EXCLUIR para confirmar" value={delConfirm} onChange={(e) => setDelConfirm(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
          <Button type="submit" variant="danger" block loading={remove.isPending} disabled={delConfirm !== 'EXCLUIR' || !delPw}>
            Excluir definitivamente
          </Button>
        </form>
      </Sheet>
    </>
  )
}

function CodesSheet({ codes, text, onClose }: { codes: string[] | null; text: string; onClose: () => void }) {
  const toast = useToast()
  const [saved, setSaved] = useState(false)
  return (
    <Sheet open={!!codes} onClose={onClose} title="Seus códigos de recuperação" dismissable={false}>
      <p className="small">Cada código funciona uma vez. Guarde num gerenciador de senhas ou em papel — eles não aparecem de novo.</p>
      <div className="codes" aria-label="Códigos de recuperação">
        {(codes ?? []).map((c) => (
          <span key={c} className="code">
            {c}
          </span>
        ))}
      </div>
      <div className="btn-row">
        <Button variant="secondary" icon={<Copy size={18} aria-hidden />} onClick={async () => toast((await copyText((codes ?? []).join('\n'))) ? 'Códigos copiados.' : 'Não foi possível copiar.', 'info')}>
          Copiar
        </Button>
        <Button
          variant="secondary"
          icon={<Share size={18} aria-hidden />}
          onClick={async () => {
            if ((await shareText('Códigos ALN Gym', text)) === 'copied') toast('Códigos copiados.', 'info')
          }}
        >
          Salvar
        </Button>
      </div>
      <Check checked={saved} onChange={setSaved}>
        Guardei os códigos em lugar seguro
      </Check>
      <Button
        block
        size="lg"
        disabled={!saved}
        onClick={() => {
          setSaved(false)
          onClose()
        }}
      >
        Concluir
      </Button>
    </Sheet>
  )
}
