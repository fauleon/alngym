// Tipos espelhando as respostas da API (backend/app). Datas chegam como string ISO.

export type State = 'green' | 'yellow' | 'red' | 'hold'
export type Category = 'cardio' | 'strength' | 'isometric' | 'control'
export type DoseKind = 'reps' | 'duration' | 'hold'

export interface User {
  id: string
  username: string
  display_name: string
  email: string | null
  role: 'athlete' | 'professional'
  is_admin: boolean
  specialty: string | null
  registry: string | null
  must_change_password: boolean
  onboarded: boolean
  timezone: string
  regions: string[]
  goals: string | null
  prefs: Prefs
  current_gym_id: string | null
  has_recovery_codes: boolean
  password_changed_at: string | null
  created_at: string
}

export interface Prefs {
  rest_sound?: boolean
  haptics?: boolean
  load_step?: number
  theme?: 'auto' | 'light' | 'dark'
  default_rest_s?: number
}

export interface Me {
  user: User
  session_id: string
}

export interface Can {
  log_training: boolean
  edit_plan: boolean
  record_clearance: boolean
  request_review: boolean
  publish_clearance: boolean
  record_restriction: boolean
  release_hold: boolean
  resolve_review: boolean
  edit_nutrition: boolean
  log_nutrition: boolean
  manage_team: boolean
  manage_gyms: boolean
  view_training: boolean
  view_nutrition: boolean
  view_health: boolean
}

export interface Access {
  patient: { id: string; display_name: string; username: string; regions: string[]; timezone: string }
  actor: { id: string; display_name: string; specialty: string | null; role: string }
  is_self: boolean
  scopes: string[]
  accompanied: boolean
  can: Can
}

export interface Decision {
  state: State
  reason_code: string
  label: string
  detail: string
  can_start: boolean
  source: string | null
  source_label: string | null
  conditions: string | null
  valid_until: string | null
  restriction_id: string | null
  clearance_id: string | null
  review_id: string | null
  color_source?: string | null
  limit?: string | null
  sources?: string[] | null
  swaps?: string[] | null
  requires_ack?: boolean
  day_mode?: string | null
}

export interface VariantBrief {
  id: string
  name: string
  alias: string | null
  group: string
  equipment: string
  category: Category
  dose_kind: DoseKind
  figure: string
  muscles: string[]
  side_label: string | null
  custom: boolean
  base_color?: 'verde' | 'amarelo' | 'vermelho' | null
  group_key?: string | null
  location?: string | null
  phase?: string | null
  limit?: string | null
  sources?: string[]
  swaps?: string[]
  active?: boolean
}

export interface Cue {
  q: string
  a: string
}

export interface Marker {
  n: number
  label: string
}

export interface VariantFull extends VariantBrief {
  regions: string[]
  activities: string[]
  activity_labels: string[]
  setup: string[]
  execution: string[]
  breathing: string | null
  cues: Cue[]
  markers: Marker[]
  safety: string | null
  alternatives: string[]
  content_version: number
}

export interface Dose {
  kind: DoseKind
  sets_min: number | null
  sets_max: number | null
  reps_min: number | null
  reps_max: number | null
  per_side: boolean
  side_label: string
  hold_s: number | null
  duration_min_s: number | null
  duration_max_s: number | null
  rest_s_min: number | null
  rest_s_max: number | null
  load_kg: number | null
  load_note: string | null
  warmup_s: number | null
  text: string
  rest_text: string | null
  optional?: boolean
  hold_s_max?: number | null
  block?: 'forca' | 'coluna' | 'mobilidade' | 'cardio' | null
  essential?: boolean
  effort_max?: number | null
  limit_ack?: boolean
  capped?: boolean
}

export interface WeekItem {
  id: string
  key: string
  weekday: number
  position: number
  optional: boolean
  notes: string | null
  variant: VariantBrief
  dose: Dose
  decision: Decision
  progress: { sets_done: number; minutes_done: number }
}

export type DayStatus = 'rest' | 'in_progress' | 'done' | 'done_home' | 'partial' | 'missed' | 'today' | 'planned' | 'moved' | 'skipped'

export interface DayOverride {
  kind: 'home' | 'skipped' | 'moved' | 'swap_in'
  moved_to: string | null
  source_weekday: number | null
  note: string | null
}

export type DayMode = 'normal' | 'leve_pernas' | 'leve' | 'parar' | 'emergencia' | 'nao_avaliado'

export interface ProgramWeek {
  week: number
  of: number
  start: string
  sets_max: number | null
  effort_max: number | null
  bike_min: number | null
}
export type SessionStatus = 'open' | 'finished' | 'interrupted'

export interface SessionBrief {
  id: string
  local_date: string
  status: SessionStatus
  started_at: string
  finished_at: string | null
}

export interface Cardio {
  variant_id: string
  name: string
  done_min: number
  target_min: number | null
  target_max: number | null
  warmup_min: number | null
}

export interface WeekDay {
  date: string
  weekday: number
  is_today: boolean
  is_past: boolean
  focus: string
  note: string | null
  plan_version: number | null
  items: WeekItem[]
  counts: Record<State, number>
  status: DayStatus
  sessions: SessionBrief[]
  cardio: Cardio | null
  override?: DayOverride | null
  has_essential?: boolean
}

export interface Hold {
  id: string
  status: 'active' | 'released'
  reason_codes: string[]
  instruction: string
  created_at: string
  released_at: string | null
  released_by_name: string | null
  evaluator_name: string | null
  evaluated_on: string | null
  release_note: string | null
  reasons?: string[]
}

export interface Suspended {
  id: string
  label: string
  reason: string
  target_type: 'variant' | 'activity'
  target: string
  source_label: string
  valid_until: string | null
  variants: VariantBrief[]
}

export interface FeedbackPending {
  session_id: string
  date: string
  label: string
}

export interface Week {
  today: string
  timezone: string
  start: string
  end: string
  draft_preview: boolean
  hold: Hold | null
  suspended: Suspended[]
  feedback_pending: FeedbackPending[]
  checked_in_today: boolean
  region_status: Record<string, string>
  open_session: SessionBrief | null
  days: WeekDay[]
  day_mode?: DayMode
  day_mode_text?: string | null
  program?: ProgramWeek | null
  notice?: { code: string; text: string; alternatives: VariantBrief[] } | null
  missed_text?: string | null
}

export interface RuleIssue {
  codigo: string
  dia?: number | null
  exercicio_id?: string
  item_id?: string
  mensagem: string
  motivo?: string
  limite?: unknown
  substitutos?: string[]
}

export interface PlanCheck {
  pode_publicar: boolean
  erros: RuleIssue[]
  avisos: RuleIssue[]
  precisa_confirmar: boolean
  regras_novas: boolean
}

export interface TemplateBrief {
  slug: string
  version: string
  name: string
  status: string
  location: string
  days: number
  fits_profile: boolean
  can_apply: boolean
  fit_text: string | null
  colors: Record<'green' | 'yellow' | 'red', number>
}

export interface ClinicalProfile {
  conditions: string[]
  knee_ligament: 'tendao' | 'lcp' | 'nao_sei' | null
  kneeling_pain: boolean | null
  phase: number
  features: Record<string, boolean>
  condition_options: { id: string; label: string }[]
  pending_questions: string[]
}

export interface EvidenceRow {
  id: string
  title: string
  ref: string | null
  year: number | null
  kind: string | null
  weight: string | null
  url: string | null
  text: string
  status: string
}

export interface LibraryItem extends VariantBrief {
  in_plan: boolean
  decision: Pick<Decision, 'state' | 'label' | 'reason_code'>
}

export interface ClearanceBrief {
  id: string
  status: 'active' | 'pending' | 'revoked'
  conditions: string
  max_sets: number | null
  max_reps: number | null
  max_load_kg: number | null
  max_duration_min: number | null
  load_note: string | null
  range_note: string | null
  valid_from: string | null
  valid_until: string | null
  source: string
  source_label: string
  author_name: string | null
  created_at: string
}

export interface Clearance extends ClearanceBrief {
  variant: VariantBrief
  expired: boolean
  author_specialty: string | null
  appointment_id: string | null
  revoked_at: string | null
  revoked_reason: string | null
}

export interface Restriction {
  id: string
  target_type: 'variant' | 'activity'
  target: string
  target_label: string
  label: string
  reason: string
  region: string | null
  status: 'active' | 'revoked'
  source: string
  source_label: string
  valid_from: string | null
  valid_until: string | null
  created_at: string
  revoked_at: string | null
  revoked_reason: string | null
  variants: VariantBrief[]
}

export interface EquipmentInfo {
  id: string
  gym_id: string | null
  gym_name: string
  availability: 'available' | 'unavailable' | 'different' | null
  model: string | null
  settings: { label: string; value: string }[]
  notes: string | null
  updated_at: string
}

export interface SetLog {
  id: string
  event_uuid: string
  item_id: string
  variant_id: string
  set_index: number
  side: 'both' | 'left' | 'right' | null
  reps: number | null
  load_kg: number | null
  duration_s: number | null
  hold_s: number | null
  effort: number | null
  note: string | null
  exceeded_limit: boolean
  after_block: boolean
  created_at: string
}

export interface Suggestion {
  key: string
  variant_id: string
  variant_name: string
  item_key: string
  from_text: string
  to_text: string
  to: { sets: number; reps: number }
  load_kg: number | null
  basis_dates: string[]
  message: string
}

export interface VariantDetail {
  variant: VariantFull
  decision: Decision
  item: { id: string; dose: Dose; weekday: number; notes: string | null } | null
  plan_days: { weekday: number; dose: Dose; item_id: string; optional: boolean }[]
  clearance: ClearanceBrief | null
  restrictions: { id: string; label: string; reason: string; source_label: string }[]
  equipment: EquipmentInfo[]
  current_gym_id: string | null
  photos: { id: string; gym_id: string | null; created_at: string }[]
  links: { id: string; url: string; title: string }[]
  history: { session_id: string; date: string; status: string; gym_id: string | null; gym_name: string | null; sets: SetLog[] }[]
  alternatives: (VariantBrief & { decision: Decision })[]
  evidence?: EvidenceRow[]
  suggestions: Suggestion[]
  hold: Hold | null
}

export type ItemStatus = 'pending' | 'active' | 'done' | 'partial' | 'skipped' | 'blocked'

export interface SessionItem {
  id: string
  plan_item_id: string | null
  position: number
  variant: VariantBrief
  target: Partial<Dose>
  status: ItemStatus
  decision_at_start: Partial<Decision>
  decision: Decision
  started_at: string | null
  finished_at: string | null
  stop_reason: string | null
  stop_note: string | null
  added: boolean
  sets: SetLog[]
  /** Minutos deste exercício (cardio) feitos em outra sessão do mesmo dia. */
  day_other_min?: number
}

export interface CheckIn {
  id: string
  local_date: string
  moment: 'pre_session' | 'next_day' | 'anytime' | 'during_session'
  session_id: string | null
  regions: Record<string, { status: string | null; pain: number | null }>
  red_flags: string[]
  red_flags_none: boolean
  note: string | null
  created_at: string
}

export interface Session {
  id: string
  local_date: string
  timezone: string
  status: SessionStatus
  started_at: string
  finished_at: string | null
  interrupt_reason: string | null
  note: string | null
  gym: { id: string; name: string } | null
  plan_version_id: string | null
  items: SessionItem[]
  hold: Hold | null
  feedback: CheckIn | null
  totals: {
    sets: number
    reps: number
    volume_kg: number
    cardio_min: number
    duration_s: number
    items_done: number
    items_partial: number
  }
}

export interface SessionListItem {
  id: string
  local_date: string
  status: SessionStatus
  started_at: string
  finished_at: string | null
  duration_s: number
  interrupt_reason: string | null
  note: string | null
  gym_name: string | null
  items: { name: string; variant_id: string; status: ItemStatus; sets: number }[]
  totals: { sets: number; volume_kg: number; cardio_min: number }
  feedback: { state: 'answered' | 'missing' | 'not_yet' | 'not_needed'; worse: boolean }
}

export interface SetResult {
  set: SetLog
  replayed: boolean
  continuation_blocked: boolean
  decision: Decision
  session: Session
}

export interface CheckInResult {
  checkin: CheckIn
  hold: Hold | null
  effects: string[]
  message: string | null
  day_mode?: DayMode
  day_mode_text?: string | null
}

export interface Review {
  id: string
  kind: string
  variant: VariantBrief | null
  session_id: string | null
  message: string
  payload: Record<string, unknown>
  status: 'open' | 'resolved' | 'declined'
  created_at: string
  resolved_at: string | null
  resolved_by_name: string | null
  resolution: string | null
}

export interface PlanItem {
  id: string
  key: string
  position: number
  optional: boolean
  notes: string | null
  variant: VariantBrief
  dose: Dose
}

export interface PlanDay {
  weekday: number
  focus: string
  note: string | null
  items: PlanItem[]
}

export interface PlanVersion {
  id: string
  number: number
  status: 'draft' | 'published'
  base_number: number | null
  effective_from: string | null
  author_name: string
  source: string
  note: string | null
  created_at: string
  published_at: string | null
  program?: { start: string; semanas: unknown[]; template?: string } | null
  origin_template?: string | null
  needs_review?: boolean
  days: PlanDay[]
}

export interface PlanOverview {
  plan: { id: string; name: string } | null
  current: PlanVersion | null
  latest_number: number | null
  upcoming: { number: number; effective_from: string; author_name: string; note: string | null }[]
  versions: {
    number: number
    effective_from: string
    author_name: string
    source: string
    note: string | null
    published_at: string
    is_current: boolean
  }[]
  draft: PlanVersion | null
  can_edit: boolean
}

export interface PlanDiff {
  base_number: number | null
  latest_number: number | null
  conflict: boolean
  changes: { type: string; weekday?: number; text: string }[]
}

export interface Gym {
  id: string
  name: string
  address: string | null
  city: string | null
  lat: number | null
  lng: number | null
  phone: string | null
  website: string | null
  hours: string | null
  source: 'manual' | 'osm'
  osm_ref: string | null
  wellhub: boolean
  wellhub_tier: string | null
  notes: string | null
  favorite: boolean
  archived: boolean
  created_at: string
  stats: { month?: number; total?: number; last_visit?: string | null }
}

export interface GymDetail extends Gym {
  is_current: boolean
  equipment: {
    variant_id: string
    variant_name: string
    figure: string | null
    availability: 'available' | 'unavailable' | 'different' | null
    model: string | null
    settings: { label: string; value: string }[]
    notes: string | null
  }[]
  visits: Visit[]
}

export interface Visit {
  id: string
  local_date: string
  via: 'app' | 'wellhub' | 'mensalidade' | 'avulso'
  gym_id: string
  gym_name?: string
  session_id?: string | null
  note?: string | null
}

export interface VisitsMonth {
  month: string
  start: string
  end: string
  visits: Visit[]
  days: Record<string, string[]>
  per_gym: { gym_id: string; name: string; count: number }[]
  total: number
  active_days: number
}

export interface WellhubSettings {
  enabled: boolean
  plan: string | null
  monthly_price: number | null
  billing_day: number | null
  company_paid: boolean | null
  member_since: string | null
  notes: string | null
}

export interface WellhubMonth {
  month: string
  visits: number
  all_visits: number
  gyms: number
  cost_per_visit: number | null
}

export interface WellhubInfo {
  settings: WellhubSettings
  plans: string[]
  stats: { months: WellhubMonth[]; current: WellhubMonth } | null
  integration: { mode: string; note: string; app_store_url: string; website_url: string }
}

export interface Food {
  id: string
  name: string
  group: string
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber: number | null
  portion_name: string | null
  portion_g: number | null
  source: string
  custom: boolean
}

export interface MealEntry {
  id: string
  meal: string
  food_id: string | null
  name: string
  grams: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  created_at: string
}

export interface NutritionTarget {
  id: string
  kcal: number | null
  protein_g: number | null
  carbs_g: number | null
  fat_g: number | null
  water_ml: number | null
  source: string
  source_label: string
  author_name: string | null
  note: string | null
  created_at: string
}

export interface MealPlan {
  id: string
  title: string
  meals: { key: string; label: string; time: string | null; items: string[]; notes: string | null }[]
  supplements: { name: string; dose: string | null; time: string | null }[]
  notes: string | null
  source: string
  source_label: string
  valid_from: string
  created_at: string
}

export interface NutritionDay {
  date: string
  today: string
  meals: { key: string; label: string; entries: MealEntry[] }[]
  totals: { kcal: number; protein: number; carbs: number; fat: number }
  water_ml: number
  water_logs: { id: string; ml: number; created_at: string }[]
  target: NutritionTarget | null
  meal_plan: MealPlan | null
  checks: Record<string, string>
}

export interface NutritionSummary {
  from: string
  to: string
  days: {
    date: string
    kcal: number | null
    protein: number | null
    carbs: number | null
    fat: number | null
    water_ml: number | null
    plan_followed: number
    plan_checked: number
  }[]
  averages: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; water_ml: number | null; days_logged: number }
  target: NutritionTarget | null
}

export interface BodyData {
  kinds: { id: string; label: string; unit: string }[]
  items: { id: string; local_date: string; kind: string; value: number; note: string | null }[]
}

export interface FunctionData {
  week_start: string
  weeks: string[]
  activities: { id: string; name: string; ratings: { week_start: string; score: number | null }[] }[]
}

export interface SymptomData {
  from: string
  to: string
  regions: { id: string; label: string }[]
  days: ({ date: string } & Record<string, { pain: number | null; status: string | null } | string>)[]
  checkins: CheckIn[]
}

export interface Professional {
  id: string
  name: string
  specialty: string
  specialty_label: string
  registry: string | null
  phone: string | null
  whatsapp: boolean
  email: string | null
  clinic: string | null
  address: string | null
  tele_url: string | null
  notes: string | null
  linked: boolean
  link_id: string | null
  link_scopes: string[]
  created_at: string
}

export interface Appointment {
  id: string
  professional: { id: string; name: string; specialty: string; specialty_label: string } | null
  starts_at: string
  duration_min: number
  mode: 'presencial' | 'online'
  location: string | null
  url: string | null
  reason: string | null
  prep: string[]
  questions: string | null
  status: 'agendada' | 'realizada' | 'cancelada'
  outcome: string | null
  created_at: string
}

export interface Team {
  professionals: Professional[]
  access: { link_id: string; name: string; username: string; specialty_label: string; scopes: string[]; since: string }[]
  invites: { id: string; recipient_name: string; specialty: string; expires_at: string; scopes: string[] }[]
  accompanied: boolean
  specialties: { id: string; label: string }[]
  default_scopes: Record<string, string[]>
}

export interface Invite {
  id: string
  link: string
  expires_at: string
  scopes: string[]
}

export interface InvitePreview {
  patient_name: string
  recipient_name: string
  specialty: string
  specialty_label: string
  scopes: string[]
  expires_at: string
}

export interface ProPatient {
  patient_id: string
  name: string
  since: string
  scopes: string[]
  pending: number
  hold: boolean
}

export interface QueueItem {
  type: 'hold' | 'review' | 'interrupted' | 'missing_feedback' | string
  kind?: string
  variant_id?: string | null
  priority: number
  date: string
  title: string
  detail: string
  ref_id: string
}

export interface ReportBest {
  date: string
  sets: number
  max_load_kg: number | null
  max_reps: number | null
}

export interface Report {
  patient: { name: string; regions: string[] }
  from: string
  to: string
  generated_at: string
  generated_by: string
  training: {
    sessions: number
    finished: number
    interrupted: number
    planned_days: number
    trained_days: number
    cardio_min: number
    total_sets: number
    exercises: { variant_id: string; name: string; sessions: number; first: ReportBest; last: ReportBest }[]
    pain_stops: { date: string; name: string; note: string | null }[]
  }
  clinical: {
    restrictions: { label: string; reason: string; source: string }[]
    clearances: { name: string; status: string; conditions: string; source: string; valid_until: string | null }[]
    holds: { created_at: string; status: string; reasons: string[]; released_at: string | null; evaluator_name: string | null; note: string | null }[]
    reviews: { kind: string; message: string; status: string; created_at: string; resolution: string | null }[]
  }
  symptoms: { checkins: number; worse_reports: number; pain_series: Record<string, { date: string; pain: number | null }[]> }
  body: Record<string, { label: string; unit: string; first: { date: string; value: number }; last: { date: string; value: number } }>
  function: { name: string; scores: { week_start: string; score: number | null }[] }[]
  nutrition: NutritionSummary
  upcoming: Appointment[]
}

export interface AuthSessionRow {
  id: string
  device_label: string
  created_at: string
  last_seen_at: string
  current: boolean
}

export interface AdminUser {
  id: string
  username: string
  display_name: string
  role: string
  specialty: string | null
  active: boolean
  is_admin: boolean
  must_change_password: boolean
  created_at: string
}
