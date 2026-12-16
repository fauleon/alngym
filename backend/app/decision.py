"""Função de decisão única (doc 02). O mesmo resultado é usado na semana, no
detalhe, no início do exercício e durante a sessão.

Precedência:
 1. Pausa por sintomas de alerta  -> 'hold' (sobrepõe todas as cores)
 2. Restrição pessoal vigente     -> 'red'
 3. Dado insuficiente / vencido / conflito / dose acima / revisão / sintomas /
    equipamento diferente         -> 'yellow' com motivo
 4. Liberação aplicável           -> 'green' com fonte, autor e condições
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from .catalog import REGION_LABELS
from .models import CheckIn, Clearance, ExerciseVariant, GymEquipment, PlanItem, Restriction, Review, SafetyHold
from .security import SPECIALTY_LABEL, Access

URGENT_INSTRUCTION = "Pare o treino e procure um pronto-socorro agora."
WORSE_INSTRUCTION = "Interrompa o exercício e fale com a equipe antes de repeti-lo."

RED_FLAGS: dict[str, str] = {
    "saddle_numbness": "Dormência nova na região entre as pernas (área da sela)",
    "new_weakness": "Perda de força nova ou que está piorando em pernas ou braços",
    "bladder_bowel": "Dificuldade nova para controlar ou esvaziar a bexiga ou o intestino",
    "chest_pain": "Dor no peito, falta de ar desproporcional ou desmaio",
}

BLOCKING_REVIEW_KINDS = {"pain_during", "dose_above"}
PROGRESSION_REVIEW_KINDS = {"next_day_worse"}


def fmt_date(d: date | None) -> str:
    return d.strftime("%d/%m/%Y") if d else ""


@dataclass
class Decision:
    state: str
    reason_code: str
    label: str
    detail: str
    can_start: bool = False
    source: str | None = None
    source_label: str | None = None
    conditions: str | None = None
    valid_until: str | None = None
    restriction_id: str | None = None
    clearance_id: str | None = None
    review_id: str | None = None

    def as_dict(self) -> dict:
        return asdict(self)


def clearance_source_label(c: Clearance) -> str:
    if c.source == "professional_review":
        spec = SPECIALTY_LABEL.get(c.author_specialty or "", "")
        return f"Confirmada por {c.author_name or 'profissional'}" + (f" · {spec}" if spec else "")
    if c.source == "import_guide":
        return "Relatada por você · guia importado"
    label = "Relatada por você"
    if c.author_name:
        label += f" · orientação de {c.author_name}"
    return label


def restriction_source_label(r: Restriction) -> str:
    if r.source == "professional_review":
        spec = SPECIALTY_LABEL.get(r.author_specialty or "", "")
        return f"Definida por {r.author_name or 'profissional'}" + (f" · {spec}" if spec else "")
    if r.source == "import_guide":
        return "Relatada por você · guia importado"
    label = "Relatada por você"
    if r.author_name:
        label += f" · orientação de {r.author_name}"
    return label


def limits_text(c: Clearance) -> str:
    parts = []
    if c.max_sets:
        parts.append(f"até {c.max_sets} {'série' if c.max_sets == 1 else 'séries'}")
    if c.max_reps:
        parts.append(f"até {c.max_reps} repetições")
    if c.max_load_kg is not None:
        parts.append(f"até {float(c.max_load_kg):g} kg")
    if c.max_duration_s:
        parts.append(f"até {c.max_duration_s // 60} min")
    if c.load_note:
        parts.append(c.load_note)
    if c.range_note:
        parts.append(c.range_note)
    return " · ".join(parts)


def dose_exceeds(item: PlanItem, c: Clearance) -> str | None:
    if c.max_sets and item.sets_max and item.sets_max > c.max_sets:
        return "séries"
    if c.max_reps and item.reps_max and item.reps_max > c.max_reps:
        return "repetições"
    if c.max_load_kg is not None and item.load_kg is not None and item.load_kg > c.max_load_kg:
        return "carga"
    if c.max_duration_s and item.duration_max_s and item.duration_max_s > c.max_duration_s:
        return "tempo"
    return None


def restriction_matches(r: Restriction, variant: ExerciseVariant) -> bool:
    if r.target_type == "variant":
        return r.target == variant.id
    if r.target_type == "activity":
        return r.target in (variant.activities or [])
    return False


def region_names(regions) -> str:
    names = [REGION_LABELS.get(r, r) for r in sorted(regions)]
    if len(names) <= 1:
        return "".join(names)
    return ", ".join(names[:-1]) + " e " + names[-1]


class PatientContext:
    """Carrega uma vez por requisição tudo o que a decisão precisa."""

    def __init__(self, db: Session, access: Access, today: date):
        self.db = db
        self.access = access
        self.patient = access.patient
        self.today = today
        pid = self.patient.id

        self.hold: SafetyHold | None = db.scalar(
            select(SafetyHold)
            .where(SafetyHold.patient_id == pid, SafetyHold.status == "active")
            .order_by(SafetyHold.created_at.desc())
        )

        self.restrictions: list[Restriction] = [
            r
            for r in db.scalars(
                select(Restriction).where(Restriction.patient_id == pid, Restriction.status == "active")
            ).all()
            if r.valid_from <= today and (r.valid_until is None or r.valid_until >= today)
        ]

        self.clearances: dict[str, Clearance] = {}
        for c in db.scalars(
            select(Clearance)
            .where(Clearance.patient_id == pid, Clearance.status.in_(("active", "pending")))
            .order_by(Clearance.created_at.asc())
        ).all():
            self.clearances[c.variant_id] = c  # a mais recente prevalece

        self.reviews: dict[str, Review] = {}
        self.progression_reviews: list[Review] = []
        for rv in db.scalars(
            select(Review).where(Review.patient_id == pid, Review.status == "open").order_by(Review.created_at.asc())
        ).all():
            if rv.kind in BLOCKING_REVIEW_KINDS and rv.variant_id:
                self.reviews[rv.variant_id] = rv
            elif rv.kind in PROGRESSION_REVIEW_KINDS:
                self.progression_reviews.append(rv)

        # Sintomas informados hoje (o relato mais recente de cada região vale).
        region_status: dict[str, str] = {}
        for ck in db.scalars(
            select(CheckIn)
            .where(
                CheckIn.patient_id == pid,
                CheckIn.local_date == today,
                CheckIn.moment.in_(("pre_session", "during_session", "anytime")),
            )
            .order_by(CheckIn.created_at.asc())
        ).all():
            for region, info in (ck.regions or {}).items():
                status = (info or {}).get("status")
                if status:
                    region_status[region] = status
        self.region_status = region_status
        self.symptomatic = {r for r, s in region_status.items() if s in ("pior", "novo")}

        self.equipment: dict[str, str] = {}
        if self.patient.current_gym_id:
            for eq in db.scalars(
                select(GymEquipment).where(
                    GymEquipment.patient_id == pid, GymEquipment.gym_id == self.patient.current_gym_id
                )
            ).all():
                if eq.availability:
                    self.equipment[eq.variant_id] = eq.availability

        self.checked_in_today = db.scalar(
            select(CheckIn.id).where(
                CheckIn.patient_id == pid, CheckIn.local_date == today, CheckIn.moment == "pre_session"
            )
        ) is not None

    def progression_blocked(self, session_ids: set[str]) -> bool:
        return any(rv.session_id in session_ids for rv in self.progression_reviews)


def decide(ctx: PatientContext, variant: ExerciseVariant, item: PlanItem | None = None) -> Decision:
    # 1. Pausa por alerta
    if ctx.hold is not None:
        return Decision(
            state="hold",
            reason_code="SAFETY_HOLD",
            label="Pausa por sintomas",
            detail=ctx.hold.instruction,
        )

    # 2. Restrição pessoal vigente
    for r in ctx.restrictions:
        if restriction_matches(r, variant):
            return Decision(
                state="red",
                reason_code="RESTRICTED",
                label=r.label,
                detail=r.reason,
                source=r.source,
                source_label=restriction_source_label(r),
                restriction_id=r.id,
            )

    # 3. Liberação individual
    c = ctx.clearances.get(variant.id)
    if c is None:
        return Decision(
            state="yellow",
            reason_code="CLEARANCE_MISSING",
            label="Falta confirmar a liberação",
            detail="Não há orientação individual vigente para esta variante. "
            "Registre a orientação que você recebeu ou peça revisão à equipe.",
        )
    common = dict(
        source=c.source,
        source_label=clearance_source_label(c),
        conditions=c.conditions,
        valid_until=c.valid_until.isoformat() if c.valid_until else None,
        clearance_id=c.id,
    )
    if c.status == "pending":
        return Decision(
            state="yellow",
            reason_code="CLEARANCE_PENDING",
            label="Condição ainda não comprovada",
            detail=f"{c.conditions or 'Verde se liberado'}. Confirme esta variante com o profissional antes de iniciar.",
            **common,
        )
    if c.valid_from and c.valid_from > ctx.today:
        return Decision(
            state="yellow",
            reason_code="CLEARANCE_NOT_YET",
            label="Liberação ainda não vigente",
            detail=f"A liberação começa a valer em {fmt_date(c.valid_from)}.",
            **common,
        )
    if c.valid_until and c.valid_until < ctx.today:
        return Decision(
            state="yellow",
            reason_code="CLEARANCE_EXPIRED",
            label="Orientação vencida",
            detail=f"A liberação venceu em {fmt_date(c.valid_until)}. Peça uma nova revisão.",
            **common,
        )
    if item is not None:
        exceeded = dose_exceeds(item, c)
        if exceeded:
            return Decision(
                state="yellow",
                reason_code="DOSE_ABOVE_LIMIT",
                label="Dose acima do limite liberado",
                detail=f"O plano pede mais {exceeded} do que a liberação permite ({limits_text(c)}). "
                "Peça revisão antes de aumentar.",
                **common,
            )

    rv = ctx.reviews.get(variant.id)
    if rv is not None:
        return Decision(
            state="yellow",
            reason_code="REVIEW_PENDING",
            label="Aguardando revisão",
            detail=f"{rv.message} {WORSE_INSTRUCTION}",
            review_id=rv.id,
            **common,
        )

    affected = set(variant.regions or []) & ctx.symptomatic
    if affected:
        return Decision(
            state="yellow",
            reason_code="SYMPTOMS_CHANGED",
            label="Sintomas diferentes hoje",
            detail=f"Você relatou piora ou sintoma novo em {region_names(affected)} hoje. "
            "Fale com a equipe antes de fazer este exercício.",
            **common,
        )

    availability = ctx.equipment.get(variant.id)
    if availability == "unavailable":
        return Decision(
            state="yellow",
            reason_code="EQUIPMENT_UNAVAILABLE",
            label="Aparelho indisponível nesta academia",
            detail="Veja as alternativas do seu plano. Só variantes liberadas para você podem ser iniciadas.",
            **common,
        )
    if availability == "different":
        return Decision(
            state="yellow",
            reason_code="EQUIPMENT_DIFFERENT",
            label="Modelo diferente nesta academia",
            detail="Confirme a regulagem antes de iniciar. A liberação vale para a variante, não para qualquer aparelho parecido.",
            **common,
        )

    limits = limits_text(c)
    return Decision(
        state="green",
        reason_code="APPROVED_WITH_LIMITS",
        label=c.conditions or "Liberado nas condições",
        detail=("Liberado nas condições registradas" + (f": {limits}." if limits else ".")),
        can_start=True,
        **common,
    )
