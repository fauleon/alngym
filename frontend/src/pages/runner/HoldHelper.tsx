import { useEffect, useRef, useState } from 'react'
import { Ring } from '../../components/charts'
import { beep, haptic, unlockAudio } from '../../lib/device'

/** Ajuda para isometria: conta os segundos de cada contração. Não registra nada sozinho. */
export function HoldHelper({ seconds, onHoldDone }: { seconds: number; onHoldDone: () => void }) {
  const [endAt, setEndAt] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const lastSec = useRef<number | null>(null)

  useEffect(() => {
    if (!endAt) return
    let raf = 0
    const tick = () => {
      const t = Date.now()
      setNow(t)
      const left = Math.ceil((endAt - t) / 1000)
      if (left !== lastSec.current && left > 0 && left <= 3) {
        lastSec.current = left
        beep('tick')
      }
      if (t >= endAt) {
        setEndAt(null)
        lastSec.current = null
        beep('go')
        haptic('success')
        onHoldDone()
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [endAt, onHoldDone])

  const left = endAt ? Math.max(0, (endAt - now) / 1000) : seconds
  return (
    <button
      type="button"
      className="hold-ring"
      onClick={() => {
        unlockAudio()
        haptic('tap')
        if (endAt) {
          setEndAt(null)
          lastSec.current = null
        } else setEndAt(Date.now() + seconds * 1000)
      }}
      aria-label={endAt ? `Contraindo: ${Math.ceil(left)} segundos. Toque para parar` : `Iniciar contração de ${seconds} segundos`}
    >
      <Ring value={endAt ? seconds - left : 0} max={seconds} size={132} stroke={10} label="Tempo de contração">
        <span className="ring-num big">{Math.ceil(left)}</span>
        <span className="ring-cap">{endAt ? 'segure' : 'toque p/ contar'}</span>
      </Ring>
    </button>
  )
}
