from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..catalog import ACTIVITY_LABELS, REGION_LABELS
from ..clock import local_today, utcnow
from ..db import get_db
from ..decision import clearance_source_label, restriction_source_label
from ..errors import api_error, not_found
from ..models import Clearance, ExecutionAdjustment, Restriction, Review
from ..plans import effective_version, get_plan, to_float, version_items
from ..security import Access, audit, get_access
from ..views import variant_brief, variants_map

router = APIRouter(prefix="/api/p/{pid}", tags=["clinical"])


def clearance_dict(c: Clearance, variants: dict, today: date) -> dict:
    v = variants.get(c.variant_id)
    return {
        "id": c.id,
        "variant": variant_brief(v) if v else {"id": c.variant_id, "name": c.variant_id},
        "status": c.status,
        "conditions": c.conditions,
        "scope": c.scope,
        "precautions": c.precautions,
        "frequency_per_week": c.frequency_per_week,
        "daily": c.daily,
        "max_sets": c.max_sets,
        "max_reps": c.max_reps,
        "max_load_kg": to_float(c.max_load_kg),
        "max_duration_min": (c.max_duration_s // 60) if c.max_duration_s else None,
        "load_note": c.load_note,
        "range_note": c.range_note,
        "valid_from": c.valid_from,
        "valid_until": c.valid_until,
        "expired": bool(c.valid_until and c.valid_until < today),
        "source": c.source,
        "source_label": clearance_source_label(c),
        "author_name": c.author_name,
        "author_specialty": c.author_specialty,
        "appointment_id": c.appointment_id,
        "created_at": c.created_at,
        "revoked_at": c.revoked_at,
        "revoked_reason": c.revoked_reason,
    }


def restriction_dict(r: Restriction, variants: dict) -> dict:
    from ..decision import restriction_matches

    return {
        "id": r.id,
        "target_type": r.target_type,
        "target": r.target,
        "target_label": (variants[r.target].name if r.target_type == "variant" and r.target in variants else ACTIVITY_LABELS.get(r.target, r.target)),
        "label": r.label,
        "reason": r.reason,
        "region": r.region,
        "status": r.status,
        "source": r.source,
        "source_label": restriction_source_label(r),
        "valid_from": r.valid_from,
        "valid_until": r.valid_until,
        "created_at": r.created_at,
        "revoked_at": r.revoked_at,
        "revoked_reason": r.revoked_reason,
        "variants": [variant_brief(v) for v in variants.values() if restriction_matches(r, v)],
    }


@router.get("/clearances")
def list_clearances(include_revoked: bool = False, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    variants = variants_map(db, access.patient.id)
    today = local_today(access.patient.timezone)
    q = select(Clearance).where(Clearance.patient_id == access.patient.id)
    if not include_revoked:
        q = q.where(Clearance.status.in_(("active", "pending")))
    return [clearance_dict(c, variants, today) for c in db.scalars(q.order_by(Clearance.created_at.desc())).all()]


class ClearanceIn(BaseModel):
    variant_id: str
    conditions: str = Field(min_length=2, max_length=500)
    max_sets: int | None = Field(None, ge=1, le=20)
    max_reps: int | None = Field(None, ge=1, le=200)
    max_load_kg: Decimal | None = Field(None, ge=0, le=1000)
    max_duration_min: int | None = Field(None, ge=1, le=600)
    load_note: str | None = Field(None, max_length=160)
    range_note: str | None = Field(None, max_length=200)
    valid_from: date | None = None
    valid_until: date | None = None
    author_name: str | None = Field(None, max_length=120)
    author_specialty: str | None = Field(None, max_length=40)
    appointment_id: str | None = None
    attest: bool = False
    precautions: bool = False
    frequency_per_week: int | None = Field(None, ge=1, le=7)
    daily: bool = False


def _supersede(db: Session, patient_id: str, variant_id: str) -> None:
    for old in db.scalars(
        select(Clearance).where(
            Clearance.patient_id == patient_id, Clearance.variant_id == variant_id, Clearance.status.in_(("active", "pending"))
        )
    ).all():
        old.status = "revoked"
        old.revoked_at = utcnow()
        old.revoked_reason = "Substituída por nova orientação."


def _check_clearance_permission(access: Access, attest: bool) -> None:
    if access.is_self:
        if access.accompanied:
            raise api_error(403, "ACCOMPANIED", "No modo acompanhado, a equipe vinculada confirma as liberações. Peça revisão.")
        if not attest:
            raise api_error(422, "ATTEST_REQUIRED", "Confirme que recebeu esta orientação de um profissional habilitado.")
    else:
        access.require("publish_clearance")


def _make_clearance(access: Access, variant_id: str, data: dict, today: date) -> Clearance:
    self_report = access.is_self
    valid_from = data.get("valid_from") or today
    valid_until = data.get("valid_until")
    if valid_until and valid_until < valid_from:
        raise api_error(422, "INVALID_DATES", "A validade termina antes do início.")
    return Clearance(
        patient_id=access.patient.id,
        variant_id=variant_id,
        status="active",
        conditions=data["conditions"].strip(),
        scope=data.get("scope"),
        precautions=data.get("precautions", False),
        frequency_per_week=data.get("frequency_per_week"),
        daily=data.get("daily", False),
        max_sets=data.get("max_sets"),
        max_reps=data.get("max_reps"),
        max_load_kg=data.get("max_load_kg"),
        max_duration_s=(data["max_duration_min"] * 60) if data.get("max_duration_min") else None,
        load_note=data.get("load_note"),
        range_note=data.get("range_note"),
        valid_from=valid_from,
        valid_until=valid_until,
        source="self_report" if self_report else "professional_review",
        author_name=(data.get("author_name") or None) if self_report else access.actor.display_name,
        author_specialty=(data.get("author_specialty") or None) if self_report else access.actor.specialty,
        author_id=None if self_report else access.actor.id,
        recorded_by_id=access.actor.id,
        appointment_id=data.get("appointment_id"),
    )


def _resolve_requests(db: Session, access: Access, variant_id: str) -> None:
    if access.is_self:
        return
    for rv in db.scalars(
        select(Review).where(
            Review.patient_id == access.patient.id, Review.variant_id == variant_id,
            Review.kind == "clearance_request", Review.status == "open",
        )
    ).all():
        rv.status = "resolved"
        rv.resolution = "Liberação publicada pela equipe."
        rv.resolved_at = utcnow()
        rv.resolved_by_id = access.actor.id
        rv.resolved_by_name = access.actor_label


@router.post("/clearances")
def create_clearance(body: ClearanceIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    _check_clearance_permission(access, body.attest)
    variants = variants_map(db, access.patient.id)
    if body.variant_id not in variants:
        raise not_found("Exercício não encontrado.")
    today = local_today(access.patient.timezone)
    _supersede(db, access.patient.id, body.variant_id)
    c = _make_clearance(access, body.variant_id, body.model_dump(), today)
    db.add(c)
    _resolve_requests(db, access, body.variant_id)
    db.flush()
    audit(db, access.actor, "clearance_recorded", patient_id=access.patient.id, ref_type="clearance", ref_id=c.id, variant=body.variant_id, source=c.source)
    db.commit()
    return clearance_dict(c, variants, today)


class BulkClearanceIn(BaseModel):
    variant_ids: list[str] = Field(min_length=1, max_length=60)
    author_name: str | None = Field(None, max_length=120)
    author_specialty: str | None = Field(None, max_length=40)
    valid_until: date | None = None
    attest: bool = False


def _confirmed_text(pending: str | None, fallback: str) -> str:
    text = (pending or "").strip()
    for prefix in ("Verde se liberado:", "Opcional:"):
        if text.lower().startswith(prefix.lower()):
            text = text[len(prefix):].strip()
    if not text:
        return fallback
    return text[0].upper() + text[1:]


@router.post("/clearances/bulk")
def bulk_clearances(body: BulkClearanceIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Confirmação da ficha importada: cada exercício escolhido vira liberação
    individual com os limites da dose do plano atual."""
    _check_clearance_permission(access, body.attest)
    pid = access.patient.id
    variants = variants_map(db, pid)
    today = local_today(access.patient.timezone)
    plan = get_plan(db, pid)
    version = effective_version(db, plan.id, today) if plan else None
    items = version_items(db, version.id) if version else []
    created = []
    for vid in dict.fromkeys(body.variant_ids):
        if vid not in variants:
            continue
        pending = db.scalar(
            select(Clearance).where(Clearance.patient_id == pid, Clearance.variant_id == vid, Clearance.status.in_(("active", "pending")))
        )
        doses = [i for i in items if i.variant_id == vid]
        max_sets = max((i.sets_max or 0 for i in doses), default=0) or None
        max_reps = max((i.reps_max or 0 for i in doses), default=0) or None
        max_dur = max((i.duration_max_s or 0 for i in doses), default=0) or None
        load_note = next((i.load_note for i in doses if i.load_note), None)
        _supersede(db, pid, vid)
        c = _make_clearance(
            access,
            vid,
            {
                "conditions": _confirmed_text(pending.conditions if pending else None, "Conforme a dose do plano"),
                "max_sets": max_sets,
                "max_reps": max_reps,
                "max_duration_min": (max_dur // 60) if max_dur else None,
                "load_note": load_note,
                "valid_until": body.valid_until,
                "author_name": body.author_name,
                "author_specialty": body.author_specialty,
            },
            today,
        )
        db.add(c)
        _resolve_requests(db, access, vid)
        created.append(c)
    db.flush()
    audit(db, access.actor, "clearances_bulk", patient_id=pid, count=len(created))
    db.commit()
    return [clearance_dict(c, variants, today) for c in created]


class RevokeIn(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)


@router.post("/clearances/{cid}/revoke")
def revoke_clearance(cid: str, body: RevokeIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    c = db.get(Clearance, cid)
    if c is None or c.patient_id != access.patient.id:
        raise not_found()
    if access.is_self:
        # Revogar só deixa o exercício mais restrito; permitido ao próprio aluno.
        pass
    else:
        access.require("publish_clearance")
    c.status = "revoked"
    c.revoked_at = utcnow()
    c.revoked_reason = body.reason
    audit(db, access.actor, "clearance_revoked", patient_id=access.patient.id, ref_type="clearance", ref_id=c.id)
    db.commit()
    return clearance_dict(c, variants_map(db, access.patient.id), local_today(access.patient.timezone))


@router.get("/restrictions")
def list_restrictions(include_revoked: bool = False, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    variants = variants_map(db, access.patient.id)
    q = select(Restriction).where(Restriction.patient_id == access.patient.id)
    if not include_revoked:
        q = q.where(Restriction.status == "active")
    return [restriction_dict(r, variants) for r in db.scalars(q.order_by(Restriction.created_at.desc())).all()]


class RestrictionIn(BaseModel):
    target_type: Literal["variant", "activity"]
    target: str = Field(min_length=2, max_length=64)
    label: str | None = Field(None, max_length=160)
    reason: str = Field(min_length=3, max_length=2000)
    region: str | None = None
    valid_until: date | None = None
    author_name: str | None = Field(None, max_length=120)
    author_specialty: str | None = Field(None, max_length=40)
    appointment_id: str | None = None


@router.post("/restrictions")
def create_restriction(body: RestrictionIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("record_restriction")
    variants = variants_map(db, access.patient.id)
    if body.target_type == "variant" and body.target not in variants:
        raise not_found("Exercício não encontrado.")
    if body.target_type == "activity" and body.target not in ACTIVITY_LABELS:
        all_acts = {a for v in variants.values() for a in (v.activities or [])}
        if body.target not in all_acts:
            raise api_error(422, "INVALID_ACTIVITY", "Atividade desconhecida.")
    default_label = (
        f"{variants[body.target].name} suspenso" if body.target_type == "variant" else f"{ACTIVITY_LABELS.get(body.target, body.target)} suspensa"
    )
    today = local_today(access.patient.timezone)
    r = Restriction(
        patient_id=access.patient.id,
        target_type=body.target_type,
        target=body.target,
        label=(body.label or default_label).strip(),
        reason=body.reason.strip(),
        region=body.region if body.region in REGION_LABELS else None,
        source="self_report" if access.is_self else "professional_review",
        author_name=(body.author_name or None) if access.is_self else access.actor.display_name,
        author_specialty=(body.author_specialty or None) if access.is_self else access.actor.specialty,
        author_id=None if access.is_self else access.actor.id,
        recorded_by_id=access.actor.id,
        appointment_id=body.appointment_id,
        valid_from=today,
        valid_until=body.valid_until,
    )
    db.add(r)
    db.flush()
    audit(db, access.actor, "restriction_recorded", patient_id=access.patient.id, ref_type="restriction", ref_id=r.id, target=body.target)
    db.commit()
    return restriction_dict(r, variants)


@router.post("/restrictions/{rid}/revoke")
def revoke_restriction(rid: str, body: RevokeIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    r = db.get(Restriction, rid)
    if r is None or r.patient_id != access.patient.id:
        raise not_found()
    if access.is_self:
        if access.accompanied or r.source == "professional_review":
            raise api_error(403, "NOT_ALLOWED", "Esta restrição só pode ser retirada pela equipe que a definiu.")
    else:
        access.require("publish_clearance")
    r.status = "revoked"
    r.revoked_at = utcnow()
    r.revoked_reason = body.reason
    audit(db, access.actor, "restriction_revoked", patient_id=access.patient.id, ref_type="restriction", ref_id=r.id)
    db.commit()
    return restriction_dict(r, variants_map(db, access.patient.id))


@router.get("/activities")
def activity_options(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    variants = variants_map(db, access.patient.id)
    acts = sorted({a for v in variants.values() for a in (v.activities or [])} | set(ACTIVITY_LABELS))
    return [{"id": a, "label": ACTIVITY_LABELS.get(a, a.replace("-", " ").capitalize())} for a in acts]

class GuidanceIn(BaseModel):
    group: str = Field(min_length=2, max_length=60)
    variant_ids: list[str] = Field(min_length=1, max_length=100)
    exceptions: str = Field(default="", max_length=500)
    conditions: str = Field(min_length=3, max_length=500)
    author_name: str = Field(min_length=2, max_length=120)
    valid_until: date | None = None
    max_sets: int | None = Field(None, ge=1, le=20)
    max_reps: int | None = Field(None, ge=1, le=200)
    max_load_kg: Decimal | None = Field(None, ge=0, le=1000)
    max_duration_min: int | None = Field(None, ge=1, le=600)
    frequency_per_week: int | None = Field(None, ge=1, le=7)
    daily: bool = False
    precautions: bool = True
    attest: bool = False


@router.post("/guidance")
def record_guidance(body: GuidanceIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Expand only explicitly identified variants, never infer from a category label."""
    _check_clearance_permission(access, body.attest)
    variants = variants_map(db, access.patient.id)
    selected = sorted(set(body.variant_ids))
    if any(vid not in variants for vid in selected):
        raise not_found("Exercício não encontrado.")
    if body.daily and any(variants[vid].category != "cardio" for vid in selected):
        raise api_error(422, "SEPARATE_FREQUENCY", "Registre a frequência de força separadamente da bicicleta diária.")
    today = local_today(access.patient.timezone)
    data = body.model_dump()
    data["scope"] = {"group": body.group, "variants": selected, "exceptions": body.exceptions}
    data["conditions"] = body.conditions + (f" Exceções: {body.exceptions}" if body.exceptions else "")
    rows = []
    for vid in selected:
        _supersede(db, access.patient.id, vid)
        c = _make_clearance(access, vid, data, today)
        db.add(c)
        rows.append(c)
        _resolve_requests(db, access, vid)
    db.flush()
    audit(db, access.actor, "guidance_recorded", patient_id=access.patient.id,
          ref_type="clearance", ref_id=rows[0].id, variants=selected, source=rows[0].source)
    db.commit()
    return [clearance_dict(c, variants, today) for c in rows]


class AdjustmentIn(BaseModel):
    clearance_id: str
    details: str = Field(min_length=5, max_length=500)


@router.post("/execution-adjustments")
def record_adjustment(body: AdjustmentIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    from ..decision import PatientContext, decide
    access.need_self()
    today = local_today(access.patient.timezone)
    c = db.get(Clearance, body.clearance_id)
    if c is None or c.patient_id != access.patient.id:
        raise not_found()
    ctx = PatientContext(db, access, today)
    v = variants_map(db, access.patient.id).get(c.variant_id)
    if v is None or ctx.clearances.get(c.variant_id) is None or ctx.clearances[c.variant_id].id != c.id:
        raise api_error(409, "GUIDANCE_CHANGED", "A orientação mudou. Atualize a ficha.")
    decision = decide(ctx, v)
    if decision.reason_code not in ("PRECAUTION_CONFIRMATION_REQUIRED", "APPROVED_WITH_PRECAUTIONS"):
        raise api_error(409, "ADJUSTMENT_NOT_APPLICABLE", decision.detail, decision=decision.as_dict())
    key = access.patient.current_gym_id or "home"
    row = db.scalar(select(ExecutionAdjustment).where(
        ExecutionAdjustment.patient_id == access.patient.id, ExecutionAdjustment.clearance_id == c.id,
        ExecutionAdjustment.local_date == today, ExecutionAdjustment.gym_key == key,
    ))
    if row is None:
        row = ExecutionAdjustment(patient_id=access.patient.id, clearance_id=c.id, local_date=today,
                                  gym_key=key, details=body.details.strip())
        db.add(row)
        audit(db, access.actor, "execution_adjustment_recorded", patient_id=access.patient.id,
              ref_type="clearance", ref_id=c.id)
    db.commit()
    return {"decision": decide(PatientContext(db, access, today), v).as_dict()}
