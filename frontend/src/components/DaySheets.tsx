import { useState } from 'react'
import { CalendarClock, CalendarX, House } from 'lucide-react'
import { post, usePatientMutation } from '../api/hooks'
import type { WeekDay } from '../api/types'
import { errorMessage } from '../api/client'
import { fmtDayShort, WEEKDAYS_TITLE } from '../lib/format'
import { haptic } from '../lib/device'
import { useToast } from '../state/toast'
import { Button, Sheet } from './ui'

type Action = 'home' | 'skip' | 'move' | 'clear'

export function useDayOverride() {
  const toast = useToast()
  return usePatientMutation(
    (base, v: { date: string; action: Action; to?: string }) =>
      post<{ ok: boolean; warnings: string[] }>(`${base}/days/${v.date}/override`, { action: v.action, to: v.to ?? null }),
    {
      onSuccess: (r) => {
        haptic('success')
        if (r.warnings.length) toast(r.warnings.join(' '), 'warning')
      },
    },
  )
}

/** "Hoje não vou à academia": treinar em casa, mover para outro dia ou registrar que não fui. */
export function NotGoingSheet({ open, onClose, day, days }: { open: boolean; onClose: () => void; day: WeekDay; days: WeekDay[] }) {
  const toast = useToast()
  const mut = useDayOverride()
  const [moving, setMoving] = useState(false)
  const targets = days.filter((d) => d.date > day.date && d.status !== 'done' && d.status !== 'done_home' && d.sessions.length === 0)

  const run = (action: Action, to?: string) =>
    mut.mutate(
      { date: day.date, action, to },
      {
        onSuccess: () => {
          toast(action === 'home' ? 'Hoje é treino em casa.' : action === 'skip' ? 'Registrado. Amanhã segue normal, sem compensar.' : 'Treino movido.', 'success')
          setMoving(false)
          onClose()
        },
        onError: (e) => toast(errorMessage(e), 'error'),
      },
    )

  return (
    <Sheet open={open} onClose={onClose} title={moving ? 'Mover para qual dia?' : 'Hoje não vou à academia'}>
      {moving ? (
        <div className="stack-sm">
          {targets.length === 0 && <p className="muted">Não sobrou dia livre nesta semana. Dia perdido não acumula: tudo bem.</p>}
          {targets.map((d) => (
            <Button key={d.date} variant="secondary" block loading={mut.isPending && mut.variables?.to === d.date} onClick={() => run('move', d.date)}>
              {WEEKDAYS_TITLE[d.weekday]}, {fmtDayShort(d.date)} · {d.items.length ? `troca com ${d.focus}` : 'dia livre'}
            </Button>
          ))}
          <Button variant="ghost" block onClick={() => setMoving(false)}>
            Voltar
          </Button>
        </div>
      ) : (
        <div className="stack-sm">
          <Button variant="secondary" block size="lg" icon={<House size={18} aria-hidden />} loading={mut.isPending && mut.variables?.action === 'home'} onClick={() => run('home')}>
            Treinar em casa
          </Button>
          <Button variant="secondary" block size="lg" icon={<CalendarClock size={18} aria-hidden />} onClick={() => setMoving(true)}>
            Mover para outro dia
          </Button>
          <Button variant="secondary" block size="lg" icon={<CalendarX size={18} aria-hidden />} loading={mut.isPending && mut.variables?.action === 'skip'} onClick={() => run('skip')}>
            Registrar que não fui
          </Button>
          <p className="faint small">Dia perdido não acumula. Nunca juntar dois treinos nem somar a bicicleta de dois dias.</p>
        </div>
      )}
    </Sheet>
  )
}
