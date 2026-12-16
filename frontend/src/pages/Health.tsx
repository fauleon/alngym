import { lazy, Suspense, useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { useAccess } from '../api/hooks'
import { AppBar, LoadingBlock, Page, Segmented } from '../components/ui'
import { useBase } from '../state/patient'

const Diet = lazy(() => import('./health/Diet'))
const Body = lazy(() => import('./health/Body'))
const Care = lazy(() => import('./health/Care'))
const Symptoms = lazy(() => import('./health/Symptoms'))

type Tab = 'dieta' | 'sintomas' | 'corpo' | 'consultas'

export default function Health() {
  const [params, setParams] = useSearchParams()
  const access = useAccess()
  const base = useBase()
  const can = access.data?.can

  const tabs: { value: Tab; label: string }[] = [
    ...(can?.view_nutrition ?? true ? [{ value: 'dieta' as const, label: 'Dieta' }] : []),
    ...(can?.view_health ?? true ? [{ value: 'sintomas' as const, label: 'Sintomas' }, { value: 'corpo' as const, label: 'Corpo' }] : []),
    { value: 'consultas', label: 'Consultas' },
  ]
  const requested = params.get('aba') as Tab | null
  const tab: Tab = tabs.find((t) => t.value === requested)?.value ?? tabs[0].value

  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params)
    next.set('aba', t)
    setParams(next, { replace: true })
  }

  useEffect(() => {
    document.title = 'Saúde · ALN Gym'
  }, [])

  return (
    <>
      <AppBar title="Saúde" subtitle={base ? access.data?.patient.display_name : 'Dieta, corpo, sintomas e consultas'} back={base ? base : undefined} />
      <div className="subnav">
        <Segmented<Tab> label="Seções de saúde" value={tab} onChange={setTab} options={tabs} />
      </div>
      <Page>
        <Suspense fallback={<LoadingBlock />}>
          {tab === 'dieta' && <Diet />}
          {tab === 'sintomas' && <Symptoms />}
          {tab === 'corpo' && <Body />}
          {tab === 'consultas' && <Care />}
        </Suspense>
      </Page>
    </>
  )
}
