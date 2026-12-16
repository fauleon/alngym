import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { onUnauthorized, post } from '../api/client'
import { useMe } from '../api/hooks'
import type { Me, User } from '../api/types'
import { setLocalPrefs } from '../lib/device'
import { clearPrivateData } from '../lib/privateData'

interface AuthValue {
  user: User | null
  loading: boolean
  error: unknown
  setUser: (u: User) => void
  logout: () => Promise<void>
  refresh: () => Promise<unknown>
}

const AuthContext = createContext<AuthValue | null>(null)

// Senha digitada no login, mantida só em memória para não pedir de novo na troca obrigatória.
let pendingPassword: string | null = null
export const rememberLoginPassword = (p: string | null) => {
  pendingPassword = p
}
export const takeLoginPassword = () => pendingPassword

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const me = useMe()
  const user = me.data?.user ?? null

  const reset = useCallback(() => {
    rememberLoginPassword(null)
    clearPrivateData()
    qc.setQueryData(['me'], null)
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
  }, [qc])

  useEffect(() => onUnauthorized(reset), [reset])

  useEffect(() => {
    if (!user) return
    const p = user.prefs ?? {}
    setLocalPrefs({ haptics: p.haptics ?? true, sound: p.rest_sound ?? true, theme: p.theme ?? 'auto' })
  }, [user])

  const setUser = useCallback(
    (u: User) => {
      qc.setQueryData<Me | null>(['me'], (old) => ({ session_id: old?.session_id ?? '', user: u }))
    },
    [qc],
  )

  const logout = useCallback(async () => {
    try {
      await post('/auth/logout')
    } catch {
      /* sessão já encerrada */
    }
    rememberLoginPassword(null)
    clearPrivateData()
    qc.clear()
    qc.setQueryData(['me'], null)
  }, [qc])

  const value = useMemo<AuthValue>(
    () => ({ user, loading: me.isPending, error: me.error, setUser, logout, refresh: () => me.refetch() }),
    [user, me.isPending, me.error, setUser, logout, me],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const v = useContext(AuthContext)
  if (!v) throw new Error('AuthProvider ausente')
  return v
}

export function useUser(): User {
  const { user } = useAuth()
  if (!user) throw new Error('Usuário não autenticado')
  return user
}
