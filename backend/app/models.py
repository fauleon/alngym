"""Modelo de dados. IDs UUID em texto (portável entre SQLite e PostgreSQL),
horários em UTC, data clínica local separada, kg em decimal com escala declarada."""
from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from .clock import utcnow
from .db import Base, UTCDateTime


def new_id() -> str:
    return str(uuid.uuid4())


def pk():
    return mapped_column(String(36), primary_key=True, default=new_id)


def fk(target: str, nullable: bool = False, ondelete: str = "CASCADE", index: bool = True):
    return mapped_column(String(36), ForeignKey(target, ondelete=ondelete), nullable=nullable, index=index)


def created():
    return mapped_column(UTCDateTime, default=utcnow)


KG = Numeric(7, 2)

# ---------------------------------------------------------------- identidade


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = pk()
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    display_name: Mapped[str] = mapped_column(String(120))
    role: Mapped[str] = mapped_column(String(20), default="athlete")  # athlete | professional
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    specialty: Mapped[str | None] = mapped_column(String(40), nullable=True)
    council_id: Mapped[str | None] = mapped_column(String(60), nullable=True)  # CRM/CRN/CREFITO/CREF
    password_hash: Mapped[str] = mapped_column(String(255))
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=True)
    password_changed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    timezone: Mapped[str] = mapped_column(String(64), default="America/Sao_Paulo")
    onboarded: Mapped[bool] = mapped_column(Boolean, default=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    regions: Mapped[list] = mapped_column(JSON, default=list)
    goals: Mapped[str | None] = mapped_column(Text, nullable=True)
    prefs: Mapped[dict] = mapped_column(JSON, default=dict)
    current_gym_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    wellhub: Mapped[dict] = mapped_column(JSON, default=dict)
    # Perfil clínico informado (arquivo 02, seção 3): condições, ligamento do joelho, ajoelhar dói.
    clinical_profile: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = created()


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # sha256 do token
    user_id: Mapped[str] = fk("users.id")
    created_at: Mapped[datetime] = created()
    last_seen_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    user_agent: Mapped[str] = mapped_column(String(300), default="")
    device_label: Mapped[str] = mapped_column(String(80), default="")


class RecoveryCode(Base):
    __tablename__ = "recovery_codes"
    id: Mapped[str] = pk()
    user_id: Mapped[str] = fk("users.id")
    code_hash: Mapped[str] = mapped_column(String(64), index=True)
    used_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    created_at: Mapped[datetime] = created()


class AuditEvent(Base):
    __tablename__ = "audit_events"
    id: Mapped[str] = pk()
    actor_id: Mapped[str | None] = fk("users.id", nullable=True, ondelete="SET NULL")
    patient_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(60))
    ref_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    ref_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = created()


# ---------------------------------------------------------------- catálogo


class ExerciseVariant(Base):
    __tablename__ = "exercise_variants"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[str | None] = fk("users.id", nullable=True)
    name: Mapped[str] = mapped_column(String(120))
    alias: Mapped[str | None] = mapped_column(String(120), nullable=True)
    group_label: Mapped[str] = mapped_column(String(160), default="")
    muscles: Mapped[list] = mapped_column(JSON, default=list)
    equipment: Mapped[str] = mapped_column(String(160), default="")
    category: Mapped[str] = mapped_column(String(20), default="strength")  # cardio|strength|isometric|control
    dose_kind: Mapped[str] = mapped_column(String(12), default="reps")  # reps|duration|hold
    side_label: Mapped[str | None] = mapped_column(String(20), nullable=True)
    regions: Mapped[list] = mapped_column(JSON, default=list)
    activities: Mapped[list] = mapped_column(JSON, default=list)
    setup: Mapped[list] = mapped_column(JSON, default=list)
    execution: Mapped[list] = mapped_column(JSON, default=list)
    breathing: Mapped[str | None] = mapped_column(Text, nullable=True)
    cues: Mapped[list] = mapped_column(JSON, default=list)
    markers: Mapped[list] = mapped_column(JSON, default=list)
    safety: Mapped[str | None] = mapped_column(Text, nullable=True)
    alternatives: Mapped[list] = mapped_column(JSON, default=list)
    figure: Mapped[str | None] = mapped_column(String(64), nullable=True)
    content_version: Mapped[int] = mapped_column(Integer, default=1)
    # Catálogo com semáforo (arquivo 02). Variantes antigas ficam com base_color nulo.
    base_color: Mapped[str | None] = mapped_column(String(10), nullable=True)  # verde|amarelo|vermelho
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    limit_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    group_key: Mapped[str | None] = mapped_column(String(30), nullable=True)
    location: Mapped[str | None] = mapped_column(String(12), nullable=True)  # academia|casa|ambos
    phase: Mapped[str | None] = mapped_column(String(10), nullable=True)  # 1|2|3|medico
    knee_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    knee_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sources: Mapped[list] = mapped_column(JSON, default=list)
    swaps: Mapped[list] = mapped_column(JSON, default=list)
    catalog_tag: Mapped[str | None] = mapped_column(String(20), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = created()


# ---------------------------------------------------------------- plano


class Plan(Base):
    __tablename__ = "plans"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    name: Mapped[str] = mapped_column(String(120), default="Plano de treino")
    created_at: Mapped[datetime] = created()


class PlanVersion(Base):
    __tablename__ = "plan_versions"
    # Número único apenas entre versões publicadas (rascunhos podem coexistir).
    __table_args__ = (
        Index(
            "uq_plan_published_number",
            "plan_id",
            "number",
            unique=True,
            sqlite_where=text("status = 'published'"),
            postgresql_where=text("status = 'published'"),
        ),
    )
    id: Mapped[str] = pk()
    plan_id: Mapped[str] = fk("plans.id")
    number: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(12), default="published")  # draft|published
    base_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    effective_from: Mapped[date | None] = mapped_column(Date, nullable=True)
    author_id: Mapped[str | None] = fk("users.id", nullable=True, ondelete="SET NULL")
    author_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source: Mapped[str] = mapped_column(String(30), default="self")
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = created()
    published_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    # Programa do treino pronto: modelo de origem, segunda da semana 1 e tetos por semana.
    program: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    origin_template: Mapped[str | None] = mapped_column(String(60), nullable=True)
    needs_review: Mapped[bool] = mapped_column(Boolean, default=False)
    confirmed_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class PlanDay(Base):
    __tablename__ = "plan_days"
    id: Mapped[str] = pk()
    version_id: Mapped[str] = fk("plan_versions.id")
    weekday: Mapped[int] = mapped_column(Integer)
    focus: Mapped[str] = mapped_column(String(120), default="")
    note: Mapped[str | None] = mapped_column(Text, nullable=True)


class PlanItem(Base):
    __tablename__ = "plan_items"
    id: Mapped[str] = pk()
    version_id: Mapped[str] = fk("plan_versions.id")
    item_key: Mapped[str] = mapped_column(String(36), default=new_id)
    weekday: Mapped[int] = mapped_column(Integer)
    position: Mapped[int] = mapped_column(Integer, default=0)
    variant_id: Mapped[str] = fk("exercise_variants.id", ondelete="RESTRICT")
    sets_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sets_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reps_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reps_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    per_side: Mapped[bool] = mapped_column(Boolean, default=False)
    hold_s: Mapped[int | None] = mapped_column(Integer, nullable=True)
    duration_min_s: Mapped[int | None] = mapped_column(Integer, nullable=True)
    duration_max_s: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rest_s_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rest_s_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    load_kg: Mapped[Decimal | None] = mapped_column(KG, nullable=True)
    load_note: Mapped[str | None] = mapped_column(String(160), nullable=True)
    warmup_s: Mapped[int | None] = mapped_column(Integer, nullable=True)
    optional: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    block: Mapped[str | None] = mapped_column(String(12), nullable=True)  # forca|coluna|mobilidade|cardio
    essential: Mapped[bool] = mapped_column(Boolean, default=False)
    effort_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    hold_s_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    limit_ack: Mapped[bool] = mapped_column(Boolean, default=False)


# ---------------------------------------------------------------- regras clínicas


class Clearance(Base):
    __tablename__ = "clearances"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    variant_id: Mapped[str] = fk("exercise_variants.id", ondelete="RESTRICT")
    status: Mapped[str] = mapped_column(String(12), default="active")  # active|pending|revoked
    conditions: Mapped[str | None] = mapped_column(Text, nullable=True)
    scope: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    precautions: Mapped[bool] = mapped_column(Boolean, default=False)
    frequency_per_week: Mapped[int | None] = mapped_column(Integer, nullable=True)
    daily: Mapped[bool] = mapped_column(Boolean, default=False)
    max_sets: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_reps: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_load_kg: Mapped[Decimal | None] = mapped_column(KG, nullable=True)
    max_duration_s: Mapped[int | None] = mapped_column(Integer, nullable=True)
    load_note: Mapped[str | None] = mapped_column(String(160), nullable=True)
    range_note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    valid_from: Mapped[date] = mapped_column(Date)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    source: Mapped[str] = mapped_column(String(30), default="self_report")
    author_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    author_specialty: Mapped[str | None] = mapped_column(String(40), nullable=True)
    author_id: Mapped[str | None] = fk("users.id", nullable=True, ondelete="SET NULL", index=False)
    recorded_by_id: Mapped[str | None] = fk("users.id", nullable=True, ondelete="SET NULL", index=False)
    appointment_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = created()
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    revoked_reason: Mapped[str | None] = mapped_column(Text, nullable=True)


class ExecutionAdjustment(Base):
    __tablename__ = "execution_adjustments"
    __table_args__ = (UniqueConstraint("patient_id", "clearance_id", "local_date", "gym_key"),)
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    clearance_id: Mapped[str] = fk("clearances.id")
    local_date: Mapped[date] = mapped_column(Date)
    gym_key: Mapped[str] = mapped_column(String(36), default="home")
    details: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = created()


class Restriction(Base):
    __tablename__ = "restrictions"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    target_type: Mapped[str] = mapped_column(String(12))  # variant|activity
    target: Mapped[str] = mapped_column(String(64))
    label: Mapped[str] = mapped_column(String(160))
    reason: Mapped[str] = mapped_column(Text)
    region: Mapped[str | None] = mapped_column(String(30), nullable=True)
    source: Mapped[str] = mapped_column(String(30), default="self_report")
    author_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    author_specialty: Mapped[str | None] = mapped_column(String(40), nullable=True)
    author_id: Mapped[str | None] = fk("users.id", nullable=True, ondelete="SET NULL", index=False)
    recorded_by_id: Mapped[str | None] = fk("users.id", nullable=True, ondelete="SET NULL", index=False)
    appointment_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    valid_from: Mapped[date] = mapped_column(Date)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="active")
    created_at: Mapped[datetime] = created()
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    revoked_reason: Mapped[str | None] = mapped_column(Text, nullable=True)


class SafetyHold(Base):
    __tablename__ = "safety_holds"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    status: Mapped[str] = mapped_column(String(12), default="active")
    reason_codes: Mapped[list] = mapped_column(JSON, default=list)
    instruction: Mapped[str] = mapped_column(Text)
    checkin_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    session_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = created()
    released_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    released_by_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    released_by_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    evaluator_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    evaluated_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    release_note: Mapped[str | None] = mapped_column(Text, nullable=True)


class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    kind: Mapped[str] = mapped_column(String(30))
    variant_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    session_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    message: Mapped[str] = mapped_column(Text)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(12), default="open")
    created_by_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = created()
    resolved_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    resolved_by_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    resolved_by_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    resolution: Mapped[str | None] = mapped_column(Text, nullable=True)


class CheckIn(Base):
    __tablename__ = "checkins"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    local_date: Mapped[date] = mapped_column(Date, index=True)
    moment: Mapped[str] = mapped_column(String(20))  # pre_session|during_session|next_day|anytime
    session_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    regions: Mapped[dict] = mapped_column(JSON, default=dict)
    red_flags: Mapped[list] = mapped_column(JSON, default=list)
    red_flags_none: Mapped[bool] = mapped_column(Boolean, default=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    client_uuid: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    # Dor que desce para a perna, formigamento ou dormência: nenhum|habitual|novo|pior
    leg_symptoms: Mapped[str | None] = mapped_column(String(12), nullable=True)
    created_at: Mapped[datetime] = created()


# ---------------------------------------------------------------- sessões


class WorkoutSession(Base):
    __tablename__ = "workout_sessions"
    __table_args__ = (UniqueConstraint("patient_id", "client_key", name="uq_session_client_key"),)
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    plan_version_id: Mapped[str | None] = fk("plan_versions.id", nullable=True, ondelete="SET NULL", index=False)
    local_date: Mapped[date] = mapped_column(Date, index=True)
    timezone: Mapped[str] = mapped_column(String(64))
    started_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="open")  # open|finished|interrupted
    interrupt_reason: Mapped[str | None] = mapped_column(String(60), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    gym_id: Mapped[str | None] = fk("gyms.id", nullable=True, ondelete="SET NULL", index=False)
    client_key: Mapped[str] = mapped_column(String(64))
    location: Mapped[str] = mapped_column(String(12), default="academia")  # academia|casa
    short: Mapped[bool] = mapped_column(Boolean, default=False)
    source_weekday: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = created()


class SessionItem(Base):
    __tablename__ = "session_items"
    id: Mapped[str] = pk()
    session_id: Mapped[str] = fk("workout_sessions.id")
    plan_item_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    item_key: Mapped[str | None] = mapped_column(String(36), nullable=True)
    variant_id: Mapped[str] = fk("exercise_variants.id", ondelete="RESTRICT", index=False)
    position: Mapped[int] = mapped_column(Integer, default=0)
    target: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(12), default="pending")  # pending|active|done|partial|skipped|blocked
    decision: Mapped[dict] = mapped_column(JSON, default=dict)
    started_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    stop_reason: Mapped[str | None] = mapped_column(String(40), nullable=True)
    stop_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    added: Mapped[bool] = mapped_column(Boolean, default=False)
    replaces_item_id: Mapped[str | None] = mapped_column(String(36), nullable=True)


class SetLog(Base):
    __tablename__ = "set_logs"
    id: Mapped[str] = pk()
    session_id: Mapped[str] = fk("workout_sessions.id")
    session_item_id: Mapped[str] = fk("session_items.id")
    patient_id: Mapped[str] = fk("users.id")
    variant_id: Mapped[str] = mapped_column(String(64), index=True)
    set_index: Mapped[int] = mapped_column(Integer)
    side: Mapped[str | None] = mapped_column(String(8), nullable=True)
    reps: Mapped[int | None] = mapped_column(Integer, nullable=True)
    load_kg: Mapped[Decimal | None] = mapped_column(KG, nullable=True)
    duration_s: Mapped[int | None] = mapped_column(Integer, nullable=True)
    hold_s: Mapped[int | None] = mapped_column(Integer, nullable=True)
    effort: Mapped[int | None] = mapped_column(Integer, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    event_uuid: Mapped[str] = mapped_column(String(64), unique=True)
    local_date: Mapped[date] = mapped_column(Date, index=True)
    exceeded_limit: Mapped[bool] = mapped_column(Boolean, default=False)
    after_block: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = created()


class SuggestionDecision(Base):
    __tablename__ = "suggestion_decisions"
    __table_args__ = (UniqueConstraint("patient_id", "key", name="uq_suggestion_key"),)
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    key: Mapped[str] = mapped_column(String(200))
    decision: Mapped[str] = mapped_column(String(12))
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    decided_by_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = created()


# ---------------------------------------------------------------- academias


class Gym(Base):
    __tablename__ = "gyms"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    name: Mapped[str] = mapped_column(String(160))
    address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    website: Mapped[str | None] = mapped_column(String(255), nullable=True)
    hours: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(12), default="manual")
    osm_ref: Mapped[str | None] = mapped_column(String(40), nullable=True)
    wellhub: Mapped[bool] = mapped_column(Boolean, default=False)
    wellhub_tier: Mapped[str | None] = mapped_column(String(40), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    favorite: Mapped[bool] = mapped_column(Boolean, default=False)
    archived: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = created()


class GymEquipment(Base):
    __tablename__ = "gym_equipment"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    gym_id: Mapped[str | None] = fk("gyms.id", nullable=True)
    variant_id: Mapped[str] = mapped_column(String(64), index=True)
    availability: Mapped[str | None] = mapped_column(String(12), nullable=True)  # available|unavailable|different
    model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    settings: Mapped[list] = mapped_column(JSON, default=list)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class GymVisit(Base):
    __tablename__ = "gym_visits"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    gym_id: Mapped[str] = fk("gyms.id")
    visited_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    local_date: Mapped[date] = mapped_column(Date, index=True)
    via: Mapped[str] = mapped_column(String(16), default="app")  # app|wellhub|mensalidade|avulso
    session_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    client_uuid: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    created_at: Mapped[datetime] = created()


class Media(Base):
    __tablename__ = "media"
    id: Mapped[str] = pk()
    owner_id: Mapped[str] = fk("users.id")
    kind: Mapped[str] = mapped_column(String(30), default="equipment_photo")
    variant_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    gym_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    content_type: Mapped[str] = mapped_column(String(40))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    size: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = created()


class ReferenceLink(Base):
    __tablename__ = "reference_links"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    variant_id: Mapped[str] = mapped_column(String(64), index=True)
    url: Mapped[str] = mapped_column(String(500))
    title: Mapped[str] = mapped_column(String(160))
    created_at: Mapped[datetime] = created()


# ---------------------------------------------------------------- nutrição


class Food(Base):
    __tablename__ = "foods"
    id: Mapped[str] = pk()
    owner_id: Mapped[str | None] = fk("users.id", nullable=True)
    name: Mapped[str] = mapped_column(String(160))
    search_name: Mapped[str] = mapped_column(String(160), index=True)
    group_label: Mapped[str] = mapped_column(String(60), default="")
    kcal: Mapped[float] = mapped_column(Float)
    protein: Mapped[float] = mapped_column(Float, default=0)
    carbs: Mapped[float] = mapped_column(Float, default=0)
    fat: Mapped[float] = mapped_column(Float, default=0)
    fiber: Mapped[float | None] = mapped_column(Float, nullable=True)
    portion_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    portion_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="referencia")
    created_at: Mapped[datetime] = created()


class MealEntry(Base):
    __tablename__ = "meal_entries"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    local_date: Mapped[date] = mapped_column(Date, index=True)
    meal: Mapped[str] = mapped_column(String(20))
    food_id: Mapped[str | None] = fk("foods.id", nullable=True, ondelete="SET NULL", index=False)
    name: Mapped[str] = mapped_column(String(160))
    grams: Mapped[float] = mapped_column(Float)
    kcal: Mapped[float] = mapped_column(Float)
    protein: Mapped[float] = mapped_column(Float, default=0)
    carbs: Mapped[float] = mapped_column(Float, default=0)
    fat: Mapped[float] = mapped_column(Float, default=0)
    client_uuid: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    created_at: Mapped[datetime] = created()


class WaterLog(Base):
    __tablename__ = "water_logs"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    local_date: Mapped[date] = mapped_column(Date, index=True)
    ml: Mapped[int] = mapped_column(Integer)
    client_uuid: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    created_at: Mapped[datetime] = created()


class NutritionTarget(Base):
    __tablename__ = "nutrition_targets"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    kcal: Mapped[int | None] = mapped_column(Integer, nullable=True)
    protein_g: Mapped[int | None] = mapped_column(Integer, nullable=True)
    carbs_g: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fat_g: Mapped[int | None] = mapped_column(Integer, nullable=True)
    water_ml: Mapped[int | None] = mapped_column(Integer, nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="self")
    author_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    author_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = created()


class MealPlan(Base):
    __tablename__ = "meal_plans"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    title: Mapped[str] = mapped_column(String(160), default="Plano alimentar")
    meals: Mapped[list] = mapped_column(JSON, default=list)
    supplements: Mapped[list] = mapped_column(JSON, default=list)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="self")
    author_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    author_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    valid_from: Mapped[date] = mapped_column(Date)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = created()


class MealCheck(Base):
    __tablename__ = "meal_checks"
    __table_args__ = (UniqueConstraint("patient_id", "local_date", "ref", name="uq_meal_check"),)
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    local_date: Mapped[date] = mapped_column(Date, index=True)
    ref: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(12))  # seguido|parcial|nao
    created_at: Mapped[datetime] = created()


# ---------------------------------------------------------------- corpo e função


class BodyMetric(Base):
    __tablename__ = "body_metrics"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    local_date: Mapped[date] = mapped_column(Date, index=True)
    kind: Mapped[str] = mapped_column(String(20))
    value: Mapped[float] = mapped_column(Float)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = created()


class FunctionActivity(Base):
    __tablename__ = "function_activities"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    name: Mapped[str] = mapped_column(String(120))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = created()


class FunctionRating(Base):
    __tablename__ = "function_ratings"
    __table_args__ = (UniqueConstraint("activity_id", "week_start", name="uq_function_week"),)
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    activity_id: Mapped[str] = fk("function_activities.id")
    week_start: Mapped[date] = mapped_column(Date)
    score: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = created()


# ---------------------------------------------------------------- equipe e consultas


class CareProfessional(Base):
    __tablename__ = "care_professionals"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    name: Mapped[str] = mapped_column(String(120))
    specialty: Mapped[str] = mapped_column(String(40))
    council_id: Mapped[str | None] = mapped_column(String(60), nullable=True)  # CRM/CRN/CREFITO/CREF
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    whatsapp: Mapped[bool] = mapped_column(Boolean, default=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    clinic: Mapped[str | None] = mapped_column(String(160), nullable=True)
    address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    tele_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    linked_user_id: Mapped[str | None] = fk("users.id", nullable=True, ondelete="SET NULL", index=False)
    archived: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = created()


class Appointment(Base):
    __tablename__ = "appointments"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    professional_id: Mapped[str | None] = fk("care_professionals.id", nullable=True, ondelete="SET NULL")
    starts_at: Mapped[datetime] = mapped_column(UTCDateTime)
    duration_min: Mapped[int] = mapped_column(Integer, default=60)
    mode: Mapped[str] = mapped_column(String(12), default="presencial")
    location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    prep: Mapped[list] = mapped_column(JSON, default=list)
    questions: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="agendada")
    outcome: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = created()
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class CareLink(Base):
    __tablename__ = "care_links"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    professional_user_id: Mapped[str] = fk("users.id")
    care_professional_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    scopes: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(12), default="active")
    created_at: Mapped[datetime] = created()
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class Invite(Base):
    __tablename__ = "invites"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    care_professional_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    scopes: Mapped[list] = mapped_column(JSON, default=list)
    specialty: Mapped[str] = mapped_column(String(40))
    recipient_name: Mapped[str] = mapped_column(String(120))
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    used_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    used_by_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    created_at: Mapped[datetime] = created()


# ---------------------------------------------------------------- catálogo, fontes e treinos prontos


class Evidence(Base):
    """Fontes do arquivo 03 (E01..E23), mais CT (critério técnico) e RM (regra médica)."""

    __tablename__ = "evidence"
    id: Mapped[str] = mapped_column(String(12), primary_key=True)
    title: Mapped[str] = mapped_column(Text)
    ref: Mapped[str | None] = mapped_column(Text, nullable=True)
    year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    kind: Mapped[str | None] = mapped_column(String(80), nullable=True)
    weight: Mapped[str | None] = mapped_column(String(12), nullable=True)
    url: Mapped[str | None] = mapped_column(Text, nullable=True)
    app_text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="ativa")  # ativa|com_ressalva|retirada
    reviewed_on: Mapped[date | None] = mapped_column(Date, nullable=True)


class WorkoutTemplate(Base):
    """Treino pronto versionado. Publicado não muda; "usar" copia para um rascunho do aluno."""

    __tablename__ = "workout_templates"
    __table_args__ = (UniqueConstraint("slug", "version", name="uq_template_slug_version"),)
    id: Mapped[str] = pk()
    slug: Mapped[str] = mapped_column(String(60), index=True)
    version: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(30), default="aguardando_confirmacao")
    profile_target: Mapped[list] = mapped_column(JSON, default=list)
    location: Mapped[str] = mapped_column(String(12), default="academia")
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = created()


class PatientLimit(Base):
    """Limites que mudam com a liberação (ex.: bike_min, bike_max). Nunca apagar: o mais recente vale."""

    __tablename__ = "patient_limits"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    kind: Mapped[str] = mapped_column(String(30))
    value: Mapped[float] = mapped_column(Float)
    set_by_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    set_by_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = created()


class DayOverride(Base):
    """Ajuste de um dia: treino em casa, não fui, treino movido (sai daqui) ou recebido (entra aqui)."""

    __tablename__ = "day_overrides"
    __table_args__ = (UniqueConstraint("patient_id", "local_date", name="uq_day_override"),)
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    local_date: Mapped[date] = mapped_column(Date, index=True)
    kind: Mapped[str] = mapped_column(String(12))  # home|skipped|moved|swap_in
    source_weekday: Mapped[int | None] = mapped_column(Integer, nullable=True)
    moved_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    note: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_at: Mapped[datetime] = created()

# Personal workout library (v2). Published session snapshots remain separate.
class PersonalWorkout(Base):
    __tablename__ = "personal_workouts"
    __table_args__ = (UniqueConstraint("patient_id", "import_key"),)
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    name: Mapped[str] = mapped_column(String(120))
    focuses: Mapped[list] = mapped_column(JSON, default=list)
    items: Mapped[list] = mapped_column(JSON, default=list)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    archived: Mapped[bool] = mapped_column(Boolean, default=False)
    favorite: Mapped[bool] = mapped_column(Boolean, default=False)
    import_key: Mapped[str | None] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = created()


class WorkoutSchedule(Base):
    __tablename__ = "workout_schedules"
    id: Mapped[str] = pk()
    patient_id: Mapped[str] = fk("users.id")
    operation_id: Mapped[str] = mapped_column(String(64))
    request_hash: Mapped[str] = mapped_column(String(64))
    __table_args__ = (UniqueConstraint("patient_id", "operation_id"),)
    local_date: Mapped[date] = mapped_column(Date)
    recurring: Mapped[bool] = mapped_column(Boolean, default=False)
    version_id: Mapped[str] = fk("plan_versions.id")
    created_at: Mapped[datetime] = created()
