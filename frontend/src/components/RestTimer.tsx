import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ChevronDown, Pause, Play, SkipForward, Timer } from 'lucide-react'
import { useRestTimer } from '../state/timer'
import { fmtClock } from '../lib/format'
import { haptic } from '../lib/device'
import { Button } from './ui'

// Cronômetro de descanso em tela cheia, com pílula flutuante quando minimizado.
// O tempo vem do horário de término salvo: sobrevive ao bloqueio da tela e à troca de app.

const MIN_KEY = 'alngym.rest.min'

export function RestLayer() {
  const t = useRestTimer()
  const loc = useLocation()
  const navigate = useNavigate()
  const [minimized, setMinimized] = useState(() => sessionStorage.getItem(MIN_KEY) === '1')
  const visible = t.active || t.justFinished

  // um descanso novo sempre abre em tela cheia
  useEffect(() => {
    if (t.data.endAt && t.remaining > t.data.total - 1500) setMinimizedPersist(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.data.endAt])

  function setMinimizedPersist(v: boolean) {
    setMinimized(v)
    try {
      if (v) sessionStorage.setItem(MIN_KEY, '1')
      else sessionStorage.removeItem(MIN_KEY)
    } catch {
      /* sem armazenamento */
    }
  }

  if (!visible) return null
  const inRunner = loc.pathname.startsWith('/treino/')
  const secs = Math.ceil(t.remaining / 1000)
  const done = t.justFinished && !t.active

  if (minimized && !done) {
    return (
      <button
        type="button"
        className={`rest-pill ${inRunner ? 'rest-pill-runner' : ''}`}
        onClick={() => {
          haptic('tap')
          setMinimizedPersist(false)
        }}
        aria-label={`Descanso: ${fmtClock(secs)} restantes. Abrir cronômetro`}
      >
        <Timer size={18} aria-hidden />
        <span className="num">{fmtClock(secs)}</span>
        {t.paused && <span className="rest-pill-go">pausado</span>}
        {!inRunner && t.data.sid && (
          <span
            className="rest-pill-go"
            role="link"
            onClick={(e) => {
              e.stopPropagation()
              navigate(`/treino/${t.data.sid}`, { viewTransition: true })
            }}
          >
            Treino
          </span>
        )}
      </button>
    )
  }

  const total = Math.max(1, t.data.total / 1000)
  const pct = done ? 1 : 1 - t.remaining / 1000 / total
  const R = 118
  const C = 2 * Math.PI * R

  return (
    <div className={`rest-overlay ${done ? 'is-done' : ''}`} role="dialog" aria-modal="true" aria-label="Cronômetro de descanso">
      <button type="button" className="rest-min" onClick={() => (done ? t.dismiss() : setMinimizedPersist(true))} aria-label={done ? 'Fechar' : 'Minimizar cronômetro'}>
        <ChevronDown size={26} aria-hidden />
      </button>
      <p className="rest-label">{done ? 'Descanso concluído' : t.paused ? 'Descanso pausado' : 'Descanso'}</p>
      <div className="rest-dial">
        <svg viewBox="0 0 260 260" aria-hidden>
          <circle cx="130" cy="130" r={R} className="rest-dial-track" />
          <circle cx="130" cy="130" r={R} className="rest-dial-value" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
        </svg>
        <div className="rest-dial-center">
          <span className="rest-time" role="timer" aria-live="off">
            {done ? '0:00' : fmtClock(secs)}
          </span>
          <span className="rest-of">de {fmtClock(total)}</span>
        </div>
      </div>
      {(t.data.next || t.data.label) && (
        <p className="rest-next">
          {done ? 'Agora: ' : 'Próximo: '}
          <strong>{t.data.next || t.data.label}</strong>
        </p>
      )}
      <p className="sr-only" aria-live="assertive">
        {done ? 'Descanso concluído.' : secs === 10 ? 'Faltam 10 segundos.' : ''}
      </p>
      {done ? (
        <div className="rest-cta">
          <Button
            variant="success"
            size="xl"
            block
            onClick={() => {
              t.dismiss()
              if (!inRunner && t.data.sid) navigate(`/treino/${t.data.sid}`, { viewTransition: true })
            }}
          >
            {inRunner ? 'Voltar ao exercício' : 'Voltar ao treino'}
          </Button>
        </div>
      ) : (
        <>
          <div className="rest-actions">
            {[60, 90, 120].map(seconds => <Button key={seconds} variant="secondary" size="sm" onClick={() => t.start(seconds, t.data.label, t.data.sid, t.data.next)}>{seconds} s</Button>)}
          </div>
          <div className="rest-actions">
            <Button variant="secondary" size="lg" onClick={() => t.add(-15)} aria-label="Menos 15 segundos">
              −15 s
            </Button>
            {t.paused ? (
              <Button variant="secondary" size="lg" icon={<Play size={20} aria-hidden />} onClick={t.resume} aria-label="Retomar">
                <span className="sr-only">Retomar</span>
              </Button>
            ) : (
              <Button variant="secondary" size="lg" icon={<Pause size={20} aria-hidden />} onClick={t.pause} aria-label="Pausar">
                <span className="sr-only">Pausar</span>
              </Button>
            )}
            <Button variant="secondary" size="lg" onClick={() => t.add(15)} aria-label="Mais 15 segundos">
              +15 s
            </Button>
          </div>
          <Button variant="ghost" className="rest-skip" icon={<SkipForward size={18} aria-hidden />} onClick={t.skip}>
            Pular descanso
          </Button>
        </>
      )}
    </div>
  )
}
