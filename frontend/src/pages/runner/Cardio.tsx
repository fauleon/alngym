import { useEffect, useRef, useState } from 'react'
import { Check, Pause, Play, RotateCcw } from 'lucide-react'
import type { SessionItem } from '../../api/types'
import { Button, Stepper } from '../../components/ui'
import { fmtClock, fmtNum } from '../../lib/format'
import { haptic, unlockAudio } from '../../lib/device'

// Cronômetro de cardio por horário de início: continua certo com a tela bloqueada.
// Cada trecho registrado vira um segmento; os minutos somam na meta do dia.

interface SW {
  startedAt: number | null
  acc: number
}

const key = (sid: string, iid: string) => `alngym.sw.${sid}.${iid}`

function load(k: string): SW {
  try {
    return { startedAt: null, acc: 0, ...JSON.parse(localStorage.getItem(k) || '{}') }
  } catch {
    return { startedAt: null, acc: 0 }
  }
}

export function CardioPanel({
  sid,
  item,
  busy,
  onRegister,
  onFinish,
}: {
  sid: string
  item: SessionItem
  busy: boolean
  onRegister: (durationS: number) => Promise<boolean>
  /** Abre "Encerrar/Pular exercício". */
  onFinish: () => void
}) {
  const k = key(sid, item.id)
  const [sw, setSw] = useState<SW>(() => load(k))
  const [now, setNow] = useState(Date.now())
  const [manual, setManual] = useState(false)
  const [manualMin, setManualMin] = useState(10)
  const raf = useRef(0)

  useEffect(() => {
    setSw(load(k))
  }, [k])

  useEffect(() => {
    try {
      if (sw.startedAt || sw.acc) localStorage.setItem(k, JSON.stringify(sw))
      else localStorage.removeItem(k)
    } catch {
      /* sem armazenamento */
    }
  }, [sw, k])

  useEffect(() => {
    if (!sw.startedAt) return
    let last = 0
    const tick = (t: number) => {
      if (t - last > 250) {
        last = t
        setNow(Date.now())
      }
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    const iv = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      cancelAnimationFrame(raf.current)
      window.clearInterval(iv)
    }
  }, [sw.startedAt])

  const elapsed = sw.acc + (sw.startedAt ? now - sw.startedAt : 0)
  // A meta é do dia: soma o que já foi feito em outra sessão de hoje.
  const otherMin = item.day_other_min ?? 0
  const doneMin = item.sets.reduce((a, s) => a + (s.duration_s ?? 0), 0) / 60 + otherMin
  const tMin = (item.target.duration_min_s ?? 0) / 60
  const tMax = (item.target.duration_max_s ?? 0) / 60
  const warm = (item.target.warmup_s ?? 0) / 60
  const running = sw.startedAt !== null

  const toggle = () => {
    unlockAudio()
    haptic('tap')
    setSw((s) => (s.startedAt ? { startedAt: null, acc: s.acc + (Date.now() - s.startedAt) } : { ...s, startedAt: Date.now() }))
    setNow(Date.now())
  }

  const register = async () => {
    const secs = Math.round(elapsed / 1000)
    if (secs < 30) return
    const ok = await onRegister(secs)
    if (ok) setSw({ startedAt: null, acc: 0 })
  }

  const reached = tMin > 0 && doneMin >= tMin
  const left = Math.max(0, Math.ceil(tMin - doneMin))
  const elapsedMin = Math.round(elapsed / 60000)

  return (
    <div className="stack">
      <div className="target-grid">
        <div className="target-box">
          <div className="lab">Meta</div>
          <div className="val">{tMin ? (tMax > tMin ? `${fmtNum(tMin, 0)}–${fmtNum(tMax, 0)} min` : `${fmtNum(tMin, 0)} min`) : item.target.text || 'Livre'}</div>
          {warm > 0 && <div className="faint">inclui {fmtNum(warm, 0)} min de aquecimento</div>}
        </div>
        <div className={`target-box ${reached ? 'done' : ''}`}>
          <div className="lab">Feito hoje</div>
          <div className="val">{fmtNum(doneMin, 0)} min</div>
          <div className="faint">
            {reached ? 'meta cumprida' : tMin ? `faltam ${left} min` : ''}
            {item.sets.length > 0 && ` · ${item.sets.length} ${item.sets.length === 1 ? 'trecho' : 'trechos'}`}
          </div>
          {otherMin >= 1 && <div className="faint">{fmtNum(otherMin, 0)} min de outro treino hoje</div>}
        </div>
      </div>

      <div className="stopwatch-card">
        <div className="stopwatch" role="timer" aria-label={`Cronômetro: ${fmtClock(elapsed / 1000)}`}>
          {fmtClock(elapsed / 1000)}
        </div>
        <p className="faint center">{running ? 'Contando — pode bloquear a tela.' : elapsed > 0 ? 'Pausado' : 'Toque em Iniciar quando começar.'}</p>
      </div>

      {manual ? (
        <div className="stack-sm">
          <Stepper label="minutos" value={manualMin} onChange={setManualMin} min={1} max={240} unit="min" />
          <Button
            variant="secondary"
            block
            loading={busy}
            onClick={async () => {
              const ok = await onRegister(manualMin * 60)
              if (ok) setManual(false)
            }}
          >
            Registrar {manualMin} min
          </Button>
        </div>
      ) : (
        <button type="button" className="link-btn center" onClick={() => setManual(true)}>
          Esqueceu o cronômetro? Registrar minutos manualmente
        </button>
      )}

      {/* controles ao alcance do polegar, como nas séries */}
      <div className="runner-dock">
        {elapsed >= 30_000 && (
          <Button variant="success" size="xl" block loading={busy} onClick={() => void register()}>
            Registrar {elapsedMin === 0 ? fmtClock(elapsed / 1000) : `${fmtNum(elapsedMin, 0)} min`}
          </Button>
        )}
        <div className="btn-row">
          {elapsed > 0 && !running && (
            <Button variant="secondary" size="lg" icon={<RotateCcw size={18} aria-hidden />} onClick={() => setSw({ startedAt: null, acc: 0 })} aria-label="Zerar cronômetro">
              Zerar
            </Button>
          )}
          <Button
            variant={running || reached ? 'secondary' : 'primary'}
            size="lg"
            icon={running ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
            onClick={toggle}
          >
            {running ? 'Pausar' : elapsed > 0 ? 'Continuar' : reached ? 'Mais um trecho' : 'Iniciar'}
          </Button>
        </div>
        {reached && elapsed === 0 ? (
          <Button variant="success" size="lg" block icon={<Check size={20} aria-hidden />} onClick={onFinish}>
            Concluir exercício
          </Button>
        ) : (
          <Button variant="secondary" block onClick={onFinish}>
            {item.sets.length ? 'Encerrar exercício' : 'Pular exercício'}
          </Button>
        )}
      </div>
    </div>
  )
}
