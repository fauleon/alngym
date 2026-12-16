import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, del, get, patch, post, put } from './client'
import type * as T from './types'
import { usePid } from '../state/patient'

// Chaves: tudo que é do paciente fica sob ['p', pid, ...] para invalidar de uma vez
// (uma liberação nova muda cores na semana, no detalhe e na sessão).

export const P = (pid: string) => `/p/${pid}`

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await get<T.Me>('/auth/me')
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null
        throw e
      }
    },
    staleTime: 60_000,
    retry: (n, e) => !(e instanceof ApiError && e.status > 0) && n < 3,
  })
}

function usePQ<R>(parts: unknown[], path: string | null, opts: { enabled?: boolean; keep?: boolean; staleTime?: number; refetchInterval?: number } = {}) {
  const pid = usePid()
  return useQuery({
    queryKey: ['p', pid, ...parts],
    queryFn: ({ signal }) => get<R>(`${P(pid)}${path}`, signal),
    enabled: path !== null && (opts.enabled ?? true),
    placeholderData: opts.keep ? keepPreviousData : undefined,
    staleTime: opts.staleTime,
    refetchInterval: opts.refetchInterval,
  })
}

export const useAccess = () => usePQ<T.Access>(['access'], '/access', { staleTime: 60_000 })
export const useWeek = (start?: string, preview?: 'draft') =>
  usePQ<T.Week>(['week', start ?? '', preview ?? ''], `/week${qs({ start, preview })}`, { keep: true })
export const useLibrary = () => usePQ<T.LibraryItem[]>(['library'], '/library', { staleTime: 60_000 })
export const useVariant = (vid: string | undefined) => usePQ<T.VariantDetail>(['variant', vid], vid ? `/variants/${vid}` : null)
export const useSessions = (params: { from?: string; to?: string; limit?: number } = {}) =>
  usePQ<T.SessionListItem[]>(['sessions', params], `/sessions${qs(params)}`, { keep: true })
export const useSession = (sid: string | undefined) => usePQ<T.Session>(['session', sid], sid ? `/sessions/${sid}` : null)
export const useCheckins = (from?: string, to?: string) => usePQ<T.CheckIn[]>(['checkins', from, to], `/checkins${qs({ from, to })}`)
export const useHolds = () => usePQ<T.Hold[]>(['holds'], '/holds')
export const useReviews = (status?: string) => usePQ<T.Review[]>(['reviews', status], `/reviews${qs({ status })}`)
export const useSuggestions = () => usePQ<T.Suggestion[]>(['suggestions'], '/suggestions')
export const useClearances = (all = false) => usePQ<T.Clearance[]>(['clearances', all], `/clearances${qs({ include_revoked: all ? 'true' : undefined })}`)
export const useRestrictions = (all = false) => usePQ<T.Restriction[]>(['restrictions', all], `/restrictions${qs({ include_revoked: all ? 'true' : undefined })}`)
export const useActivities = () => usePQ<{ id: string; label: string }[]>(['activities'], '/activities', { staleTime: 300_000 })
export const usePlan = () => usePQ<T.PlanOverview>(['plan'], '/plan')
export const usePlanVersion = (n: number | null) => usePQ<T.PlanVersion>(['plan', 'v', n], n ? `/plan/versions/${n}` : null)
export const useDraftDiff = (enabled: boolean) => usePQ<T.PlanDiff>(['plan', 'diff'], '/plan/draft/diff', { enabled })
export const useGyms = () => usePQ<{ current_gym_id: string | null; gyms: T.Gym[] }>(['gyms'], '/gyms')
export const useGym = (gid: string | undefined) => usePQ<T.GymDetail>(['gym', gid], gid ? `/gyms/${gid}` : null)
export const useVisits = (month: string) => usePQ<T.VisitsMonth>(['visits', month], `/visits${qs({ month })}`, { keep: true })
export const useWellhub = () => usePQ<T.WellhubInfo>(['wellhub'], '/wellhub')
export const useRecentFoods = () => usePQ<T.Food[]>(['foods', 'recent'], '/foods/recent')
export const useNutritionDay = (d: string) => usePQ<T.NutritionDay>(['nutrition', d], d ? `/nutrition/day/${d}` : null, { keep: true })
export const useTargets = () => usePQ<T.NutritionTarget | null>(['targets'], '/nutrition/targets')
export const useMealPlan = () => usePQ<T.MealPlan | null>(['mealplan'], '/meal-plan')
export const useNutritionSummary = (from?: string, to?: string) =>
  usePQ<T.NutritionSummary>(['nsummary', from, to], `/nutrition/summary${qs({ from, to })}`, { keep: true })
export const useBody = () => usePQ<T.BodyData>(['body'], '/body')
export const useFunction = () => usePQ<T.FunctionData>(['function'], '/function')
export const useReport = (from?: string, to?: string) => usePQ<T.Report>(['report', from, to], `/report${qs({ from, to })}`)
export const useSymptoms = (from?: string, to?: string) => usePQ<T.SymptomData>(['symptoms', from, to], `/symptoms${qs({ from, to })}`, { keep: true })
export const useRedFlags = () => usePQ<{ code: string; label: string }[]>(['redflags'], '/red-flags', { staleTime: 3_600_000 })
export const useTeam = () => usePQ<T.Team>(['team'], '/team')
export const useAppointments = (scope?: 'upcoming' | 'past' | 'all') => usePQ<T.Appointment[]>(['appointments', scope], `/appointments${qs({ scope })}`)
export const useQueue = () => usePQ<T.QueueItem[]>(['queue'], '/queue', { refetchInterval: 60_000 })

export function useFoods(q: string) {
  return useQuery({
    queryKey: ['foods', q],
    queryFn: ({ signal }) => get<T.Food[]>(`/foods${qs({ q, limit: 30 })}`, signal),
    enabled: q.trim().length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 300_000,
  })
}

export const useAuthSessions = () => useQuery({ queryKey: ['auth-sessions'], queryFn: () => get<T.AuthSessionRow[]>('/account/sessions') })
export const useAdminUsers = (enabled: boolean) => useQuery({ queryKey: ['admin-users'], queryFn: () => get<T.AdminUser[]>('/admin/users'), enabled })
export const useProPatients = (enabled = true) =>
  useQuery({ queryKey: ['pro-patients'], queryFn: () => get<T.ProPatient[]>('/pro/patients'), enabled, refetchInterval: 60_000 })

/** Mutação do paciente atual: ao concluir, invalida todos os dados dele. */
export function usePatientMutation<V, R>(fn: (base: string, vars: V) => Promise<R>, opts: { onSuccess?: (r: R, v: V) => void; also?: unknown[][] } = {}) {
  const pid = usePid()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: V) => fn(P(pid), vars),
    onSuccess: async (r, v) => {
      opts.onSuccess?.(r, v)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['p', pid] }),
        ...(opts.also ?? []).map((k) => qc.invalidateQueries({ queryKey: k })),
      ])
    },
  })
}

export { del, get, patch, post, put }

export function qs(params: Record<string, string | number | undefined | null>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  if (!entries.length) return ''
  return '?' + entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')
}
