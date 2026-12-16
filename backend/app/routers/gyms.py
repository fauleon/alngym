from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..clock import local_today, utcnow
from ..db import get_db
from ..errors import api_error, not_found
from ..models import Gym, GymEquipment, GymVisit, Media, ReferenceLink
from ..security import Access, audit, get_access
from ..views import variants_map

router = APIRouter(prefix="/api/p/{pid}", tags=["gyms"])

WELLHUB_PLANS = ["Starter", "Basic", "Silver", "Silver+", "Gold", "Gold+", "Platinum", "Diamond", "Diamond+"]


def gym_dict(g: Gym, stats: dict | None = None) -> dict:
    return {
        "id": g.id,
        "name": g.name,
        "address": g.address,
        "city": g.city,
        "lat": g.lat,
        "lng": g.lng,
        "phone": g.phone,
        "website": g.website,
        "hours": g.hours,
        "source": g.source,
        "osm_ref": g.osm_ref,
        "wellhub": g.wellhub,
        "wellhub_tier": g.wellhub_tier,
        "notes": g.notes,
        "favorite": g.favorite,
        "archived": g.archived,
        "created_at": g.created_at,
        "stats": stats or {},
    }


def _month_bounds(month: str | None, today: date) -> tuple[date, date]:
    if month:
        try:
            y, mth = (int(x) for x in month.split("-"))
            start = date(y, mth, 1)
        except ValueError as exc:
            raise api_error(422, "INVALID_MONTH", "Use o formato AAAA-MM.") from exc
    else:
        start = today.replace(day=1)
    nxt = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
    return start, nxt - timedelta(days=1)


def _own_gym(db: Session, access: Access, gid: str) -> Gym:
    g = db.get(Gym, gid)
    if g is None or g.patient_id != access.patient.id:
        raise not_found("Academia não encontrada.")
    return g


@router.get("/gyms")
def list_gyms(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    pid = access.patient.id
    today = local_today(access.patient.timezone)
    start, end = _month_bounds(None, today)
    gyms = db.scalars(select(Gym).where(Gym.patient_id == pid, Gym.archived.is_(False)).order_by(Gym.favorite.desc(), Gym.name)).all()
    visits = db.scalars(select(GymVisit).where(GymVisit.patient_id == pid)).all()
    month_counts = Counter(v.gym_id for v in visits if start <= v.local_date <= end)
    total_counts = Counter(v.gym_id for v in visits)
    last_visit: dict[str, date] = {}
    for v in visits:
        if v.gym_id not in last_visit or v.local_date > last_visit[v.gym_id]:
            last_visit[v.gym_id] = v.local_date
    return {
        "current_gym_id": access.patient.current_gym_id,
        "gyms": [
            gym_dict(g, {"month": month_counts.get(g.id, 0), "total": total_counts.get(g.id, 0), "last_visit": last_visit.get(g.id)})
            for g in gyms
        ],
    }


class GymIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    address: str | None = Field(None, max_length=255)
    city: str | None = Field(None, max_length=120)
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    phone: str | None = Field(None, max_length=40)
    website: str | None = Field(None, max_length=255)
    hours: str | None = Field(None, max_length=1000)
    source: Literal["manual", "osm"] = "manual"
    osm_ref: str | None = Field(None, max_length=40)
    wellhub: bool = False
    wellhub_tier: str | None = Field(None, max_length=40)
    notes: str | None = Field(None, max_length=2000)
    favorite: bool = False


@router.post("/gyms")
def create_gym(body: GymIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    pid = access.patient.id
    if body.osm_ref:
        dup = db.scalar(select(Gym).where(Gym.patient_id == pid, Gym.osm_ref == body.osm_ref, Gym.archived.is_(False)))
        if dup is not None:
            return gym_dict(dup)
    g = Gym(patient_id=pid, **body.model_dump())
    db.add(g)
    db.flush()
    if not access.patient.current_gym_id:
        access.patient.current_gym_id = g.id
    db.commit()
    return gym_dict(g)


class GymPatch(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=160)
    address: str | None = Field(None, max_length=255)
    city: str | None = Field(None, max_length=120)
    phone: str | None = Field(None, max_length=40)
    website: str | None = Field(None, max_length=255)
    hours: str | None = Field(None, max_length=1000)
    wellhub: bool | None = None
    wellhub_tier: str | None = Field(None, max_length=40)
    notes: str | None = Field(None, max_length=2000)
    favorite: bool | None = None


@router.patch("/gyms/{gid}")
def update_gym(gid: str, body: GymPatch, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    g = _own_gym(db, access, gid)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(g, k, v)
    db.commit()
    return gym_dict(g)


@router.delete("/gyms/{gid}")
def archive_gym(gid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    g = _own_gym(db, access, gid)
    g.archived = True
    if access.patient.current_gym_id == g.id:
        access.patient.current_gym_id = None
    db.commit()
    return {"ok": True}


@router.get("/gyms/{gid}")
def gym_detail(gid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    g = _own_gym(db, access, gid)
    variants = variants_map(db, access.patient.id)
    equipment = db.scalars(select(GymEquipment).where(GymEquipment.gym_id == g.id)).all()
    visits = db.scalars(select(GymVisit).where(GymVisit.gym_id == g.id).order_by(GymVisit.visited_at.desc()).limit(30)).all()
    return {
        **gym_dict(g),
        "is_current": access.patient.current_gym_id == g.id,
        "equipment": [
            {
                "variant_id": e.variant_id,
                "variant_name": variants[e.variant_id].name if e.variant_id in variants else e.variant_id,
                "figure": variants[e.variant_id].figure if e.variant_id in variants else None,
                "availability": e.availability,
                "model": e.model,
                "settings": e.settings or [],
                "notes": e.notes,
            }
            for e in equipment
        ],
        "visits": [{"id": v.id, "local_date": v.local_date, "via": v.via, "session_id": v.session_id, "note": v.note} for v in visits],
    }


class CurrentGymIn(BaseModel):
    gym_id: str | None = None


@router.put("/current-gym")
def set_current_gym(body: CurrentGymIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    if body.gym_id:
        _own_gym(db, access, body.gym_id)
    access.patient.current_gym_id = body.gym_id
    db.commit()
    return {"current_gym_id": body.gym_id}


class SettingIn(BaseModel):
    label: str = Field(min_length=1, max_length=40)
    value: str = Field(min_length=1, max_length=40)


class EquipmentIn(BaseModel):
    gym_id: str | None = None
    availability: Literal["available", "unavailable", "different"] | None = None
    model: str | None = Field(None, max_length=120)
    settings: list[SettingIn] | None = None
    notes: str | None = Field(None, max_length=1000)


@router.put("/equipment/{variant_id}")
def upsert_equipment(variant_id: str, body: EquipmentIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    pid = access.patient.id
    if variant_id not in variants_map(db, pid):
        raise not_found("Exercício não encontrado.")
    if body.gym_id:
        _own_gym(db, access, body.gym_id)
    q = select(GymEquipment).where(GymEquipment.patient_id == pid, GymEquipment.variant_id == variant_id)
    q = q.where(GymEquipment.gym_id == body.gym_id) if body.gym_id else q.where(GymEquipment.gym_id.is_(None))
    eq = db.scalar(q)
    if eq is None:
        eq = GymEquipment(patient_id=pid, gym_id=body.gym_id, variant_id=variant_id)
        db.add(eq)
    data = body.model_dump(exclude_unset=True)
    if "availability" in data:
        eq.availability = data["availability"]
    if "model" in data:
        eq.model = data["model"]
    if "settings" in data and data["settings"] is not None:
        eq.settings = [{"label": s["label"].strip(), "value": s["value"].strip()} for s in data["settings"]]
    if "notes" in data:
        eq.notes = data["notes"]
    eq.updated_at = utcnow()
    db.commit()
    return {"ok": True, "variant_id": variant_id, "gym_id": body.gym_id, "availability": eq.availability, "settings": eq.settings}


# ---------------------------------------------------------------- visitas


class VisitIn(BaseModel):
    client_uuid: str = Field(min_length=8, max_length=64)
    gym_id: str
    via: Literal["app", "wellhub", "mensalidade", "avulso"] = "app"
    local_date: date | None = None
    note: str | None = Field(None, max_length=500)


@router.post("/visits")
def create_visit(body: VisitIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    dup = db.scalar(select(GymVisit).where(GymVisit.client_uuid == body.client_uuid))
    if dup is not None:
        if dup.patient_id != access.patient.id:
            raise api_error(409, "IDEMPOTENCY_CONFLICT", "Registro duplicado.")
        return {"id": dup.id, "local_date": dup.local_date, "via": dup.via, "gym_id": dup.gym_id}
    _own_gym(db, access, body.gym_id)
    today = local_today(access.patient.timezone)
    d = body.local_date or today
    if d > today:
        raise api_error(422, "INVALID_DATE", "A visita não pode estar no futuro.")
    v = GymVisit(patient_id=access.patient.id, gym_id=body.gym_id, via=body.via, local_date=d, note=body.note, client_uuid=body.client_uuid)
    db.add(v)
    db.commit()
    return {"id": v.id, "local_date": v.local_date, "via": v.via, "gym_id": v.gym_id}


@router.get("/visits")
def list_visits(month: str | None = None, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    today = local_today(access.patient.timezone)
    start, end = _month_bounds(month, today)
    rows = db.scalars(
        select(GymVisit)
        .where(GymVisit.patient_id == access.patient.id, GymVisit.local_date >= start, GymVisit.local_date <= end)
        .order_by(GymVisit.local_date.desc())
    ).all()
    gyms = {g.id: g for g in db.scalars(select(Gym).where(Gym.patient_id == access.patient.id)).all()}
    by_day: dict[str, list] = defaultdict(list)
    for v in rows:
        by_day[v.local_date.isoformat()].append(v.gym_id)
    return {
        "month": start.strftime("%Y-%m"),
        "start": start,
        "end": end,
        "visits": [
            {"id": v.id, "local_date": v.local_date, "via": v.via, "gym_id": v.gym_id, "gym_name": gyms[v.gym_id].name if v.gym_id in gyms else "?", "session_id": v.session_id, "note": v.note}
            for v in rows
        ],
        "days": by_day,
        "per_gym": [{"gym_id": gid, "name": gyms[gid].name if gid in gyms else "?", "count": n} for gid, n in Counter(v.gym_id for v in rows).most_common()],
        "total": len(rows),
        "active_days": len(by_day),
    }


@router.delete("/visits/{vid}")
def delete_visit(vid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    v = db.get(GymVisit, vid)
    if v is None or v.patient_id != access.patient.id:
        raise not_found()
    db.delete(v)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- Wellhub (opcional)


class WellhubIn(BaseModel):
    enabled: bool
    plan: str | None = Field(None, max_length=40)
    monthly_price: float | None = Field(None, ge=0, le=10000)
    billing_day: int | None = Field(None, ge=1, le=31)
    company_paid: bool | None = None
    member_since: date | None = None
    notes: str | None = Field(None, max_length=1000)


def _wellhub_stats(db: Session, access: Access, cfg: dict) -> dict:
    today = local_today(access.patient.timezone)
    months = []
    cursor = today.replace(day=1)
    for _ in range(6):
        start, end = _month_bounds(cursor.strftime("%Y-%m"), today)
        rows = db.scalars(
            select(GymVisit).where(
                GymVisit.patient_id == access.patient.id, GymVisit.local_date >= start, GymVisit.local_date <= end
            )
        ).all()
        wh = [v for v in rows if v.via == "wellhub"]
        price = cfg.get("monthly_price")
        months.append(
            {
                "month": start.strftime("%Y-%m"),
                "visits": len(wh),
                "all_visits": len(rows),
                "gyms": len({v.gym_id for v in wh}),
                "cost_per_visit": round(price / len(wh), 2) if price and wh else None,
            }
        )
        cursor = (start - timedelta(days=1)).replace(day=1)
    return {"months": months, "current": months[0]}


@router.get("/wellhub")
def get_wellhub(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    cfg = dict(access.patient.wellhub or {})
    return {
        "settings": {"enabled": bool(cfg.get("enabled")), **{k: cfg.get(k) for k in ("plan", "monthly_price", "billing_day", "company_paid", "member_since", "notes")}},
        "plans": WELLHUB_PLANS,
        "stats": _wellhub_stats(db, access, cfg) if cfg.get("enabled") else None,
        "integration": {
            "mode": "manual",
            "note": "A Wellhub oferece APIs apenas para academias parceiras (validação de check-in). "
            "Por isso o app registra seu plano e suas visitas; o check-in oficial continua no app da Wellhub.",
            "app_store_url": "https://apps.apple.com/br/app/wellhub-gympass/id703761434",
            "website_url": "https://wellhub.com/pt-br/",
        },
    }


@router.put("/wellhub")
def put_wellhub(body: WellhubIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    data = body.model_dump()
    if data.get("member_since"):
        data["member_since"] = data["member_since"].isoformat()
    access.patient.wellhub = data
    audit(db, access.actor, "wellhub_updated", patient_id=access.patient.id, enabled=body.enabled)
    db.commit()
    return get_wellhub(access, db)


# ---------------------------------------------------------------- fotos e links


ALLOWED_IMAGES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 3 * 1024 * 1024


def _sniff(data: bytes) -> str | None:
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@router.post("/media")
async def upload_media(
    file: UploadFile = File(...),
    variant_id: str | None = Form(None),
    gym_id: str | None = Form(None),
    access: Access = Depends(get_access),
    db: Session = Depends(get_db),
):
    access.require("manage_gyms")
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise api_error(413, "TOO_LARGE", "Imagem muito grande (máx. 3 MB).")
    ctype = _sniff(data)
    if ctype not in ALLOWED_IMAGES:
        raise api_error(415, "UNSUPPORTED", "Envie uma foto JPEG, PNG ou WebP.")
    if variant_id and variant_id not in variants_map(db, access.patient.id):
        raise not_found("Exercício não encontrado.")
    if gym_id:
        _own_gym(db, access, gym_id)
    mm = Media(owner_id=access.patient.id, kind="equipment_photo", variant_id=variant_id, gym_id=gym_id, content_type=ctype, data=data, size=len(data))
    db.add(mm)
    db.commit()
    return {"id": mm.id, "variant_id": variant_id, "gym_id": gym_id}


@router.get("/media/{mid}")
def get_media(mid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    mm = db.get(Media, mid)
    if mm is None or mm.owner_id != access.patient.id:
        raise not_found()
    return Response(content=mm.data, media_type=mm.content_type, headers={"Cache-Control": "private, max-age=3600"})


@router.delete("/media/{mid}")
def delete_media(mid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    mm = db.get(Media, mid)
    if mm is None or mm.owner_id != access.patient.id:
        raise not_found()
    db.delete(mm)
    db.commit()
    return {"ok": True}


class LinkIn(BaseModel):
    variant_id: str
    url: str = Field(min_length=10, max_length=500)
    title: str = Field(min_length=2, max_length=160)


@router.post("/links")
def add_link(body: LinkIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    if not body.url.lower().startswith("https://"):
        raise api_error(422, "INVALID_URL", "Use um endereço que comece com https://")
    if body.variant_id not in variants_map(db, access.patient.id):
        raise not_found("Exercício não encontrado.")
    lk = ReferenceLink(patient_id=access.patient.id, variant_id=body.variant_id, url=body.url.strip(), title=body.title.strip())
    db.add(lk)
    db.commit()
    return {"id": lk.id, "url": lk.url, "title": lk.title}


@router.delete("/links/{lid}")
def delete_link(lid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_gyms")
    lk = db.get(ReferenceLink, lid)
    if lk is None or lk.patient_id != access.patient.id:
        raise not_found()
    db.delete(lk)
    db.commit()
    return {"ok": True}
