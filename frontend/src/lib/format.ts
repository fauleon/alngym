// Formatação em pt-BR. Datas "AAAA-MM-DD" são tratadas como datas locais (sem fuso).

export const WEEKDAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
export const WEEKDAYS_SHORT = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM']
export const WEEKDAYS_TITLE = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function parseDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isoDay(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(iso: string, n: number): string {
  const d = parseDay(iso)
  d.setDate(d.getDate() + n)
  return isoDay(d)
}

export function mondayOf(iso: string): string {
  const d = parseDay(iso)
  const wd = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - wd)
  return isoDay(d)
}

export function weekdayIndex(iso: string): number {
  return (parseDay(iso).getDay() + 6) % 7
}

/** Data de hoje no fuso informado (padrão: fuso do aparelho). */
export function todayIn(timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  } catch {
    return isoDay(new Date())
  }
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7)
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function fmtMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} de ${y}`
}

/** "terça, 15 de dezembro" */
export function fmtDayLong(iso: string): string {
  const d = parseDay(iso)
  return `${WEEKDAYS[(d.getDay() + 6) % 7]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`
}

/** "15 dez" */
export function fmtDayShort(iso: string): string {
  const d = parseDay(iso)
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`
}

/** "15/12/2026" */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = parseDay(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export function fmtRelativeDay(iso: string, today: string): string {
  if (iso === today) return 'hoje'
  if (iso === addDays(today, -1)) return 'ontem'
  if (iso === addDays(today, 1)) return 'amanhã'
  const diff = Math.round((parseDay(today).getTime() - parseDay(iso).getTime()) / 86_400_000)
  if (diff > 0 && diff < 7) return `há ${diff} dias`
  if (diff < 0 && diff > -7) return `em ${-diff} dias`
  return fmtDayShort(iso)
}

export function fmtTime(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function fmtDateTime(isoDateTime: string): string {
  const d = new Date(isoDateTime)
  return `${fmtDayLong(isoDay(d))} · ${fmtTime(isoDateTime)}`
}

/** 75 -> "1:15"; 3725 -> "1:02:05" */
export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${m}:${String(sec).padStart(2, '0')}`
}

/** 3725 -> "1 h 02 min"; 300 -> "5 min" */
export function fmtDuration(totalSeconds: number): string {
  const min = Math.round(totalSeconds / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return `${h} h ${String(min % 60).padStart(2, '0')} min`
}

const nf = (digits: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })

export function fmtNum(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  return nf(digits).format(n)
}

export function fmtKg(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—'
  return `${fmtNum(n, 2)} kg`
}

export function fmtMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)
}

export function parseDecimal(text: string): number | null {
  const t = text.replace(/\s/g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function plural(n: number, one: string, many: string): string {
  return `${fmtNum(n, 1)} ${n === 1 ? one : many}`
}

/** Só a palavra no singular ou no plural (o número fica de fora). */
export function pluralWord(n: number, one: string, many: string): string {
  return n === 1 ? one : many
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function greeting(date = new Date()): string {
  const h = date.getHours()
  if (h < 5) return 'Boa noite'
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

export const REGION_LABELS: Record<string, string> = {
  lombar: 'Lombar',
  cervical: 'Cervical',
  toracica: 'Torácica',
  ombro: 'Ombro',
  joelho: 'Joelho',
  quadril: 'Quadril',
  tornozelo: 'Tornozelo',
}

export const MUSCLE_LABELS: Record<string, string> = {
  peito: 'Peito',
  triceps: 'Tríceps',
  biceps: 'Bíceps',
  ombro: 'Ombros',
  dorsal: 'Costas',
  lombar: 'Lombar',
  abdomen: 'Abdômen',
  gluteo: 'Glúteos',
  quadriceps: 'Quadríceps',
  posterior: 'Posterior de coxa',
  panturrilha: 'Panturrilha',
  adutores: 'Adutores',
  antebraco: 'Antebraço',
}

export const SPECIALTY_LABELS: Record<string, string> = {
  medico_esporte: 'Médico do esporte',
  fisioterapeuta: 'Fisioterapeuta',
  ortopedista: 'Ortopedista',
  nutricionista: 'Nutricionista',
  educador_fisico: 'Educador físico',
  outro: 'Outro profissional',
}

export const VIA_LABELS: Record<string, string> = {
  app: 'Registro no app',
  wellhub: 'Wellhub',
  mensalidade: 'Mensalidade',
  avulso: 'Diária avulsa',
}

export const SCOPE_LABELS: Record<string, string> = {
  training_read: 'Ver treinos e histórico',
  training_write: 'Editar a ficha de treino',
  clinical_write: 'Registrar liberações e restrições',
  nutrition_read: 'Ver alimentação',
  nutrition_write: 'Definir metas e plano alimentar',
  health_read: 'Ver sintomas, medidas e relatório',
}

// Fusos: nome da cidade em português. O Brasil não tem horário de verão desde 2019,
// então a diferença para UTC é fixa; fora do Brasil ela muda no ano e fica de fora.
const TZ_NAMES: Record<string, string> = {
  'America/Sao_Paulo': 'São Paulo · Brasília (UTC−3)',
  'America/Bahia': 'Salvador (UTC−3)',
  'America/Fortaleza': 'Fortaleza (UTC−3)',
  'America/Recife': 'Recife (UTC−3)',
  'America/Belem': 'Belém (UTC−3)',
  'America/Manaus': 'Manaus (UTC−4)',
  'America/Cuiaba': 'Cuiabá (UTC−4)',
  'America/Campo_Grande': 'Campo Grande (UTC−4)',
  'America/Porto_Velho': 'Porto Velho (UTC−4)',
  'America/Boa_Vista': 'Boa Vista (UTC−4)',
  'America/Rio_Branco': 'Rio Branco (UTC−5)',
  'America/Noronha': 'Fernando de Noronha (UTC−2)',
  'Europe/Lisbon': 'Lisboa',
  'America/New_York': 'Nova York',
  UTC: 'UTC',
}

export function tzLabel(zone: string): string {
  return TZ_NAMES[zone] ?? (zone.split('/').pop() ?? zone).replace(/_/g, ' ')
}
