import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy } from 'lucide-react'
import { post, useAdminUsers } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import type { AdminUser } from '../../api/types'
import { AppBar, Button, ConfirmSheet, ErrorBlock, LoadingBlock, Page, Pill, Sheet } from '../../components/ui'
import { fmtDate, SPECIALTY_LABELS } from '../../lib/format'
import { copyText } from '../../lib/device'
import { useAuth } from '../../state/auth'
import { useToast } from '../../state/toast'

export default function Admin() {
  const { user } = useAuth()
  const toast = useToast()
  const qc = useQueryClient()
  const q = useAdminUsers(!!user?.is_admin)
  const [reset, setReset] = useState<AdminUser | null>(null)
  const [temp, setTemp] = useState<{ user: AdminUser; password: string } | null>(null)

  const doReset = useMutation({
    mutationFn: (u: AdminUser) => post<{ temporary_password: string }>(`/admin/users/${u.id}/reset-password`),
    onSuccess: (r, u) => {
      setReset(null)
      setTemp({ user: u, password: r.temporary_password })
      void qc.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })
  const toggle = useMutation({
    mutationFn: (u: AdminUser) => post<{ active: boolean }>(`/admin/users/${u.id}/toggle-active`),
    onSuccess: (r) => {
      toast(r.active ? 'Conta reativada.' : 'Conta desativada. As sessões dela foram encerradas.', 'success')
      void qc.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  if (!user?.is_admin)
    return (
      <>
        <AppBar title="Administração" back="/perfil" />
        <Page>
          <p>Somente administradores.</p>
        </Page>
      </>
    )

  return (
    <>
      <AppBar title="Administração" subtitle="Contas do app" back="/perfil" />
      <Page>
        <p className="small faint">Profissionais entram pelo convite que o aluno gera em Saúde › Consultas. Aqui você redefine senhas e desativa contas.</p>
        {q.isPending && <LoadingBlock rows={3} />}
        {q.isError && <ErrorBlock error={q.error} retry={() => void q.refetch()} />}
        <div className="list">
          {(q.data ?? []).map((u) => (
            <div key={u.id} className={`admin-row ${u.active ? '' : 'is-off'}`}>
              <div className="row-between">
                <strong>{u.display_name}</strong>
                <span className="row-wrap">
                  {u.is_admin && <Pill tone="brand">admin</Pill>}
                  {!u.active && <Pill tone="red">desativada</Pill>}
                  {u.must_change_password && <Pill tone="yellow">troca de senha pendente</Pill>}
                </span>
              </div>
              <span className="small faint">
                @{u.username} · {u.role === 'professional' ? (SPECIALTY_LABELS[u.specialty ?? ''] ?? 'Profissional') : 'Aluno'} · desde {fmtDate(u.created_at)}
              </span>
              {u.id !== user.id && (
                <div className="row-wrap">
                  <Button size="sm" variant="secondary" onClick={() => setReset(u)}>
                    Redefinir senha
                  </Button>
                  <Button size="sm" variant="ghost" loading={toggle.isPending && toggle.variables?.id === u.id} onClick={() => toggle.mutate(u)}>
                    {u.active ? 'Desativar' : 'Reativar'}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Page>

      <ConfirmSheet
        open={!!reset}
        onClose={() => setReset(null)}
        title={`Redefinir a senha de ${reset?.display_name ?? ''}?`}
        text="Uma senha temporária é gerada e a pessoa precisa trocá-la no próximo acesso. As sessões abertas são encerradas."
        confirmLabel="Gerar senha temporária"
        loading={doReset.isPending}
        onConfirm={() => reset && doReset.mutate(reset)}
      />
      <Sheet open={!!temp} onClose={() => setTemp(null)} title="Senha temporária">
        <p className="small">
          Passe para <strong>{temp?.user.display_name}</strong> por um canal seguro. Ela aparece só agora.
        </p>
        <div className="code-box">{temp?.password}</div>
        <Button
          block
          variant="secondary"
          icon={<Copy size={18} aria-hidden />}
          onClick={async () => {
            if (temp && (await copyText(temp.password))) toast('Senha copiada.', 'success')
          }}
        >
          Copiar
        </Button>
        <Button block onClick={() => setTemp(null)}>
          Concluir
        </Button>
      </Sheet>
    </>
  )
}
