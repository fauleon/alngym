import { useEffect } from 'react'

// ------------------------------------------------------------------ identificadores

export function uuid(): string {
  const c = globalThis.crypto as Crypto & { randomUUID?: () => string }
  if (typeof c.randomUUID === 'function') return c.randomUUID()
  const b = c.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// ------------------------------------------------------------------ plataforma

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ------------------------------------------------------------------ preferências locais (não clínicas)

interface LocalPrefs {
  haptics: boolean
  sound: boolean
  theme: 'auto' | 'light' | 'dark'
}

const PREFS_KEY = 'alngym.prefs'
let prefs: LocalPrefs = { haptics: true, sound: true, theme: 'auto' }
try {
  prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }
} catch {
  /* sem armazenamento */
}

export function setLocalPrefs(p: Partial<LocalPrefs>) {
  prefs = { ...prefs, ...p }
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    /* modo privado */
  }
  if (p.theme) applyTheme(p.theme)
}

export const localPrefs = () => prefs

// ------------------------------------------------------------------ tema

export function applyTheme(theme: LocalPrefs['theme'] = prefs.theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  const dark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  root.dataset.scheme = dark ? 'dark' : 'light'
}

export function watchSystemTheme() {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const fn = () => prefs.theme === 'auto' && applyTheme('auto')
  mq.addEventListener('change', fn)
}

// ------------------------------------------------------------------ vibração

let hapticLabel: HTMLLabelElement | null = null

/** Toque tátil. Android: Vibration API. iOS 18+: alternar um <input switch> gera o toque do sistema. */
export function haptic(kind: 'tap' | 'success' | 'warning' | 'error' = 'tap') {
  if (!prefs.haptics) return
  const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }
  if (typeof nav.vibrate === 'function') {
    const pattern = { tap: 10, success: [14, 60, 22], warning: [30, 80, 30], error: [40, 60, 40, 60, 40] }[kind]
    nav.vibrate(pattern)
    return
  }
  if (!isIOS()) return
  try {
    if (!hapticLabel) {
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.setAttribute('switch', '')
      input.id = 'aln-haptic'
      input.setAttribute('aria-hidden', 'true')
      input.tabIndex = -1
      input.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-10px;top:-10px'
      const label = document.createElement('label')
      label.htmlFor = 'aln-haptic'
      label.setAttribute('aria-hidden', 'true')
      label.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;left:-10px;top:-10px'
      document.body.append(input, label)
      hapticLabel = label
    }
    const times = kind === 'tap' ? 1 : kind === 'success' ? 2 : 3
    for (let i = 0; i < times; i++) setTimeout(() => hapticLabel?.click(), i * 110)
  } catch {
    /* sem suporte */
  }
}

// ------------------------------------------------------------------ som

let audio: AudioContext | null = null

/** Precisa ser chamado dentro de um toque do usuário (política de áudio do iOS). */
export function unlockAudio() {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } }
    if (nav.audioSession) nav.audioSession.type = 'transient'
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!audio) audio = new Ctx()
    if (audio.state === 'suspended') void audio.resume()
    // toque silencioso para destravar
    const o = audio.createOscillator()
    const g = audio.createGain()
    g.gain.value = 0
    o.connect(g).connect(audio.destination)
    o.start()
    o.stop(audio.currentTime + 0.01)
  } catch {
    /* sem áudio */
  }
}

export function beep(kind: 'end' | 'tick' | 'go' = 'end') {
  if (!prefs.sound || !audio) return
  try {
    if (audio.state === 'suspended') void audio.resume()
    const notes = kind === 'end' ? [880, 880, 1320] : kind === 'go' ? [660, 990] : [740]
    const t0 = audio.currentTime + 0.02
    notes.forEach((freq, i) => {
      const o = audio!.createOscillator()
      const g = audio!.createGain()
      o.type = 'sine'
      o.frequency.value = freq
      const start = t0 + i * 0.22
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(0.35, start + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, start + (i === notes.length - 1 ? 0.42 : 0.16))
      o.connect(g).connect(audio!.destination)
      o.start(start)
      o.stop(start + 0.5)
    })
  } catch {
    /* sem áudio */
  }
}

// ------------------------------------------------------------------ tela ligada

interface WakeLockSentinelLike {
  release: () => Promise<void>
  released?: boolean
}

/** Mantém a tela acesa enquanto `active` (treino em andamento). Reativa ao voltar para o app. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } }
    if (!nav.wakeLock) return
    let sentinel: WakeLockSentinelLike | null = null
    let cancelled = false
    const acquire = async () => {
      try {
        if (document.visibilityState !== 'visible') return
        sentinel = await nav.wakeLock!.request('screen')
        if (cancelled) void sentinel.release()
      } catch {
        /* bateria baixa ou sem permissão */
      }
    }
    const onVis = () => {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) void acquire()
    }
    void acquire()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
      void sentinel?.release().catch(() => undefined)
    }
  }, [active])
}

// ------------------------------------------------------------------ compartilhar / copiar

export async function shareText(title: string, text: string, url?: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title, text, url })
      return 'shared'
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'failed'
  }
  try {
    await navigator.clipboard.writeText(url ? `${text}\n${url}` : text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// ------------------------------------------------------------------ links externos

export const mapsUrl = (q: string, lat?: number | null, lng?: number | null) =>
  lat != null && lng != null
    ? `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(q)}`
    : `https://maps.apple.com/?q=${encodeURIComponent(q)}`

export const whatsappUrl = (phone: string, text = '') => {
  let digits = phone.replace(/\D/g, '')
  if (digits.length <= 11) digits = `55${digits}`
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}
