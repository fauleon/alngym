"""Owner-scoped workout library, optimistic edits and dated immutable snapshots."""
from datetime import date, timedelta
import hashlib
import json
from typing import Literal
from fastapi import APIRouter, Depends, Header
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from ..clock import local_today
from ..db import get_db
from ..errors import api_error, not_found
from ..models import PersonalWorkout, WorkoutSchedule, PlanVersion, PlanDay, PlanItem, User, DayOverride
from ..plans import DOSE_FIELDS, ensure_plan, effective_version, version_items, version_days, get_plan, dose_dict
from ..security import Access, get_access, audit
from ..views import variants_map
from .plan import DoseIn2, _apply_dose

router = APIRouter(prefix='/api/p/{pid}', tags=['personal-workouts'])

class WorkoutItemIn(DoseIn2):
    variant_id: str

class WorkoutIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    focuses: list[str] = Field(default_factory=list, max_length=10)
    items: list[WorkoutItemIn] = Field(default_factory=list, max_length=100)
    favorite: bool = False


def view(w):
    return {k: getattr(w, k) for k in ('id', 'name', 'focuses', 'items', 'revision', 'archived', 'favorite', 'import_key')}


def owned(db, access, wid):
    access.need_self()
    w = db.get(PersonalWorkout, wid)
    if w is None or w.patient_id != access.patient.id:
        raise not_found()
    return w


def normalized(body, db, access):
    variants = variants_map(db, access.patient.id)
    items = []
    for raw in body.items:
        if raw.variant_id not in variants:
            raise not_found('Exercício não encontrado.')
        item = PlanItem(variant_id=raw.variant_id)
        _apply_dose(item, raw.model_dump(exclude={'variant_id'}))
        items.append(jsonable_encoder({'variant_id': raw.variant_id, **{k: getattr(item, k) for k in DOSE_FIELDS}}))
    return {'name': body.name.strip(), 'focuses': body.focuses, 'items': items, 'favorite': body.favorite}


def migrate_library(db, access):
    """Copy legacy days once. Never modify the plan or a completed session."""
    plan = get_plan(db, access.patient.id)
    version = effective_version(db, plan.id, local_today(access.patient.timezone)) if plan else None
    if not version:
        return
    items, days = version_items(db, version.id), version_days(db, version.id)
    for wd in range(7):
        key = f'legacy:{plan.id}:{wd}'
        if db.scalar(select(PersonalWorkout.id).where(PersonalWorkout.patient_id == access.patient.id, PersonalWorkout.import_key == key)):
            continue
        selected = [i for i in items if i.weekday == wd]
        if not selected:
            continue
        name = days[wd].focus if wd in days else f'Treino {wd + 1}'
        payload = jsonable_encoder([{'variant_id': i.variant_id, **{f: getattr(i, f) for f in DOSE_FIELDS}} for i in selected])
        try:
            with db.begin_nested():
                db.add(PersonalWorkout(patient_id=access.patient.id, import_key=key, name=name or 'Meu treino', focuses=[name], items=payload))
                db.flush()
        except IntegrityError:
            pass
    db.commit()


@router.get('/workouts')
def list_workouts(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    migrate_library(db, access)
    migrate_default_model(db, access)
    return [view(w) for w in db.scalars(select(PersonalWorkout).where(PersonalWorkout.patient_id == access.patient.id).order_by(PersonalWorkout.created_at)).all()]


@router.post('/workouts', status_code=201)
def create_workout(body: WorkoutIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    w = PersonalWorkout(patient_id=access.patient.id, **normalized(body, db, access))
    db.add(w); db.flush()
    audit(db, access.actor, 'personal_workout_created', patient_id=access.patient.id, ref_type='personal_workout', ref_id=w.id)
    db.commit()
    return view(w)


@router.get('/workouts/{wid}')
def read_workout(wid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    return view(owned(db, access, wid))


@router.patch('/workouts/{wid}')
def edit_workout(wid: str, body: WorkoutIn, if_match: str | None = Header(None), access: Access = Depends(get_access), db: Session = Depends(get_db)):
    w = owned(db, access, wid)
    if if_match is None:
        raise api_error(428, 'REVISION_REQUIRED', 'Envie a revisão da ficha.')
    if if_match.strip('"') != str(w.revision):
        raise api_error(412, 'REVISION_CONFLICT', 'A ficha mudou em outro aparelho. Seu rascunho foi preservado.', current=view(w))
    values = normalized(body, db, access)
    result = db.execute(update(PersonalWorkout).where(PersonalWorkout.id == wid, PersonalWorkout.revision == w.revision).values(**values, revision=w.revision + 1))
    if result.rowcount != 1:
        db.rollback(); db.refresh(w)
        raise api_error(412, 'REVISION_CONFLICT', 'Revise as duas versões antes de salvar.', current=view(w))
    audit(db, access.actor, 'personal_workout_updated', patient_id=access.patient.id, ref_type='personal_workout', ref_id=wid)
    db.commit(); db.refresh(w)
    return view(w)


@router.post('/workouts/{wid}/duplicate', status_code=201)
def duplicate(wid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    original = owned(db, access, wid)
    w = PersonalWorkout(patient_id=access.patient.id, name=(original.name + ' (cópia)')[:120], focuses=original.focuses, items=original.items)
    db.add(w); db.commit()
    return view(w)


@router.post('/workouts/{wid}/archive')
def archive(wid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    w = owned(db, access, wid)
    db.execute(update(PersonalWorkout).where(PersonalWorkout.id == wid).values(archived=True, revision=PersonalWorkout.revision + 1))
    db.commit(); db.refresh(w)
    return view(w)


@router.post('/workouts/{wid}/restore')
def restore(wid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    w = owned(db, access, wid)
    db.execute(update(PersonalWorkout).where(PersonalWorkout.id == wid).values(archived=False, revision=PersonalWorkout.revision + 1))
    db.commit(); db.refresh(w)
    return view(w)


def scheduled_version(db, patient_id, on, fallback):
    rows = db.scalars(select(WorkoutSchedule).where(WorkoutSchedule.patient_id == patient_id, WorkoutSchedule.local_date <= on).order_by(WorkoutSchedule.created_at.desc())).all()
    exact = next((r for r in rows if not r.recurring and r.local_date == on), None)
    recurring = next((r for r in rows if r.recurring and r.local_date.weekday() == on.weekday()), None)
    chosen = exact or recurring
    return db.get(PlanVersion, chosen.version_id) if chosen else fallback


class ScheduleWorkoutIn(BaseModel):
    workout_id: str
    revision: int
    operation_id: str = Field(min_length=8, max_length=64)
    scope: Literal['date', 'future'] = 'date'
    intent: Literal['add', 'replace']


@router.put('/schedule/{on}')
def schedule_workout(on: date, body: ScheduleWorkoutIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    return _schedule_workout(on, body, access, db)


def _schedule_workout(on, body, access, db, commit=True):
    # Serialize scheduling for one owner, including idempotent retries.
    db.execute(select(User.id).where(User.id == access.patient.id).with_for_update())
    w = owned(db, access, body.workout_id)
    fingerprint = hashlib.sha256(json.dumps({'date': on.isoformat(), **body.model_dump()}, sort_keys=True).encode()).hexdigest()
    previous = db.scalar(select(WorkoutSchedule).where(WorkoutSchedule.patient_id == access.patient.id, WorkoutSchedule.operation_id == body.operation_id))
    if previous:
        if previous.request_hash != fingerprint:
            raise api_error(409, 'OPERATION_REUSED', 'Operation already used with different data.')
        return {'id': previous.id, 'date': previous.local_date, 'version_id': previous.version_id}
    if on < local_today(access.patient.timezone):
        raise api_error(422, 'PAST_DATE', 'Escolha hoje ou uma data futura. O histórico não será alterado.')
    if w.archived or w.revision != body.revision:
        raise api_error(412, 'REVISION_CONFLICT', 'Atualize a ficha antes de agendar.', current=view(w))
    plan = ensure_plan(db, access.patient)
    existing = scheduled_version(db, access.patient.id, on, effective_version(db, plan.id, on))
    v = PlanVersion(plan_id=plan.id, number=w.revision, status='scheduled', effective_from=on,
                    author_id=access.actor.id, author_name=access.actor.display_name, source='personal_workout')
    db.add(v); db.flush()
    wd = on.weekday()
    db.add(PlanDay(version_id=v.id, weekday=wd, focus=w.name))
    data = []
    if existing and body.intent == 'add':
        data = [{'variant_id': i.variant_id, **{f: getattr(i, f) for f in DOSE_FIELDS}} for i in version_items(db, existing.id) if i.weekday == wd]
    # Bicycle is one daily segment target, not repeated for every added strength block.
    bikes = {'bike', 'bike-estacionaria', 'bike-reclinada'}
    for item in w.items:
        if item['variant_id'] in bikes and any(i['variant_id'] in bikes for i in data):
            continue
        data.append(item)
    for pos, raw in enumerate(data):
        it = PlanItem(version_id=v.id, weekday=wd, position=pos, variant_id=raw['variant_id'])
        _apply_dose(it, {k: val for k, val in raw.items() if k in DOSE_FIELDS})
        db.add(it)
    row = WorkoutSchedule(patient_id=access.patient.id, operation_id=body.operation_id, request_hash=fingerprint, local_date=on, recurring=body.scope == 'future', version_id=v.id)
    db.add(row); db.flush()
    audit(db, access.actor, 'workout_scheduled', patient_id=access.patient.id, ref_type='workout_schedule', ref_id=row.id)
    if commit:
        db.commit()
    return {'id': row.id, 'date': on, 'version_id': v.id}

class ModelIn(BaseModel):
    start: date | None = None
    schedule: bool = False
    report_guidance: bool = False


@router.post('/workout-models/retorno-v2', status_code=201)
def use_return_model(body: ModelIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    from ..return_model import ensure_model
    from ..config import settings
    from ..models import Clearance
    from .clinical import _make_clearance, _supersede
    access.need_self()
    today = local_today(access.patient.timezone)
    start = body.start or today
    if start < today:
        raise api_error(422, 'PAST_DATE', 'Escolha uma data futura para o modelo.')
    rows = ensure_model(db, access)
    # The supplied medical history belongs only to the named owner, not new accounts.
    if body.report_guidance:
        if access.patient.username != settings.owner_username.lower():
            raise api_error(403, 'PERSONAL_CONTEXT', 'Registre sua própria orientação; este relato pertence ao titular do modelo.')
        for vid in {i['variant_id'] for w in rows for i in w.items}:
            existing = db.scalar(select(Clearance).where(Clearance.patient_id == access.patient.id, Clearance.variant_id == vid, Clearance.status == 'active'))
            if existing and existing.source != 'import_guide':
                continue
            _supersede(db, access.patient.id, vid)
            db.add(_make_clearance(access, vid, {
                'conditions': 'Trabalho leve de superiores, inferiores e bicicleta, conforme orientação médica relatada. Ajustar apoio, amplitude e tolerância; sem carga alta ou torção.',
                'author_name': 'Orientação médica relatada', 'precautions': vid != 'bike-estacionaria',
                'max_sets': 2, 'max_duration_min': 30 if vid == 'bike-estacionaria' else None,
                'daily': vid == 'bike-estacionaria', 'scope': {'group': 'Relato pessoal v2', 'variants': [vid]},
            }, today))
    db.flush()
    if body.schedule:
        for wd, w in enumerate(rows):
            on = start + timedelta(days=(wd - start.weekday()) % 7)
            _schedule_workout(on, ScheduleWorkoutIn(workout_id=w.id, revision=w.revision,
                operation_id=f'retorno-v2-{start.isoformat()}-{wd}', scope='future', intent='replace'), access, db, commit=False)
    db.commit()
    return [view(w) for w in rows]


def migrate_default_model(db, access):
    """Only untouched named-owner seed gets the v2 future agenda automatically."""
    from ..config import settings
    if access.patient.username != settings.owner_username.lower():
        return
    plan = get_plan(db, access.patient.id)
    version = effective_version(db, plan.id, local_today(access.patient.timezone)) if plan else None
    if not version or version.number != 1 or version.source != 'import_guide':
        return
    if db.scalar(select(PlanVersion.id).where(PlanVersion.plan_id == plan.id, PlanVersion.status == 'published', PlanVersion.number > 1)):
        return
    if db.scalar(select(DayOverride.id).where(DayOverride.patient_id == access.patient.id)):
        return
    if db.scalar(select(WorkoutSchedule.id).where(WorkoutSchedule.patient_id == access.patient.id)):
        return
    if db.scalar(select(PlanVersion.id).where(PlanVersion.plan_id == plan.id, PlanVersion.status == 'draft')):
        return
    today = local_today(access.patient.timezone)
    start = today + timedelta(days=7-today.weekday())
    use_return_model(ModelIn(start=start, schedule=True, report_guidance=True), access, db)
