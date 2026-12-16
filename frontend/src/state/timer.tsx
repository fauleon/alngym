import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { beep, haptic } from '../lib/device'
import { PRIVATE_DATA_CLEARED } from '../lib/privateData'

// Cronômetro de descanso baseado no horário de término: se o iPhone bloquear ou o app
// for suspenso, o tempo restante é recalculado ao voltar. Nenhuma série é concluída sozinha.

interface TimerData {
  endAt: number | null // epoch ms enquanto corre
  pausedLeft: number | null // ms restantes quando pausado
  total: number // ms
  label: string
  next: string
  sid: string | null
  finishedAt: number | null
}

const EMPTY: TimerData = { endAt: null, pausedLeft: null, total: 0, label: '', next: '', sid: null, finishedAt: null }
const KEY = 'alngym.rest'

function load(): TimerData {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY
    const d = { ...EMPTY, ...JSON.parse(raw) } as TimerData
    // descarta cronômetros antigos (mais de 1 h)
    const ref = d.endAt ?? d.finishedAt ?? 0
    if (ref && Date.now() - ref > 3_600_000) return EMPTY
    return d
  } catch {
    return EMPTY
  }
}

interface TimerValue {
  data: TimerData
  remaining: number // ms
  running: boolean
  paused: boolean
  active: boolean // correndo ou pausado
  justFinished: boolean
  start: (seconds: number, label: string, sid: string | null, next?: string) => void
  pause: () => void
  resume: () => void
  add: (seconds: number) => void
  skip: () => void
  dismiss: () => void
}

const TimerContext = createContext<TimerValue | null>(null)

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<TimerData>(load)
  const [now, setNow] = useState(() => Date.now())
  const firedFor = useRef<number | null>(null)

  useEffect(() => {
    const clear = () => { setData(EMPTY); firedFor.current = null }
    window.addEventListener(PRIVATE_DATA_CLEARED, clear)
    return () => window.removeEventListener(PRIVATE_DATA_CLEARED, clear)
  }, [])

  useEffect(() => {
    try {
      if (data.endAt || data.pausedLeft || data.finishedAt) localStorage.setItem(KEY, JSON.stringify(data))
      else localStorage.removeItem(KEY)
    } catch {
      /* sem armazenamento */
    }
  }, [data])

  const running = data.endAt !== null
  useEffect(() => {
    if (!running) return
    let raf = 0
    let last = 0
    const tick = (t: number) => {
      if (t - last > 200) {
        last = t
        setNow(Date.now())
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const onVis = () => setNow(Date.now())
    document.addEventListener('visibilitychange', onVis)
    // rAF para em segundo plano; o intervalo garante o disparo se a aba continuar viva
    const iv = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(iv)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [running])

  const remaining = data.endAt !== null ? Math.max(0, data.endAt - now) : data.pausedLeft ?? 0

  useEffect(() => {
    if (data.endAt !== null && now >= data.endAt) {
      const endAt = data.endAt
      if (firedFor.current !== endAt) {
        firedFor.current = endAt
        // só toca se terminou agora (não ao reabrir o app muito depois)
        if (now - endAt < 4000) {
          beep('end')
          haptic('success')
        }
      }
      setData((d) => (d.endAt === endAt ? { ...d, endAt: null, pausedLeft: null, finishedAt: endAt } : d))
    }
  }, [now, data.endAt])

  const start = useCallback((seconds: number, label: string, sid: string | null, next = '') => {
    const ms = Math.max(5, seconds) * 1000
    setNow(Date.now())
    setData({ endAt: Date.now() + ms, pausedLeft: null, total: ms, label, next, sid, finishedAt: null })
  }, [])

  const pause = useCallback(() => {
    setData((d) => (d.endAt ? { ...d, pausedLeft: Math.max(0, d.endAt - Date.now()), endAt: null } : d))
  }, [])

  const resume = useCallback(() => {
    setNow(Date.now())
    setData((d) => (d.pausedLeft !== null ? { ...d, endAt: Date.now() + d.pausedLeft, pausedLeft: null } : d))
  }, [])

  const add = useCallback((seconds: number) => {
    setNow(Date.now())
    setData((d) => {
      if (d.endAt) {
        const endAt = Math.max(Date.now() + 1000, d.endAt + seconds * 1000)
        return { ...d, endAt, total: Math.max(d.total + seconds * 1000, endAt - Date.now()) }
      }
      if (d.pausedLeft !== null) {
        const left = Math.max(1000, d.pausedLeft + seconds * 1000)
        return { ...d, pausedLeft: left, total: Math.max(d.total + seconds * 1000, left) }
      }
      return d
    })
  }, [])

  const skip = useCallback(() => setData(EMPTY), [])
  const dismiss = useCallback(() => setData(EMPTY), [])

  const value = useMemo<TimerValue>(
    () => ({
      data,
      remaining,
      running,
      paused: data.pausedLeft !== null,
      active: running || data.pausedLeft !== null,
      justFinished: data.finishedAt !== null,
      start,
      pause,
      resume,
      add,
      skip,
      dismiss,
    }),
    [data, remaining, running, start, pause, resume, add, skip, dismiss],
  )
  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>
}

export function useRestTimer() {
  const v = useContext(TimerContext)
  if (!v) throw new Error('RestTimerProvider ausente')
  return v
}
