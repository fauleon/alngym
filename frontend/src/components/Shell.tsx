import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, Navigate, Outlet, useLocation, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ClipboardList, HeartPulse, House, MapPin, ShieldCheck, Stethoscope, UserRound, WifiOff } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useAuth } from '../state/auth'
import { PatientProvider } from '../state/patient'
import { flushQueue, useQueued } from '../lib/queue'
import { useToast } from '../state/toast'
import { haptic } from '../lib/device'
import { Button, LoadingBlock } from './ui'
import { BrandLogo, Logo } from './Logo'

// ------------------------------------------------------------------ abas

interface Tab {
  to: string
  label: string
  icon: ReactNode
  end?: boolean
  badge?: number
}

export function TabBar({ tabs }: { tabs: Tab[] }) {
  return (
    <nav className="tabbar" aria-label="Navegação principal">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} viewTransition className={({ isActive }) => `tab ${isActive ? 'active' : ''}`} onClick={() => haptic('tap')}>
          <span className="tab-icon">{t.icon}</span>
          <span>{t.label}</span>
          {t.badge ? (
            <span className="tab-badge" aria-label={`${t.badge} pendentes`}>
              {t.badge > 9 ? '9+' : t.badge}
            </span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  )
}

export function PageFallback() {
  return (
    <main className="page">
      <LoadingBlock rows={3} />
    </main>
  )
}

export function AthleteShell() {
  const tabs: Tab[] = [
    { to: '/', label: 'Hoje', icon: <House size={22} aria-hidden />, end: true },
    { to: '/semana', label: 'Semana', icon: <CalendarDays size={22} aria-hidden /> },
    { to: '/saude', label: 'Saúde', icon: <HeartPulse size={22} aria-hidden /> },
    { to: '/academias', label: 'Academias', icon: <MapPin size={22} aria-hidden /> },
    { to: '/perfil', label: 'Perfil', icon: <UserRound size={22} aria-hidden /> },
  ]
  return (
    <div className="app athlete-app">
      <aside className="desktop-brand"><BrandLogo /><small>SEU RITMO. SUA EVOLUÇÃO.</small></aside>
      <header className="desktop-header"><span>SEU ESPAÇO DE TREINO</span><NavLink to="/relatorio">Ver meu relatório ↗</NavLink></header>
      <Suspense fallback={<PageFallback />}>
        <Outlet />
      </Suspense>
      <TabBar tabs={tabs} />
    </div>
  )
}

export function ProShell() {
  return (
    <div className="app">
      <Suspense fallback={<PageFallback />}>
        <Outlet />
      </Suspense>
    </div>
  )
}

/** Profissional olhando um paciente: mesmas telas, outra base de rota e outras abas. */
export function ProPatientShell() {
  const { pid = '' } = useParams()
  const base = `/pro/p/${pid}`
  const tabs: Tab[] = [
    { to: base, label: 'Resumo', icon: <Stethoscope size={22} aria-hidden />, end: true },
    { to: `${base}/semana`, label: 'Semana', icon: <CalendarDays size={22} aria-hidden /> },
    { to: `${base}/saude`, label: 'Saúde', icon: <HeartPulse size={22} aria-hidden /> },
    { to: `${base}/clinico`, label: 'Clínico', icon: <ShieldCheck size={22} aria-hidden /> },
    { to: `${base}/ficha`, label: 'Ficha', icon: <ClipboardList size={22} aria-hidden /> },
  ]
  return (
    <PatientProvider pid={pid} base={base}>
      <div className="app">
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
        <TabBar tabs={tabs} />
      </div>
    </PatientProvider>
  )
}

// ------------------------------------------------------------------ guarda de rotas

function Splash() {
  return (
    <div className="splash" aria-busy="true" aria-label="Carregando">
      <Logo size={72} />
    </div>
  )
}

export function RequireAuth() {
  const { user, loading, error, refresh } = useAuth()
  const loc = useLocation()
  if (loading) return <Splash />
  if (!user) {
    if (error)
      return (
        <div className="auth offline-screen">
          <div className="auth-brand">
            <Logo className="auth-logo" />
            <span className="auth-name">ALN Gym</span>
          </div>
          <div className="auth-card">
            <WifiOff size={28} aria-hidden />
            <p className="card-title">Sem conexão com o servidor</p>
            <p className="muted">Seus dados de saúde não ficam salvos no aparelho, então o app precisa da internet para abrir.</p>
            <Button block onClick={() => void refresh()}>
              Tentar de novo
            </Button>
          </div>
        </div>
      )
    return <Navigate to="/entrar" replace state={{ from: loc.pathname + loc.search }} />
  }
  const path = loc.pathname
  if (user.must_change_password) return path === '/primeiro-acesso' ? <Outlet /> : <Navigate to="/primeiro-acesso" replace />
  if (path === '/primeiro-acesso') return <Navigate to="/" replace />
  const isPro = user.role === 'professional'
  if (isPro && !path.startsWith('/pro')) return <Navigate to="/pro" replace />
  if (!isPro && path.startsWith('/pro')) return <Navigate to="/" replace />
  if (!isPro && !user.onboarded && path !== '/boas-vindas') return <Navigate to="/boas-vindas" replace />
  if (path === '/boas-vindas' && (isPro || user.onboarded)) return <Navigate to="/" replace />
  return <Outlet />
}

// ------------------------------------------------------------------ atualização e fila offline

export function UpdatePrompt() {
  const loc = useLocation()
  const regRef = useRef<ServiceWorkerRegistration | null>(null)
  const lastCheck = useRef(0)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return
      regRef.current = reg
      // com o app aberto, procura versão nova a cada 10 minutos
      window.setInterval(() => void reg.update().catch(() => undefined), 600_000)
    },
  })
  const inWorkout = loc.pathname.startsWith('/treino/')

  // No iPhone o PWA fica pausado em segundo plano e não recarrega ao voltar:
  // procura versão nova sempre que o app volta para a tela (no máximo 1 vez por minuto).
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible' || !regRef.current) return
      const now = Date.now()
      if (now - lastCheck.current < 60_000) return
      lastCheck.current = now
      void regRef.current.update().catch(() => undefined)
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
    }
  }, [])

  // Versão nova pronta: aplica sozinha quando o app volta para a tela ou ao trocar de tela,
  // nunca no meio de um treino (as séries ficam salvas no servidor de qualquer forma).
  const [auto, setAuto] = useState(false)
  useEffect(() => {
    if (!needRefresh || inWorkout) return
    const apply = () => {
      if (document.visibilityState === 'visible') {
        setAuto(true)
        void updateServiceWorker(true)
      }
    }
    document.addEventListener('visibilitychange', apply)
    return () => document.removeEventListener('visibilitychange', apply)
  }, [needRefresh, inWorkout, updateServiceWorker])
  const firstPath = useRef(loc.pathname)
  useEffect(() => {
    if (needRefresh && !inWorkout && loc.pathname !== firstPath.current) {
      setAuto(true)
      void updateServiceWorker(true)
    }
    firstPath.current = loc.pathname
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.pathname])

  if (!needRefresh || inWorkout) return null
  return (
    <div className="update-bar" role="status">
      <span>{auto ? 'Atualizando o app…' : 'Nova versão do app disponível.'}</span>
      {!auto && (
        <button type="button" onClick={() => setNeedRefresh(false)}>
          Depois
        </button>
      )}
      <button type="button" className="strong" onClick={() => void updateServiceWorker(true)}>
        Atualizar
      </button>
    </div>
  )
}

export function OfflineSync() {
  const qc = useQueryClient()
  const toast = useToast()
  const queued = useQueued()
  useEffect(() => {
    const run = () =>
      void flushQueue((r, q, err) => {
        if (r) qc.setQueryData(['p', q.pid, 'session', q.sid], r.session)
        if (err) toast(`Uma série não foi aceita: ${err.message}`, 'warning')
      }).then(() => qc.invalidateQueries({ queryKey: ['p'] }))
    run()
    window.addEventListener('online', run)
    const iv = window.setInterval(() => queued.length && navigator.onLine && run(), 20_000)
    return () => {
      window.removeEventListener('online', run)
      window.clearInterval(iv)
    }
  }, [qc, toast, queued.length])
  return null
}
