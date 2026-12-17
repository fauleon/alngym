// Cliente HTTP único. Toda chamada leva o cabeçalho anti-CSRF e nunca usa cache.

export class ApiError extends Error {
  status: number
  code: string
  data: Record<string, unknown>

  constructor(status: number, code: string, message: string, data: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.data = data
  }

  get offline() {
    return this.status === 0
  }
}

type Listener = () => void
const unauthorized = new Set<Listener>()

/** Avisado quando a sessão expira (401) para o app voltar ao login. */
export function onUnauthorized(fn: Listener) {
  unauthorized.add(fn)
  return () => {
    unauthorized.delete(fn)
  }
}

const FIELD_LABELS: Record<string, string> = {
  new_password: 'Nova senha',
  current_password: 'Senha atual',
  password: 'Senha',
  username: 'Usuário',
  conditions: 'Condições',
  reason: 'Motivo',
  name: 'Nome',
  display_name: 'Nome',
  message: 'Mensagem',
  decision_note: 'Decisão',
  evaluator_name: 'Quem avaliou',
  url: 'Link',
  grams: 'Quantidade',
  value: 'Valor',
  starts_at: 'Data e hora',
}

function validationMessage(detail: unknown): string {
  if (!Array.isArray(detail) || !detail.length) return 'Confira os campos.'
  const first = detail[0] as { loc?: (string | number)[]; msg?: string; type?: string; ctx?: Record<string, unknown> }
  const field = String(first.loc?.[first.loc.length - 1] ?? '')
  const label = FIELD_LABELS[field] ?? 'Um campo'
  if (first.type === 'string_too_short') return `${label}: texto curto demais.`
  if (first.type === 'string_too_long') return `${label}: texto longo demais.`
  if (first.type === 'missing') return `${label} é obrigatório.`
  if (first.type?.startsWith('greater_than') || first.type?.startsWith('less_than')) return `${label}: valor fora do intervalo.`
  return `${label}: valor inválido.`
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  form?: FormData
  headers?: Record<string, string>
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined || opts.form ? 'POST' : 'GET')
  const headers: Record<string, string> = { Accept: 'application/json', 'X-ALN-CSRF': '1', ...opts.headers }
  let body: BodyInit | undefined
  if (opts.form) {
    body = opts.form
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: opts.signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'NETWORK', 'Sem conexão. Tente de novo quando a internet voltar.')
  }
  if (res.status === 204) return undefined as T
  const type = res.headers.get('content-type') ?? ''
  const data: unknown = type.includes('application/json') ? await res.json().catch(() => null) : await res.text()
  if (!res.ok) {
    const detail = (data as { detail?: unknown } | null)?.detail
    let code = `HTTP_${res.status}`
    let message = 'Algo deu errado. Tente de novo.'
    let extra: Record<string, unknown> = {}
    if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
      const d = detail as Record<string, unknown>
      code = String(d.code ?? code)
      message = String(d.message ?? message)
      extra = d
    } else if (Array.isArray(detail)) {
      code = 'VALIDATION'
      message = validationMessage(detail)
    } else if (res.status === 429) {
      message = 'Muitas tentativas. Aguarde um pouco.'
    } else if (res.status >= 500) {
      message = 'O servidor não respondeu como esperado. Tente de novo.'
    }
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/recover')) {
      unauthorized.forEach((fn) => fn())
    }
    throw new ApiError(res.status, code, message, extra)
  }
  return data as T
}

export const get = <T>(path: string, signal?: AbortSignal) => api<T>(path, { signal })
export const post = <T>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body })
export const put = <T>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body })
export const patch = <T>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body })
export const del = <T>(path: string) => api<T>(path, { method: 'DELETE' })

/** Baixa um arquivo (ex.: .ics) mantendo a sessão e sem cache. */
export async function download(path: string, filename: string) {
  const res = await fetch(`/api${path}`, { credentials: 'same-origin', cache: 'no-store', headers: { 'X-ALN-CSRF': '1' } })
  if (!res.ok) throw new ApiError(res.status, 'DOWNLOAD', 'Não foi possível baixar o arquivo.')
  const blob = await res.blob()
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] }) && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title: filename })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Algo deu errado.'
}
