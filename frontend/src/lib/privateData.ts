import { clearQueue } from './queue'

export const PRIVATE_DATA_CLEARED = 'alngym:private-data-cleared'

/** Remove registros temporários ao sair ou perder a sessão. Mantém preferências visuais. */
export function clearPrivateData() {
  clearQueue()
  try {
    for (const key of Object.keys(localStorage)) {
      if (key === 'alngym.rest' || key.startsWith('alngym.sw.')) localStorage.removeItem(key)
    }
    sessionStorage.removeItem('alngym.rest.min')
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('alngym.draft.')) sessionStorage.removeItem(key)
    }
  } catch {
    // Navegador pode bloquear armazenamento.
  }
  window.dispatchEvent(new Event(PRIVATE_DATA_CLEARED))
}
