"""Perfil clínico, limites, fontes e ajustes de dia (arquivo 04, seções 6, 7 e 9).

Dado de saúde nunca vai para log nem auditoria: só códigos (INV-12).
"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import plan_rules as rules
from ..clock import WEEKDAYS, local_today, monday_of
from ..db import get_db
from ..decision import PatientContext
from ..errors import api_error, not_found
from ..models import DayOverride, Evidence, PatientLimit, WorkoutSession
from ..plans import effective_version, get_plan, version_items
from ..security import Access, audit, get_access
from ..semaforo import LEG_DAY_GROUPS, templates_data
from ..views import variants_map

router = APIRouter(prefix="/api/p/{pid}", tags=["program"])

CONDITIONS = {
    "lombar_pos_cirurgia_endoscopica_6_a_12_meses": "Cirurgia endoscópica na lombar há 6 a 12 meses",
    "hernia_ou_protrusao_lombar": "Hérnia ou protrusão na lombar",
    "dor_anterior_nos_dois_joelhos": "Dor na frente dos dois joelhos",
}
FEATURES = {"treinos_prontos": True, "editor_treino": True, "treino_em_casa": True}


# ---------------------------------------------------------------- perfil clínico


def profile_view(profile: dict) -> dict:
    p = dict(profile or {})
    return {
        "conditions": p.get("conditions") or [],
        "knee_ligament": p.get("knee_ligament"),
        "kneeling_pain": p.get("kneeling_pain"),
        "phase": int(p.get("phase") or 1),
        "features": {**FEATURES, **(p.get("features") or {})},
        "condition_options": [{"id": k, "label": v} for k, v in CONDITIONS.items()],
        "pending_questions": [q for q, ok in (("knee_ligament", p.get("knee_ligament") not in (None, "nao_sei")), ("kneeling_pain", p.get("kneeling_pain") is not None)) if not ok],
    }


@router.get("/clinical-profile")
def get_profile(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    return profile_view(access.patient.clinical_profile)


class ProfileIn(BaseModel):
    conditions: list[str] | None = Field(None, max_length=10)
    knee_ligament: Literal["tendao", "lcp", "nao_sei"] | None = None
    kneeling_pain: bool | None = None
    phase: int | None = Field(None, ge=1, le=3)


@router.put("/clinical-profile")
def put_profile(body: ProfileIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    if not (access.is_self or "clinical_write" in access.scopes):
        raise not_found()
    data = body.model_dump(exclude_unset=True)
    p = dict(access.patient.clinical_profile or {})
    if "conditions" in data and data["conditions"] is not None:
        bad = [c for c in data["conditions"] if c not in CONDITIONS]
        if bad:
            raise api_error(422, "CONDICAO_INVALIDA", "Condição desconhecida.")
    if "phase" in data and access.is_self and (data["phase"] or 1) > int(p.get("phase") or 1):
        raise api_error(422, "FASE_SO_COM_PROFISSIONAL", "Passar de fase depende do OK do profissional.")
    p.update({k: v for k, v in data.items()})
    access.patient.clinical_profile = p
    audit(db, access.actor, "clinical_profile_updated", patient_id=access.patient.id)
    db.commit()
    return profile_view(p)


# ---------------------------------------------------------------- limites (bicicleta etc.)


class LimitIn(BaseModel):
    kind: Literal["bike_min", "bike_max"]
    value: float = Field(ge=0, le=240)
    valid_until: date | None = None


@router.get("/limits")
def get_limits(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    ctx = PatientContext(db, access, local_today(access.patient.timezone))
    lim = rules.bike_limits(db, ctx)
    bike = templates_data().get("bike") or {}
    return {
        "bike": {"min": lim[0], "max": lim[1]} if lim else {"min": bike.get("min", 20), "max": bike.get("max", 30)},
        "bike_source": "perfil" if lim else "treino_pronto",
        "bike_text": "Banco alto, joelho quase esticado embaixo, giro leve. Dá para conversar.",
    }


@router.post("/limits")
def set_limit(body: LimitIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    if access.is_self and access.accompanied:
        raise api_error(403, "SO_PROFISSIONAL", "Com profissional vinculado, o limite é definido por ele.")
    if not (access.is_self or "clinical_write" in access.scopes):
        raise not_found()
    db.add(PatientLimit(patient_id=access.patient.id, kind=body.kind, value=body.value, set_by_id=access.actor.id, set_by_name=access.actor_label, valid_until=body.valid_until))
    audit(db, access.actor, "limit_set", patient_id=access.patient.id, kind=body.kind)
    db.commit()
    return get_limits(access, db)


# ---------------------------------------------------------------- fontes


@router.get("/evidence")
def list_evidence(ids: str | None = None, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    q = select(Evidence)
    if ids:
        q = q.where(Evidence.id.in_([x.strip() for x in ids.split(",") if x.strip()][:40]))
    return [
        {"id": e.id, "title": e.title, "ref": e.ref, "year": e.year, "kind": e.kind, "weight": e.weight, "url": e.url, "text": e.app_text, "status": e.status, "reviewed_on": e.reviewed_on}
        for e in db.scalars(q.order_by(Evidence.id)).all()
    ]


# ---------------------------------------------------------------- ajustes de dia


def overrides_between(db: Session, patient_id: str, start: date, end: date) -> dict[date, DayOverride]:
    return {
        o.local_date: o
        for o in db.scalars(select(DayOverride).where(DayOverride.patient_id == patient_id, DayOverride.local_date >= start, DayOverride.local_date <= end)).all()
    }


def source_weekday(d: date, o: DayOverride | None) -> int | None:
    """Qual treino da ficha vale nesta data (None = nenhum da academia)."""
    if o is None:
        return d.weekday()
    if o.kind == "swap_in":
        return o.source_weekday
    return None


def leg_warning(db: Session, patient_id: str, monday: date, ovr: dict[date, DayOverride], today: date) -> list[str]:
    plan = get_plan(db, patient_id)
    version = effective_version(db, plan.id, max(monday, today)) if plan else None
    if version is None:
        return []
    variants = variants_map(db, patient_id)
    legs = set()
    for i in version_items(db, version.id):
        v = variants.get(i.variant_id)
        if v is not None and v.group_key in LEG_DAY_GROUPS and rules.is_strength(i, v):
            legs.add(i.weekday)
    leg_dates = [monday + timedelta(days=k) for k in range(7) if source_weekday(monday + timedelta(days=k), ovr.get(monday + timedelta(days=k))) in legs]
    out = []
    for a, b in zip(leg_dates, leg_dates[1:]):
        if (b - a).days < 2:
            out.append(f"Os dois dias de pernas ficaram com menos de 48 h ({WEEKDAYS[a.weekday()]} e {WEEKDAYS[b.weekday()]}).")
    return out


class DayActionIn(BaseModel):
    action: Literal["home", "skip", "move", "clear"]
    to: date | None = None


@router.post("/days/{d}/override")
def day_override(d: date, body: DayActionIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Hoje não vou à academia: treinar em casa, mover para outro dia ou registrar que não fui."""
    access.need_self()
    pid = access.patient.id
    today = local_today(access.patient.timezone)
    monday = monday_of(d)
    ovr = overrides_between(db, pid, monday, monday + timedelta(days=6))
    current = ovr.get(d)

    def drop(o: DayOverride | None):
        if o is None:
            return
        if o.kind == "moved" and o.moved_to:
            pair = ovr.get(o.moved_to)
            if pair is not None and pair.kind == "swap_in":
                db.delete(pair)
                ovr.pop(o.moved_to, None)
        if o.kind == "swap_in":
            for k, x in list(ovr.items()):
                if x.kind == "moved" and x.moved_to == o.local_date:
                    db.delete(x)
                    ovr.pop(k, None)
        db.delete(o)
        ovr.pop(o.local_date, None)

    if body.action == "clear":
        drop(current)
        db.commit()
        return {"ok": True, "warnings": []}
    if d < today:
        raise api_error(422, "DIA_PASSADO", "Dia que já passou não acumula. Siga com o treino de hoje.")
    if db.scalar(select(WorkoutSession.id).where(WorkoutSession.patient_id == pid, WorkoutSession.local_date == d)):
        raise api_error(409, "DIA_COM_SESSAO", "Já existe treino registrado neste dia.")
    drop(current)
    warnings: list[str] = []
    if body.action == "home":
        db.add(DayOverride(patient_id=pid, local_date=d, kind="home"))
    elif body.action == "skip":
        db.add(DayOverride(patient_id=pid, local_date=d, kind="skipped"))
    else:
        to = body.to
        if to is None or monday_of(to) != monday or to == d:
            raise api_error(422, "MOVER_NA_SEMANA", "Dá para mover só para outro dia da mesma semana.")
        if to < today:
            raise api_error(422, "DIA_PASSADO", "Escolha hoje ou um dia mais à frente.")
        drop(ovr.get(to))
        db.add(DayOverride(patient_id=pid, local_date=d, kind="moved", moved_to=to, source_weekday=d.weekday()))
        sw = DayOverride(patient_id=pid, local_date=to, kind="swap_in", source_weekday=d.weekday())
        db.add(sw)
        db.flush()
        ovr = overrides_between(db, pid, monday, monday + timedelta(days=6))
        warnings = leg_warning(db, pid, monday, ovr, today)
    audit(db, access.actor, "day_override", patient_id=pid, kind=body.action)
    db.commit()
    return {"ok": True, "warnings": warnings}
