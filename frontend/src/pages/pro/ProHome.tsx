import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, KeyRound, LogOut, OctagonAlert, UserRound, Users } from 'lucide-react'
import { useProPatients } from '../../api/hooks'
import { AppBar, Avatar, Button, Empty, ErrorBlock, ListRow, LoadingBlock, Page, Pill, Section } from '../../components/ui'
import { fmtDate, SCOPE_LABELS, SPECIALTY_LABELS } from '../../lib/format'
import { useAuth } from '../../state/auth'

export default function ProHome() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const q = useProPatients()

  useEffect(() => {
    document.title = 'Pacientes · ALN Gym'
  }, [])

  return (
    <>
      <AppBar title="Pacientes" subtitle={user ? `${user.display_name}${user.specialty ? ` · ${SPECIALTY_LABELS[user.specialty] ?? user.specialty}` : ''}` : undefined} />
      <Page>
        {q.isPending && <LoadingBlock rows={3} />}
        {q.isError && <ErrorBlock error={q.error} retry={() => void q.refetch()} />}
        {q.data && q.data.length === 0 && (
          <Empty
            icon={<Users size={30} aria-hidden />}
            title="Nenhum paciente ainda"
            text="Quando um paciente convidar você pelo app, abra o link do convite neste aparelho para vincular."
          />
        )}
        <div className="pro-patients">
          {(q.data ?? []).map((p) => (
            <Link key={p.patient_id} to={`/pro/p/${p.patient_id}`} viewTransition className="patient-card">
              <Avatar name={p.name} size={48} />
              <span className="patient-body">
                <strong>{p.name}</strong>
                <span className="small faint">desde {fmtDate(p.since)}</span>
                <span className="small faint">{p.scopes.map((s) => SCOPE_LABELS[s] ?? s).join(' · ')}</span>
              </span>
              <span className="patient-flags">
                {p.hold && (
                  <Pill tone="red">
                    <OctagonAlert size={12} aria-hidden /> pausa
                  </Pill>
                )}
                {p.pending > 0 && <Pill tone="yellow">{p.pending} pendentes</Pill>}
              </span>
              <ChevronRight size={18} aria-hidden className="row-chevron" />
            </Link>
          ))}
        </div>

        <Section title="Sua conta">
          <div className="list">
            <ListRow icon={<UserRound size={20} aria-hidden />} title="Dados pessoais" to="/pro/conta" />
            <ListRow icon={<KeyRound size={20} aria-hidden />} title="Senha e segurança" to="/pro/seguranca" />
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
      </Page>
    </>
  )
}
