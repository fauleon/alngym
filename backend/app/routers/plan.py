from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..clock import local_today, monday_of, utcnow
from ..db import get_db
from ..decision import PatientContext, decide
from ..errors import api_error, not_found
from ..models import PlanDay, PlanItem, PlanVersion, WorkoutTemplate
from .. import plan_rules as rules
from ..semaforo import CARDIO_BLOCKED, expand_template, latest_template, templates_data
from ..plans import (
    DOSE_FIELDS,
    copy_version,
    diff_versions,
    dose_dict,
    draft_for,
    effective_version,
    ensure_plan,
    get_plan,
    latest_published,
    version_days,
    version_items,
)
from ..security import Access, audit, get_access
from ..views import variant_brief, variants_map

router = APIRouter(prefix="/api/p/{pid}/plan", tags=["plan"])


def version_view(db: Session, v: PlanVersion | None, variants: dict) -> dict | None:
    if v is None:
        return None
    items = version_items(db, v.id)
    days = version_days(db, v.id)
    out_days = []
    for wd in range(7):
        d = days.get(wd)
        out_days.append(
            {
                "weekday": wd,
                "focus": d.focus if d else "Descanso",
                "note": d.note if d else None,
                "items": [
                    {
                        "id": i.id,
                        "key": i.item_key,
                        "position": i.position,
                        "optional": i.optional,
                        "notes": i.notes,
                        "variant": variant_brief(variants[i.variant_id]) if i.variant_id in variants else {"id": i.variant_id, "name": i.variant_id},
                        "dose": dose_dict(i, variants[i.variant_id]) if i.variant_id in variants else {},
                    }
                    for i in items
                    if i.weekday == wd
                ],
            }
        )
    return {
        "id": v.id,
        "number": v.number,
        "status": v.status,
        "base_number": v.base_number,
        "effective_from": v.effective_from,
        "author_name": v.author_name,
        "source": v.source,
        "note": v.note,
        "created_at": v.created_at,
        "published_at": v.published_at,
        "program": v.program or None,
        "origin_template": v.origin_template,
        "needs_review": bool(v.needs_review),
        "days": out_days,
    }


@router.get("")
def plan_overview(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    pid = access.patient.id
    variants = variants_map(db, pid)
    plan = get_plan(db, pid)
    today = local_today(access.patient.timezone)
    if plan is None:
        return {"plan": None, "current": None, "versions": [], "draft": None, "can_edit": access.can()["edit_plan"]}
    versions = db.scalars(
        select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.status == "published").order_by(PlanVersion.number.desc())
    ).all()
    current = effective_version(db, plan.id, today)
    latest = latest_published(db, plan.id)
    draft = draft_for(db, plan.id, access.actor.id)
    return {
        "plan": {"id": plan.id, "name": plan.name},
        "current": version_view(db, current, variants),
        "latest_number": latest.number if latest else 0,
        "upcoming": [
            {"number": v.number, "effective_from": v.effective_from, "author_name": v.author_name}
            for v in versions
            if v.effective_from and v.effective_from > today
        ],
        "versions": [
            {
                "number": v.number,
                "effective_from": v.effective_from,
                "author_name": v.author_name,
                "source": v.source,
                "note": v.note,
                "published_at": v.published_at,
                "is_current": current is not None and v.id == current.id,
            }
            for v in versions
        ],
        "draft": version_view(db, draft, variants),
        "can_edit": access.can()["edit_plan"],
    }


@router.get("/versions/{number}")
def get_version(number: int, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    plan = get_plan(db, access.patient.id)
    v = db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == number, PlanVersion.status == "published")) if plan else None
    if v is None:
        raise not_found("Versão não encontrada.")
    return version_view(db, v, variants_map(db, access.patient.id))


def _draft(db: Session, access: Access) -> PlanVersion:
    plan = get_plan(db, access.patient.id)
    d = draft_for(db, plan.id, access.actor.id) if plan else None
    if d is None:
        raise api_error(409, "NO_DRAFT", "Abra a edição do plano primeiro.")
    return d


@router.post("/draft")
def open_draft(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    plan = ensure_plan(db, access.patient)
    existing = draft_for(db, plan.id, access.actor.id)
    variants = variants_map(db, access.patient.id)
    if existing is not None:
        return version_view(db, existing, variants)
    base = latest_published(db, plan.id)
    d = copy_version(
        db, base, plan, number=(base.number + 1) if base else 1, status="draft", author=access.actor,
        author_name=access.actor_label, source="self" if access.is_self else "professional",
        base_number=base.number if base else 0,
    )
    db.commit()
    return version_view(db, d, variants)


@router.delete("/draft")
def discard_draft(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    for model in (PlanItem, PlanDay):
        for row in db.scalars(select(model).where(model.version_id == d.id)).all():
            db.delete(row)
    db.flush()
    db.delete(d)
    db.commit()
    return {"ok": True}


class DayIn(BaseModel):
    focus: str = Field(min_length=1, max_length=120)
    note: str | None = Field(None, max_length=1000)


@router.put("/draft/days/{weekday}")
def update_day(weekday: int, body: DayIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    if not 0 <= weekday <= 6:
        raise not_found()
    d = _draft(db, access)
    day = version_days(db, d.id).get(weekday)
    if day is None:
        day = PlanDay(version_id=d.id, weekday=weekday, focus=body.focus, note=body.note)
        db.add(day)
    else:
        day.focus = body.focus.strip()
        day.note = body.note
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


class DoseIn(BaseModel):
    sets_min: int | None = Field(None, ge=1, le=20)
    sets_max: int | None = Field(None, ge=1, le=20)
    reps_min: int | None = Field(None, ge=1, le=200)
    reps_max: int | None = Field(None, ge=1, le=200)
    per_side: bool | None = None
    hold_s: int | None = Field(None, ge=1, le=600)
    duration_min_s: int | None = Field(None, ge=60, le=4 * 3600)
    duration_max_s: int | None = Field(None, ge=60, le=4 * 3600)
    rest_s_min: int | None = Field(None, ge=0, le=900)
    rest_s_max: int | None = Field(None, ge=0, le=900)
    load_kg: Decimal | None = Field(None, ge=0, le=1000)
    load_note: str | None = Field(None, max_length=160)
    warmup_s: int | None = Field(None, ge=0, le=3600)
    optional: bool | None = None
    notes: str | None = Field(None, max_length=1000)


def _apply_dose(item: PlanItem, data: dict) -> None:
    for f in DOSE_FIELDS:
        if f in data:
            setattr(item, f, data[f])
    for lo, hi in (("sets_min", "sets_max"), ("reps_min", "reps_max"), ("duration_min_s", "duration_max_s"), ("rest_s_min", "rest_s_max")):
        a, b = getattr(item, lo), getattr(item, hi)
        if a is not None and b is None:
            setattr(item, hi, a)
        elif b is not None and a is None:
            setattr(item, lo, b)
        elif a is not None and b is not None and a > b:
            raise api_error(422, "INVALID_RANGE", "O mínimo não pode ser maior que o máximo.")
    if item.per_side is None:
        item.per_side = False
    if item.optional is None:
        item.optional = False


class DoseIn2(DoseIn):
    effort_max: int | None = Field(None, ge=1, le=10)
    hold_s_max: int | None = Field(None, ge=1, le=600)
    block: Literal["forca", "coluna", "mobilidade", "cardio"] | None = None
    essential: bool | None = None
    limit_ack: bool | None = None


class ItemIn(DoseIn2):
    weekday: int = Field(ge=0, le=6)
    variant_id: str


def _ctx(db: Session, access: Access) -> PatientContext:
    return PatientContext(db, access, local_today(access.patient.timezone))


def _catalog_defaults(v) -> dict:
    if v.dose_kind == "duration":
        return {"duration_min_s": 1200, "duration_max_s": 1800, "warmup_s": 480, "block": "cardio"}
    block = "coluna" if v.group_key == "coluna" else "mobilidade" if v.group_key == "mobilidade" else "forca"
    if v.dose_kind == "hold":
        return {"sets_min": 2, "sets_max": 2, "hold_s": 10, "hold_s_max": 20, "per_side": bool(v.side_label), "rest_s_min": 30, "rest_s_max": 30, "block": block}
    return {"sets_min": 2, "sets_max": 2, "reps_min": 10, "reps_max": 12, "rest_s_min": 60, "rest_s_max": 90, "block": block, "per_side": bool(v.side_label)}


def _guard_bike(db: Session, ctx: PatientContext, item: PlanItem) -> None:
    if item.variant_id not in rules.BIKE_IDS:
        return
    lim = rules.bike_limits(db, ctx)
    if lim is None:
        return
    lo, hi = lim
    if (item.duration_max_s or 0) > hi * 60 or (item.duration_min_s and item.duration_min_s < lo * 60):
        raise api_error(422, "BIKE_FORA_DO_LIMITE", f"Seu limite liberado é de {hi} min por dia." if (item.duration_max_s or 0) > hi * 60 else f"O mínimo combinado é de {lo} min por dia.", limite={"min": lo, "max": hi})


@router.post("/draft/items")
def add_item(body: ItemIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    variants = variants_map(db, access.patient.id)
    v = variants.get(body.variant_id)
    if v is None:
        raise not_found("Exercício não encontrado.")
    if v.base_color is None and not v.active and v.owner_id is None:
        raise api_error(422, "EXERCICIO_RETIRADO", "Este exercício saiu do catálogo. Escolha outro da lista.")
    ctx = _ctx(db, access)
    same_day = [i for i in version_items(db, d.id) if i.weekday == body.weekday]
    item = PlanItem(version_id=d.id, weekday=body.weekday, position=(max((i.position for i in same_day), default=-1) + 1), variant_id=v.id)
    data = body.model_dump(exclude_unset=True, exclude={"weekday", "variant_id"})
    if not data and rules.is_catalog(v):
        data = _catalog_defaults(v)
    elif not data:
        if v.dose_kind == "duration":
            data = {"duration_min_s": 1200, "duration_max_s": 1800}
        elif v.dose_kind == "hold":
            data = {"sets_min": 1, "sets_max": 1, "reps_min": 5, "reps_max": 5, "hold_s": 3, "rest_s_min": 30, "rest_s_max": 60}
        else:
            data = {"sets_min": 2, "sets_max": 2, "reps_min": 10, "reps_max": 12, "rest_s_min": 90, "rest_s_max": 120}
    if access.is_self and (data.get("effort_max") or 0) > rules.EFFORT_CEILING:
        raise api_error(422, "LIMITE_ACIMA_DO_PERMITIDO", f"Esforço até {rules.EFFORT_CEILING} de 10 nesta fase.")
    _apply_dose(item, data)
    _guard_bike(db, ctx, item)
    db.add(item)
    db.commit()
    return version_view(db, d, variants)


class ItemPatch(DoseIn2):
    weekday: int | None = Field(None, ge=0, le=6)


@router.patch("/draft/items/{item_id}")
def patch_item(item_id: str, body: ItemPatch, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    item = db.get(PlanItem, item_id)
    if item is None or item.version_id != d.id:
        raise not_found()
    data = body.model_dump(exclude_unset=True)
    if "weekday" in data and data["weekday"] is not None and data["weekday"] != item.weekday:
        same_day = [i for i in version_items(db, d.id) if i.weekday == data["weekday"]]
        item.weekday = data["weekday"]
        item.position = max((i.position for i in same_day), default=-1) + 1
    data.pop("weekday", None)
    if access.is_self and data.get("effort_max") is not None and data["effort_max"] > (item.effort_max or rules.EFFORT_CEILING):
        raise api_error(422, "LIMITE_ACIMA_DO_PERMITIDO", "O teto de esforço só sobe com o profissional.")
    _apply_dose(item, data)
    _guard_bike(db, _ctx(db, access), item)
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


@router.delete("/draft/items/{item_id}")
def delete_item(item_id: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    item = db.get(PlanItem, item_id)
    if item is None or item.version_id != d.id:
        raise not_found()
    variants = variants_map(db, access.patient.id)
    v = variants.get(item.variant_id)
    db.delete(item)
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


class MoveIn(BaseModel):
    direction: Literal["up", "down"]


@router.post("/draft/items/{item_id}/move")
def move_item(item_id: str, body: MoveIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    item = db.get(PlanItem, item_id)
    if item is None or item.version_id != d.id:
        raise not_found()
    same_day = sorted([i for i in version_items(db, d.id) if i.weekday == item.weekday], key=lambda i: i.position)
    for idx, it in enumerate(same_day):
        it.position = idx
    idx = next(i for i, it in enumerate(same_day) if it.id == item.id)
    swap = idx - 1 if body.direction == "up" else idx + 1
    if 0 <= swap < len(same_day):
        same_day[idx].position, same_day[swap].position = same_day[swap].position, same_day[idx].position
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


@router.get("/draft/diff")
def draft_diff(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    plan = get_plan(db, access.patient.id)
    latest = latest_published(db, plan.id)
    base = db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == d.base_number, PlanVersion.status == "published"))
    variants = variants_map(db, access.patient.id)
    return {
        "base_number": d.base_number,
        "latest_number": latest.number if latest else 0,
        "conflict": bool(latest and latest.number != d.base_number),
        "changes": diff_versions(db, base, d, variants),
    }


class PublishIn(BaseModel):
    effective_from: date
    note: str | None = Field(None, max_length=1000)
    confirm_warnings: bool = False
    base_number: int | None = None


@router.post("/draft/check")
def check_draft(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Conferir: erros impedem publicar; avisos amarelos pedem confirmação."""
    access.require("edit_plan")
    d = _draft(db, access)
    return rules.validate_version(db, _ctx(db, access), d, variants_map(db, access.patient.id))


@router.post("/draft/publish")
def publish(body: PublishIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    plan = get_plan(db, access.patient.id)
    latest = latest_published(db, plan.id)
    variants = variants_map(db, access.patient.id)
    if latest is not None and latest.number != d.base_number:
        raise api_error(
            409,
            "VERSION_CONFLICT",
            f"O plano mudou enquanto você editava (versão {latest.number} publicada por {latest.author_name}).",
            codigo="VERSAO_DESATUALIZADA",
            current={"number": latest.number, "author_name": latest.author_name, "published_at": latest.published_at},
            changes=diff_versions(db, db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == d.base_number, PlanVersion.status == "published")), latest, variants),
        )
    today = local_today(access.patient.timezone)
    if body.effective_from < today:
        raise api_error(422, "INVALID_DATE", "A vigência começa hoje ou em uma data futura.")
    check = rules.validate_version(db, _ctx(db, access), d, variants)
    if not check["pode_publicar"]:
        first = check["erros"][0]
        raise api_error(422, first["codigo"], first["mensagem"], erros=check["erros"], avisos=check["avisos"])
    if check["precisa_confirmar"] and not body.confirm_warnings:
        raise api_error(409, "CONFIRMAR_AVISOS", "Confira os avisos antes de publicar.", avisos=check["avisos"])
    d.needs_review = any(a["codigo"] in ("SERIES_ACIMA_DO_PLANO", "ANTES_DA_FASE") for a in check["avisos"]) or bool(access.is_self and check["avisos"] and check["regras_novas"])
    if not access.is_self:
        d.confirmed_by = access.actor_label
        d.confirmed_at = utcnow()

    d.status = "published"
    d.number = (latest.number + 1) if latest else 1
    d.effective_from = body.effective_from
    d.note = body.note
    d.published_at = utcnow()
    db.flush()
    holidays = rules.holiday_overrides(db, access.patient.id, d)
    audit(db, access.actor, "plan_published", patient_id=access.patient.id, ref_type="plan_version", ref_id=d.id, number=d.number)
    db.commit()
    return {**version_view(db, d, variants), "avisos": check["avisos"], "feriados": holidays}


@router.post("/versions/{number}/restore")
def restore_version(number: int, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Copia o conteúdo de uma versão antiga para um rascunho. Restrições vigentes
    continuam prevalecendo sobre qualquer item restaurado."""
    access.require("edit_plan")
    plan = get_plan(db, access.patient.id)
    old = db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == number, PlanVersion.status == "published")) if plan else None
    if old is None:
        raise not_found("Versão não encontrada.")
    existing = draft_for(db, plan.id, access.actor.id)
    if existing is not None:
        for model in (PlanItem, PlanDay):
            for row in db.scalars(select(model).where(model.version_id == existing.id)).all():
                db.delete(row)
        db.flush()
        db.delete(existing)
        db.flush()
    latest = latest_published(db, plan.id)
    d = copy_version(
        db, old, plan, number=latest.number + 1, status="draft", author=access.actor, author_name=access.actor_label,
        source="self" if access.is_self else "professional", base_number=latest.number,
        note=f"Restaurada da versão {number}.",
    )
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


# ---------------------------------------------------------------- desfazer (volta para a versão anterior)


@router.post("/undo")
def undo_publish(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Publica de novo o conteúdo da versão anterior. Nada é apagado: vira uma versão nova."""
    access.require("edit_plan")
    plan = get_plan(db, access.patient.id)
    latest = latest_published(db, plan.id) if plan else None
    if latest is None or latest.number < 2:
        raise api_error(409, "NADA_PARA_DESFAZER", "Não há versão anterior para voltar.")
    prev = db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == latest.number - 1, PlanVersion.status == "published"))
    if prev is None:
        raise api_error(409, "NADA_PARA_DESFAZER", "Não há versão anterior para voltar.")
    existing = draft_for(db, plan.id, access.actor.id)
    if existing is not None:
        for model in (PlanItem, PlanDay):
            for row in db.scalars(select(model).where(model.version_id == existing.id)).all():
                db.delete(row)
        db.flush()
        db.delete(existing)
        db.flush()
    today = local_today(access.patient.timezone)
    v = copy_version(
        db, prev, plan, number=latest.number + 1, status="published", author=access.actor, author_name=access.actor_label,
        source="self" if access.is_self else "professional", base_number=latest.number, note=f"Desfeito: volta ao conteúdo da versão {prev.number}.",
    )
    v.effective_from = today
    v.published_at = utcnow()
    audit(db, access.actor, "plan_undo", patient_id=access.patient.id, ref_type="plan_version", ref_id=v.id, number=v.number)
    db.commit()
    return version_view(db, v, variants_map(db, access.patient.id))


# ---------------------------------------------------------------- treinos prontos


def _fits(profile: dict, target: list) -> bool:
    cond = set((profile or {}).get("conditions") or [])
    return bool(cond) and cond <= set(target or [])


def _template_brief(db: Session, t: WorkoutTemplate, ctx: PatientContext, variants: dict, can_bypass: bool) -> dict:
    days = expand_template(db, t)
    fits = _fits(ctx.profile, t.profile_target)
    counts = {"green": 0, "yellow": 0, "red": 0}
    for d in days:
        for it in d["itens"]:
            v = variants.get(it["exercicio_id"])
            if v is not None:
                st = decide(ctx, v, plan_level=True).state
                counts[st if st in counts else "yellow"] += 1
    return {
        "slug": t.slug,
        "version": t.version,
        "name": t.name,
        "status": t.status,
        "location": t.location,
        "days": len(days),
        "fits_profile": fits,
        "can_apply": fits or can_bypass,
        "fit_text": None if fits else "Não indicado para o seu perfil",
        "colors": counts,
    }


@router.get("/templates")
def list_templates(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    ctx = _ctx(db, access)
    variants = variants_map(db, access.patient.id)
    slugs = [m["slug"] for m in templates_data()["modelos"]]
    out = []
    for slug in slugs:
        t = latest_template(db, slug)
        if t is not None:
            out.append(_template_brief(db, t, ctx, variants, not access.is_self))
    return {"templates": out, "situacao": templates_data().get("situacao")}


def _template_item_dose(it: dict) -> dict:
    reps = it.get("reps") or [None, None]
    seg = it.get("seg") or [None, None]
    data = {
        "sets_min": it.get("series"), "sets_max": it.get("series"),
        "reps_min": reps[0], "reps_max": reps[1],
        "hold_s": seg[0], "hold_s_max": seg[1] if seg[1] != seg[0] else None,
        "per_side": bool(it.get("por_lado")), "rest_s_min": it.get("descanso_s"), "rest_s_max": it.get("descanso_s"),
        "block": it.get("bloco"), "essential": bool(it.get("essencial")),
    }
    return {k: v for k, v in data.items() if v is not None}


def _build_days(db: Session, ctx: PatientContext, t: WorkoutTemplate, variants: dict) -> tuple[list[dict], list[dict]]:
    """Dias com os itens já recalculados para o aluno; vermelho vira o 1º substituto permitido."""
    changes = []
    out = []
    for d in expand_template(db, t):
        items = []
        used = {it["exercicio_id"] for it in d["itens"]}
        for it in d["itens"]:
            v = variants.get(it["exercicio_id"])
            if v is None:
                continue
            dec = decide(ctx, v, plan_level=True)
            if dec.state == "red":
                swaps = rules.allowed_swaps(ctx, v, variants, skip=used)
                if not swaps:
                    changes.append({"dia": d["dia_semana"], "de": v.name, "para": None, "motivo": dec.detail})
                    continue
                nv = variants[swaps[0]]
                changes.append({"dia": d["dia_semana"], "de": v.name, "para": nv.name, "motivo": dec.detail})
                used.add(nv.id)
                it = {**it, "exercicio_id": nv.id}
            items.append(it)
        out.append({**d, "itens": items})
    return out, changes


@router.get("/templates/{slug}")
def get_template(slug: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    t = latest_template(db, slug)
    if t is None:
        raise not_found("Treino pronto não encontrado.")
    ctx = _ctx(db, access)
    variants = variants_map(db, access.patient.id)
    days, changes = _build_days(db, ctx, t, variants)
    return {
        **_template_brief(db, t, ctx, variants, not access.is_self),
        "bike": templates_data().get("bike"),
        "weeks": templates_data().get("semanas"),
        "changes": changes,
        "day_list": [
            {
                "weekday": (d["dia_semana"] - 1) if d["dia_semana"] else None,
                "title": d["titulo"],
                "items": [
                    {
                        "variant": variant_brief(variants[i["exercicio_id"]]),
                        "essential": bool(i.get("essencial")),
                        "block": i.get("bloco"),
                        "decision": {k: dv for k, dv in decide(ctx, variants[i["exercicio_id"]], plan_level=True).as_dict().items() if k in ("state", "label", "detail", "limit", "sources", "swaps", "requires_ack")},
                    }
                    for i in d["itens"]
                ],
            }
            for d in days
        ],
    }


class UseTemplateIn(BaseModel):
    start: date | None = None  # segunda-feira em que o programa começa


@router.post("/templates/{slug}/use")
def use_template(slug: str, body: UseTemplateIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Copia o treino pronto para um rascunho do aluno, com as cores recalculadas para ele."""
    access.require("edit_plan")
    t = latest_template(db, slug)
    if t is None:
        raise not_found("Treino pronto não encontrado.")
    if t.location == "casa":
        raise api_error(422, "MODELO_SO_EM_CASA", "O treino em casa é usado pelo botão \"Hoje não vou à academia\".")
    ctx = _ctx(db, access)
    if access.is_self and not _fits(ctx.profile, t.profile_target):
        raise api_error(422, "MODELO_FORA_DO_PERFIL", "Não indicado para o seu perfil. Só um profissional pode aplicar este treino.")
    variants = variants_map(db, access.patient.id)
    plan = ensure_plan(db, access.patient)
    existing = draft_for(db, plan.id, access.actor.id)
    if existing is not None:
        for model in (PlanItem, PlanDay):
            for row in db.scalars(select(model).where(model.version_id == existing.id)).all():
                db.delete(row)
        db.flush()
        db.delete(existing)
        db.flush()
    base = latest_published(db, plan.id)
    d = copy_version(
        db, None, plan, number=(base.number + 1) if base else 1, status="draft", author=access.actor,
        author_name=access.actor_label, source="self" if access.is_self else "professional",
        base_number=base.number if base else 0, note=f"Treino pronto: {t.name}.",
    )
    td = templates_data()
    bike = td.get("bike") or {}
    lim = rules.bike_limits(db, ctx)
    bmin, bmax = (lim if lim else (bike.get("min", 20), bike.get("max", 30)))
    bmax = min(bmax, bike.get("max", bmax))
    bmin = min(max(bmin, bike.get("min", bmin)), bmax)
    days, changes = _build_days(db, ctx, t, variants)
    day_rows = version_days(db, d.id)
    for day in days:
        wd = day["dia_semana"] - 1
        day_rows[wd].focus = day["titulo"][:120]
        pos = 0
        for it in day["itens"]:
            item = PlanItem(version_id=d.id, weekday=wd, position=pos, variant_id=it["exercicio_id"])
            _apply_dose(item, _template_item_dose(it))
            db.add(item)
            pos += 1
        if "bike" in variants:
            item = PlanItem(version_id=d.id, weekday=wd, position=pos, variant_id="bike")
            _apply_dose(item, {"duration_min_s": int(bmin) * 60, "duration_max_s": int(bmax) * 60, "warmup_s": int(bike.get("antes_min", 8)) * 60, "block": "cardio", "essential": True, "effort_max": bike.get("esforco_max")})
            db.add(item)
    today = local_today(access.patient.timezone)
    start = monday_of(body.start or today)
    d.program = {"start": start.isoformat(), "semanas": td.get("semanas") or [], "bike": bike, "template": t.slug}
    d.origin_template = f"{t.slug}@{t.version}"
    db.flush()
    audit(db, access.actor, "template_applied", patient_id=access.patient.id, ref_type="plan_version", ref_id=d.id)
    db.commit()
    return {**version_view(db, d, variants), "changes": changes, "check": rules.validate_version(db, ctx, d, variants)}

class ScheduleIn(BaseModel):
    source_item_id: str | None = None
    fill_days: list[int] = Field(default_factory=list, max_length=7)
    moves: dict[str, int] = Field(default_factory=dict)
    strength_days: int | None = Field(None, ge=1, le=7)
    apply: bool = False


@router.post("/draft/schedule")
def schedule_preview(body: ScheduleIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Preview/repair an existing plan through a future published version, never history."""
    access.require("edit_plan")
    draft = _draft(db, access)
    ctx = _ctx(db, access)
    variants = variants_map(db, access.patient.id)
    items = version_items(db, draft.id)
    by_id = {i.id: i for i in items}
    if any(wd < 0 or wd > 6 for wd in [*body.fill_days, *body.moves.values()]):
        raise api_error(422, "INVALID_WEEKDAY", "Escolha dias de segunda a domingo.")
    if any(iid not in by_id for iid in body.moves):
        raise not_found("Item não pertence ao seu rascunho.")
    additions = []
    source = by_id.get(body.source_item_id)
    if body.fill_days:
        if source is None or source.variant_id not in rules.BIKE_IDS:
            raise api_error(422, "BIKE_SOURCE_REQUIRED", "Escolha a bicicleta já cadastrada na ficha.")
        c = ctx.clearances.get(source.variant_id)
        decision = decide(ctx, variants[source.variant_id], source)
        if c is None or not c.daily or not decision.can_start:
            raise api_error(409, "DAILY_GUIDANCE_REQUIRED", "Registre uma orientação vigente de bicicleta diária e resolva as pendências antes de completar a semana.")
        for wd in sorted(set(body.fill_days)):
            # Existing manual entries are retained, including a different bike variant.
            if any(i.weekday == wd and i.variant_id in rules.BIKE_IDS for i in items):
                continue
            additions.append({"weekday": wd, "variant_id": source.variant_id, "source_item_id": source.id})
    strength = [i for i in items if rules.is_strength(i, variants[i.variant_id])]
    strength_moves = [i for i in strength if i.id in body.moves and body.moves[i.id] != i.weekday]
    if strength_moves:
        if body.strength_days is None:
            raise api_error(422, "FREQUENCY_REQUIRED", "Informe a frequência de força orientada, separada da bicicleta.")
        actual = len({body.moves.get(i.id, i.weekday) for i in strength})
        limits = [ctx.clearances.get(i.variant_id) for i in strength]
        if any(c is None or c.status != "active" or c.frequency_per_week is None or
               c.valid_from > ctx.today or (c.valid_until and c.valid_until < ctx.today) for c in limits):
            raise api_error(409, "FREQUENCY_PENDING", "Falta registrar a frequência vigente para os exercícios de força.")
        if actual > body.strength_days or body.strength_days > min(c.frequency_per_week for c in limits):
            raise api_error(422, "FREQUENCY_EXCEEDED", "A distribuição ultrapassa a frequência de força orientada.")
    result = {
        "additions": additions,
        "moves": [{"item_id": iid, "from": by_id[iid].weekday, "to": wd} for iid, wd in body.moves.items() if by_id[iid].weekday != wd],
        "weekly_sets_before": sum(i.sets_max or 0 for i in strength),
        "weekly_sets_after": sum(i.sets_max or 0 for i in strength),
        "days": [{"weekday": wd, "items": [variants[i.variant_id].name for i in items if body.moves.get(i.id, i.weekday) == wd] +
                  [variants[a["variant_id"]].name for a in additions if a["weekday"] == wd]} for wd in range(7)],
    }
    if body.apply:
        for iid, wd in body.moves.items():
            by_id[iid].weekday = wd
        days = version_days(db, draft.id)
        for addition in additions:
            wd = addition["weekday"]
            db.add(PlanItem(version_id=draft.id, weekday=wd, position=100,
                            variant_id=source.variant_id, **{f: getattr(source, f) for f in DOSE_FIELDS}))
            if wd in days and days[wd].focus == "Descanso":
                days[wd].focus = "Bicicleta"
        if body.strength_days is not None:
            draft.program = {**(draft.program or {}), "strength_frequency": body.strength_days}
        audit(db, access.actor, "schedule_draft_adjusted", patient_id=access.patient.id, ref_type="plan_version", ref_id=draft.id,
              added=len(additions), moved=len(result["moves"]))
        db.commit()
    return result
