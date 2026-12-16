import { useSyncExternalStore } from 'react'
import { ApiError, post } from '../api/client'
import type { SetResult } from '../api/types'

// Séries registradas sem conexão ficam numa fila curta (sessionStorage, some ao fechar o app)
// e são reenviadas com o mesmo event_uuid: o servidor ignora repetições.

export interface QueuedSet {
  pid: string
  sid: string
  body: Record<string, unknown> & { event_uuid: string; item_id: string; set_index: number }
  at: number
}

const KEY = 'alngym.queue'
const listeners = new Set<() => void>()
let snapshot: QueuedSet[] = read()

function read(): QueuedSet[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || '[]') as QueuedSet[]
  } catch {
    return []
  }
}

function write(list: QueuedSet[]) {
  snapshot = list
  try {
    if (list.length) sessionStorage.setItem(KEY, JSON.stringify(list))
    else sessionStorage.removeItem(KEY)
  } catch {
    /* sem armazenamento */
  }
  listeners.forEach((fn) => fn())
}

export function enqueue(item: QueuedSet) {
  write([...snapshot.filter((q) => q.body.event_uuid !== item.body.event_uuid), item])
}

function remove(uuid: string) {
  write(snapshot.filter((q) => q.body.event_uuid !== uuid))
}

export function useQueued(sid?: string) {
  const list = useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => snapshot,
  )
  return sid ? list.filter((q) => q.sid === sid) : list
}

let flushing = false
let generation = 0

export function clearQueue() {
  generation += 1
  write([])
}

/** Reenvia a fila. Para no primeiro erro de rede; descarta o que o servidor recusar. */
export async function flushQueue(onResult: (r: SetResult | null, q: QueuedSet, err?: ApiError) => void) {
  if (flushing || !snapshot.length) return
  flushing = true
  const startedGeneration = generation
  try {
    for (const q of [...snapshot]) {
      if (startedGeneration !== generation) break
      try {
        const r = await post<SetResult>(`/p/${q.pid}/sessions/${q.sid}/sets`, q.body)
        if (startedGeneration !== generation) break
        remove(q.body.event_uuid)
        onResult(r, q)
      } catch (e) {
        if (startedGeneration !== generation) break
        if (e instanceof ApiError && e.offline) break
        remove(q.body.event_uuid)
        onResult(null, q, e instanceof ApiError ? e : undefined)
      }
    }
  } finally {
    flushing = false
  }
}
