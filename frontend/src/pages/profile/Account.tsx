import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { patch } from '../../api/hooks'
import { errorMessage } from '../../api/client'
import type { User } from '../../api/types'
import { AppBar, Button, Chip, Input, Page, Section, Select, TextArea } from '../../components/ui'
import { TIMEZONES } from '../auth/Onboarding'
import { REGION_LABELS, tzLabel } from '../../lib/format'
import { useAuth } from '../../state/auth'
import { useToast } from '../../state/toast'

export default function Account() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(user?.display_name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [tz, setTz] = useState(user?.timezone ?? 'America/Sao_Paulo')
  const [regions, setRegions] = useState<string[]>(user?.regions ?? [])
  const [goals, setGoals] = useState(user?.goals ?? '')
  const pro = user?.role === 'professional'

  const save = useMutation({
    mutationFn: () =>
      patch<{ user: User }>('/account/profile', {
        display_name: name.trim(),
        email: email.trim() || null,
        timezone: tz,
        ...(pro ? {} : { regions, goals: goals.trim() || null }),
      }),
    onSuccess: (r) => {
      setUser(r.user)
      toast('Dados salvos.', 'success')
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  })

  if (!user) return null
  const zones = TIMEZONES.includes(tz) ? TIMEZONES : [tz, ...TIMEZONES]

  return (
    <>
      <AppBar title="Dados pessoais" back={pro ? '/pro' : '/perfil'} />
      <Page>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          <Input label="Usuário" value={user.username} disabled hint="O usuário de acesso não muda." />
          <Input label="E-mail (opcional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" hint="Usado só para identificar a conta. O app não envia e-mails de marketing." />
          <Select label="Fuso horário" value={tz} onChange={(e) => setTz(e.target.value)} hint="Define o que é “hoje” na semana de treino.">
            {zones.map((z) => (
              <option key={z} value={z}>
                {tzLabel(z)}
              </option>
            ))}
          </Select>
          {!pro && (
            <>
              <Section title="Regiões que você acompanha">
                <p className="small faint">Aparecem no “como você está” antes do treino e no dia seguinte.</p>
                <div className="chip-row">
                  {Object.entries(REGION_LABELS).map(([id, label]) => (
                    <Chip key={id} selected={regions.includes(id)} onClick={() => setRegions(regions.includes(id) ? regions.filter((r) => r !== id) : [...regions, id])}>
                      {label}
                    </Chip>
                  ))}
                </div>
              </Section>
              <TextArea label="Objetivos" rows={3} value={goals} onChange={(e) => setGoals(e.target.value)} placeholder="ex.: fortalecer a lombar, voltar a correr sem dor" />
            </>
          )}
          <Button type="submit" block size="lg" loading={save.isPending} disabled={!name.trim()}>
            Salvar
          </Button>
        </form>
      </Page>
    </>
  )
}
