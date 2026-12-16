import { useSyncExternalStore } from 'react'

// Tela de urgência global: aberta quando um sinal de alerta é marcado (check-in ou durante o treino).

interface UrgentState {
  open: boolean
  reasons: string[]
}

let state: UrgentState = { open: false, reasons: [] }
const listeners = new Set<() => void>()

function set(next: UrgentState) {
  state = next
  listeners.forEach((fn) => fn())
}

export const openUrgent = (reasons: string[]) => set({ open: true, reasons })
export const closeUrgent = () => set({ ...state, open: false })

export function useUrgent() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => state,
  )
}
