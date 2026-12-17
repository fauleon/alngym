import { lazy, Suspense } from 'react'
import { Link, Route, Routes } from 'react-router'
import { AuthProvider } from './state/auth'
import { ToastProvider } from './state/toast'
import { RestTimerProvider } from './state/timer'
import { AthleteShell, OfflineSync, PageFallback, ProPatientShell, ProShell, RequireAuth, UpdatePrompt } from './components/Shell'
import { RestLayer } from './components/RestTimer'
import { UrgentScreen } from './components/Urgent'
import { Empty } from './components/ui'
import Login from './pages/auth/Login'
import Today from './pages/Today'

const FirstAccess = lazy(() => import('./pages/auth/FirstAccess'))
const Recover = lazy(() => import('./pages/auth/Recover'))
const Onboarding = lazy(() => import('./pages/auth/Onboarding'))
const InviteAccept = lazy(() => import('./pages/auth/InviteAccept'))
const Workouts = lazy(() => import('./pages/Workouts'))
const Week = lazy(() => import('./pages/Week'))
const Exercise = lazy(() => import('./pages/Exercise'))
const Runner = lazy(() => import('./pages/Runner'))
const SessionDetail = lazy(() => import('./pages/SessionDetail'))
const Health = lazy(() => import('./pages/Health'))
const Report = lazy(() => import('./pages/Report'))
const Gyms = lazy(() => import('./pages/Gyms'))
const GymDetail = lazy(() => import('./pages/GymDetail'))
const Profile = lazy(() => import('./pages/Profile'))
const Account = lazy(() => import('./pages/profile/Account'))
const Security = lazy(() => import('./pages/profile/Security'))
const Clinical = lazy(() => import('./pages/profile/Clinical'))
const PlanEditor = lazy(() => import('./pages/profile/PlanEditor'))
const Library = lazy(() => import('./pages/profile/Library'))
const Admin = lazy(() => import('./pages/profile/Admin'))
const Install = lazy(() => import('./pages/profile/Install'))
const ProHome = lazy(() => import('./pages/pro/ProHome'))
const ProPatient = lazy(() => import('./pages/pro/ProPatient'))
const DevFigures = import.meta.env.DEV ? lazy(() => import('./pages/DevFigures')) : null

function NotFound() {
  return (
    <main className="page page-plain">
      <Empty title="Página não encontrada" text="O endereço pode ter mudado." action={<Link to="/">Ir para o início</Link>} />
    </main>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RestTimerProvider>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/entrar" element={<Login />} />
              <Route path="/recuperar" element={<Recover />} />
              <Route path="/convite" element={<InviteAccept />} />
              {DevFigures && <Route path="/dev/figuras" element={<DevFigures />} />}
              <Route element={<RequireAuth />}>
                <Route path="/primeiro-acesso" element={<FirstAccess />} />
                <Route path="/boas-vindas" element={<Onboarding />} />
                <Route path="/treino/:sid" element={<Runner />} />
                <Route element={<AthleteShell />}>
                  <Route index element={<Today />} />
                  <Route path="semana" element={<Week />} />
                  <Route path="meus-treinos" element={<Workouts />} />
                  <Route path="exercicio/:vid" element={<Exercise />} />
                  <Route path="historico/:sid" element={<SessionDetail />} />
                  <Route path="saude" element={<Health />} />
                  <Route path="relatorio" element={<Report />} />
                  <Route path="academias" element={<Gyms />} />
                  <Route path="academias/:gid" element={<GymDetail />} />
                  <Route path="perfil" element={<Profile />} />
                  <Route path="perfil/conta" element={<Account />} />
                  <Route path="perfil/seguranca" element={<Security />} />
                  <Route path="perfil/clinico" element={<Clinical />} />
                  <Route path="perfil/ficha" element={<PlanEditor />} />
                  <Route path="perfil/biblioteca" element={<Library />} />
                  <Route path="perfil/admin" element={<Admin />} />
                  <Route path="perfil/instalar" element={<Install />} />
                </Route>
                <Route path="/pro" element={<ProShell />}>
                  <Route index element={<ProHome />} />
                  <Route path="conta" element={<Account />} />
                  <Route path="seguranca" element={<Security />} />
                </Route>
                <Route path="/pro/p/:pid" element={<ProPatientShell />}>
                  <Route index element={<ProPatient />} />
                  <Route path="semana" element={<Week />} />
                  <Route path="exercicio/:vid" element={<Exercise />} />
                  <Route path="historico/:sid" element={<SessionDetail />} />
                  <Route path="saude" element={<Health />} />
                  <Route path="clinico" element={<Clinical />} />
                  <Route path="ficha" element={<PlanEditor />} />
                  <Route path="relatorio" element={<Report />} />
                </Route>
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          <RestLayer />
          <UrgentScreen />
          <UpdatePrompt />
          <OfflineSync />
        </RestTimerProvider>
      </AuthProvider>
    </ToastProvider>
  )
}
