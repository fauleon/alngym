"""Catálogo com semáforo, treinos prontos e regras da ficha (arquivos 01 a 04).

Datas fixas: quarta 16/12/2026, semana 1 do programa que começa na segunda 14/12.
Dados fictícios; nenhum dado real de aluno.
"""
from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app import db as dbmod
from app.clock import set_now
from app.main import create_app
from app.models import AuditEvent, DayOverride, ExerciseVariant, WorkoutTemplate
from app.security import limiter
from app.semaforo import sync_semaforo

H = {"X-ALN-CSRF": "1"}
WEDNESDAY = datetime(2026, 12, 16, 13, 0, tzinfo=timezone.utc)  # quarta 10:00 em São Paulo
NEW_PASSWORD = "Treino-Coluna-2026!"
PROFILE = {
    "conditions": ["lombar_pos_cirurgia_endoscopica_6_a_12_meses", "hernia_ou_protrusao_lombar", "dor_anterior_nos_dois_joelhos"],
    "knee_ligament": "tendao",
    "kneeling_pain": False,
    "phase": 1,
}


def uid() -> str:
    return uuid.uuid4().hex


@pytest.fixture
def app():
    set_now(WEDNESDAY)
    limiter.reset()
    a = create_app("sqlite://")
    with TestClient(a):
        yield a
    set_now(None)


@pytest.fixture
def c(app):
    cl = TestClient(app)
    r = cl.post("/api/auth/login", json={"username": "auleon.aln", "password": "mudar123"}, headers=H)
    assert r.status_code == 200, r.text
    r = cl.post("/api/auth/change-password", json={"current_password": "mudar123", "new_password": NEW_PASSWORD}, headers=H)
    assert r.status_code == 200, r.text
    return cl


def checkin(c, **kw):
    body = {"client_uuid": uid(), "moment": "pre_session", "regions": {"lombar": {"status": "habitual", "pain": 2}, "joelho": {"status": "habitual", "pain": 2}}, "red_flags_none": True, "leg_symptoms": "nao"}
    body.update(kw)
    r = c.post("/api/p/me/checkins", json=body, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def apply_template(c, slug="coluna-joelhos-6d", profile=True):
    if profile:
        r = c.put("/api/p/me/clinical-profile", json=PROFILE, headers=H)
        assert r.status_code == 200, r.text
    r = c.post(f"/api/p/me/plan/templates/{slug}/use", json={}, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def publish(c, confirm=True, when="2026-12-16"):
    return c.post("/api/p/me/plan/draft/publish", json={"effective_from": when, "confirm_warnings": confirm}, headers=H)


def day_items(draft, wd):
    return next(d for d in draft["days"] if d["weekday"] == wd)["items"]


# ---------------------------------------------------------------- importação


def test_import_catalog_idempotent(app):
    with dbmod.SessionLocal() as db:
        n = db.query(ExerciseVariant).filter(ExerciseVariant.base_color.isnot(None)).count()
        t = db.query(WorkoutTemplate).count()
        sync_semaforo(db)
        sync_semaforo(db)
        db.commit()
        assert db.query(ExerciseVariant).filter(ExerciseVariant.base_color.isnot(None)).count() == n == 77
        assert db.query(WorkoutTemplate).count() == t == 3
        colors = {c: db.query(ExerciseVariant).filter(ExerciseVariant.base_color == c).count() for c in ("verde", "amarelo", "vermelho")}
        assert colors == {"verde": 26, "amarelo": 29, "vermelho": 22}


# ---------------------------------------------------------------- treinos prontos


def test_template_needs_profile(c):
    r = c.post("/api/p/me/plan/templates/coluna-joelhos-6d/use", json={}, headers=H)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "MODELO_FORA_DO_PERFIL"
    lst = c.get("/api/p/me/plan/templates").json()["templates"]
    assert {t["slug"] for t in lst} == {"coluna-joelhos-6d", "coluna-joelhos-5d", "coluna-joelhos-casa"}
    assert all(t["fit_text"] == "Não indicado para o seu perfil" for t in lst)


def test_template_6d_every_day_has_strength_and_bike(c):
    """INV-04: cada dia de treino tem força e bicicleta. Entrega 0: deixa de ser só bicicleta."""
    draft = apply_template(c)
    assert draft["program"]["start"] == "2026-12-14"
    for wd in range(6):
        items = day_items(draft, wd)
        assert any(i["dose"]["block"] == "forca" for i in items), wd
        assert any(i["variant"]["id"] == "bike" for i in items), wd
    assert day_items(draft, 6) == []
    check = c.post("/api/p/me/plan/draft/check", headers=H).json()
    assert check["pode_publicar"], check["erros"]
    r = publish(c, confirm=False)
    if check["precisa_confirmar"]:
        assert r.status_code == 409 and r.json()["detail"]["code"] == "CONFIRMAR_AVISOS"
        r = publish(c)
    assert r.status_code == 200, r.text
    # Feriados de 25/12 e 01/01 (sextas): em casa, e Pernas B no sábado.
    kinds = {f["date"]: f["kind"] for f in r.json()["feriados"]}
    assert kinds == {"2026-12-25": "home", "2026-12-26": "swap_in", "2027-01-01": "home", "2027-01-02": "swap_in"}


def test_template_5d_derived(c):
    draft = apply_template(c, "coluna-joelhos-5d")
    assert day_items(draft, 5) == []
    thu = [i["variant"]["id"] for i in day_items(draft, 3)]
    assert thu[:2] == ["supino_maquina", "remada_peito_apoiado"]
    assert "pallof_press" not in thu and "rotacao_externa" not in thu


def test_template_swaps_red_item(c):
    """D4: dor ao ajoelhar deixa bird dog vermelho; a cópia troca pelo 1º substituto permitido."""
    c.put("/api/p/me/clinical-profile", json={**PROFILE, "kneeling_pain": True}, headers=H)
    draft = apply_template(c, profile=False)
    ids = {i["variant"]["id"] for d in draft["days"] for i in d["items"]}
    assert "bird_dog" not in ids and "prancha_lateral_joelhos" not in ids
    # O substituto entra na ficha, mesmo com orientação ainda pendente (doc 04 §5.2).
    assert all(ch["para"] for ch in draft["changes"]), draft["changes"]


# ---------------------------------------------------------------- editor: INV-01, 05, 06, 07


def test_red_items_editable_but_execution_blocked(c):
    apply_template(c)
    for vid in ('agachamento_barra', 'esteira'):
        r = c.post('/api/p/me/plan/draft/items', json={'weekday': 0, 'variant_id': vid}, headers=H)
        assert r.status_code == 200, r.text
        detail = c.get('/api/p/me/variants/' + vid).json()
        assert detail['decision']['state'] == 'red'
        assert not detail['decision']['can_start']


def test_bike_limit_and_effort(c):
    draft = apply_template(c)
    bike = next(i for i in day_items(draft, 0) if i["variant"]["id"] == "bike")
    c.post("/api/p/me/limits", json={"kind": "bike_max", "value": 30}, headers=H)
    r = c.patch(f"/api/p/me/plan/draft/items/{bike['id']}", json={"duration_min_s": 3600, "duration_max_s": 3600}, headers=H)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "BIKE_FORA_DO_LIMITE"
    assert "30 min" in r.json()["detail"]["message"]
    supino = next(i for i in day_items(draft, 0) if i["variant"]["id"] == "supino_maquina")
    r = c.patch(f"/api/p/me/plan/draft/items/{supino['id']}", json={"effort_max": 9}, headers=H)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "LIMITE_ACIMA_DO_PERMITIDO"


def test_bike_only_day_is_valid(c):
    """v1.1: dia só com bicicleta é válido (força fica nos dias escolhidos)."""
    draft = apply_template(c)
    items = day_items(draft, 0)
    for i in items:
        if i["variant"]["id"] != "bike":
            assert c.delete(f"/api/p/me/plan/draft/items/{i['id']}", headers=H).status_code == 200
    check = c.post("/api/p/me/plan/draft/check", headers=H).json()
    assert check["pode_publicar"], check["erros"]
    assert not any(a["codigo"] == "SEM_BLOCO_DE_COLUNA" and a["dia"] == 0 for a in check["avisos"])


def test_publish_creates_new_version_and_undo(c):
    """INV-08: publicar cria versão; desfazer publica de novo a anterior."""
    before = c.get("/api/p/me/plan").json()["latest_number"]
    apply_template(c)
    assert publish(c).status_code == 200
    assert c.get("/api/p/me/plan").json()["latest_number"] == before + 1
    r = c.post("/api/p/me/plan/undo", headers=H)
    assert r.status_code == 200, r.text
    assert r.json()["number"] == before + 2


# ---------------------------------------------------------------- dia: modo, sessão, ajustes


def guidance(c, variant_ids, group="Musculação leve", precautions=False, daily=False, frequency=None, conditions="Carga leve, sem dor."):
    r = c.post("/api/p/me/guidance", json={
        "group": group, "variant_ids": variant_ids, "conditions": conditions, "author_name": "Fisioterapeuta",
        "precautions": precautions, "daily": daily, "frequency_per_week": frequency, "attest": True,
    }, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def template_ids(c):
    t = c.get("/api/p/me/plan/templates/coluna-joelhos-6d").json()
    ids = {i["variant"]["id"] for d in t["day_list"] for i in d["items"]}
    home = c.get("/api/p/me/plan/templates/coluna-joelhos-casa").json()
    ids |= {i["variant"]["id"] for d in home["day_list"] for i in d["items"]}
    return ids


def published(c, with_guidance=True):
    apply_template(c)
    assert publish(c).status_code == 200
    if with_guidance:
        # v1.1: a cor do catálogo não libera; o aluno registra a orientação recebida, com escopo explícito.
        ids = sorted(template_ids(c) - {"bike"})
        guidance(c, ids)
        guidance(c, ["bike"], group="Bicicleta", daily=True)


def test_today_has_strength_and_week1_caps(c):
    published(c)
    checkin(c)
    week = c.get("/api/p/me/week").json()
    assert week["program"]["week"] == 1 and week["program"]["sets_max"] == 2
    today = next(d for d in week["days"] if d["is_today"])
    assert today["focus"].startswith("Pernas A")
    assert any(i["decision"]["can_start"] and i["dose"]["block"] == "forca" for i in today["items"])
    assert week["missed_text"] == "Segunda e terça já passaram, tudo bem. Hoje é Pernas A (quadril e parte de trás da coxa)."
    r = c.post("/api/p/me/sessions", json={"client_key": uid()}, headers=H)
    assert r.status_code == 200, r.text
    s = r.json()
    for it in s["items"]:
        t = it["target"]
        if t["kind"] == "duration":
            assert t["duration_max_s"] <= 20 * 60
        elif t.get("sets_max"):
            assert t["sets_max"] <= 2
        assert t.get("effort_max") is None or t["effort_max"] <= 5


def test_a23_precaution_needs_adjustment_then_starts_yellow(c):
    """A23: amarelo com cuidado só inicia depois de registrar o ajuste; a cor continua amarela."""
    published(c, with_guidance=False)
    g = guidance(c, ["leg_press_curto"], group="Pernas", precautions=True, conditions="Joelho até 50 graus, encosto apoiado.")
    guidance(c, ["ponte_gluteo", "bike"][:1])
    checkin(c)
    week = c.get("/api/p/me/week").json()
    today = next(d for d in week["days"] if d["is_today"])
    lp = next(i for i in today["items"] if i["variant"]["id"] == "leg_press_curto")
    assert lp["decision"]["state"] == "yellow" and not lp["decision"]["can_start"]
    assert lp["decision"]["reason_code"] == "PRECAUTION_CONFIRMATION_REQUIRED"
    r = c.post("/api/p/me/execution-adjustments", json={"clearance_id": g[0]["id"], "details": "Banco regulado, joelho até 50 graus."}, headers=H)
    assert r.status_code == 200, r.text
    d = r.json()["decision"]
    assert d["state"] == "yellow" and d["can_start"] and d["reason_code"] == "APPROVED_WITH_PRECAUTIONS"


def test_day_mode_stop_and_light(c):
    published(c)
    out = checkin(c, regions={"lombar": {"status": "pior", "pain": 6}})
    assert out["day_mode"] == "parar"
    r = c.post("/api/p/me/sessions", json={"client_key": uid()}, headers=H)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "DIA_PARAR"


def test_day_mode_light_only_green(c):
    published(c)
    out = checkin(c, regions={"lombar": {"status": "pior", "pain": 4}})
    assert out["day_mode"] == "leve"
    week = c.get("/api/p/me/week").json()
    today = next(d for d in week["days"] if d["is_today"])
    for i in today["items"]:
        if i["decision"]["state"] == "yellow":
            assert not i["decision"]["can_start"]


def test_leg_symptoms_stop(c):
    published(c)
    assert checkin(c, leg_symptoms="novo")["day_mode"] == "parar"


def test_short_version_only_essential_and_bike(c):
    published(c)
    checkin(c)
    s = c.post("/api/p/me/sessions", json={"client_key": uid(), "short": True}, headers=H).json()
    assert s["items"]
    assert all(it["target"].get("essential") or it["target"]["kind"] == "duration" for it in s["items"])


def test_home_today(c):
    published(c)
    r = c.post("/api/p/me/days/2026-12-16/override", json={"action": "home"}, headers=H)
    assert r.status_code == 200
    week = c.get("/api/p/me/week").json()
    today = next(d for d in week["days"] if d["is_today"])
    assert today["override"]["kind"] == "home"
    assert {i["variant"]["id"] for i in today["items"]} >= {"bird_dog", "ponte_gluteo"}
    checkin(c)
    s = c.post("/api/p/me/sessions", json={"client_key": uid()}, headers=H)
    assert s.status_code == 200, s.text


def test_move_warns_legs_48h(c):
    published(c)
    # Pernas A (quarta) para quinta: fica colada em Pernas B (sexta).
    r = c.post("/api/p/me/days/2026-12-16/override", json={"action": "move", "to": "2026-12-17"}, headers=H)
    assert r.status_code == 200, r.text
    assert r.json()["warnings"]
    week = c.get("/api/p/me/week").json()
    wed = next(d for d in week["days"] if d["date"] == "2026-12-16")
    thu = next(d for d in week["days"] if d["date"] == "2026-12-17")
    assert wed["status"] == "moved" and thu["focus"].startswith("Pernas A")
    r = c.post("/api/p/me/days/2026-12-21/override", json={"action": "move", "to": "2026-12-17"}, headers=H)
    assert r.status_code == 422


def test_skip_and_past_day(c):
    published(c)
    assert c.post("/api/p/me/days/2026-12-16/override", json={"action": "skip"}, headers=H).status_code == 200
    week = c.get("/api/p/me/week").json()
    assert next(d for d in week["days"] if d["is_today"])["status"] == "skipped"
    r = c.post("/api/p/me/days/2026-12-14/override", json={"action": "home"}, headers=H)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "DIA_PASSADO"


def test_year_turn_week_by_monday(c):
    """A semana 28/12 a 02/01 é a semana 3 do programa (ISO 53 não importa)."""
    published(c)
    set_now(datetime(2026, 12, 30, 13, 0, tzinfo=timezone.utc))
    week = c.get("/api/p/me/week").json()
    assert week["program"]["week"] == 3 and week["start"] == "2026-12-28"
    fri = next(d for d in week["days"] if d["date"] == "2027-01-01")
    sat = next(d for d in week["days"] if d["date"] == "2027-01-02")
    assert fri["override"]["kind"] == "home"
    assert sat["focus"].startswith("Pernas B")
    set_now(WEDNESDAY)


def test_no_health_text_in_audit(c):
    """INV-12: auditoria só com códigos."""
    published(c)
    checkin(c, regions={"lombar": {"status": "pior", "pain": 4}})
    c.put("/api/p/me/clinical-profile", json=PROFILE, headers=H)
    with dbmod.SessionLocal() as db:
        for ev in db.query(AuditEvent).all():
            # ids de exercício do catálogo são códigos, não texto de saúde
            blob = str({k: v for k, v in (ev.detail or {}).items() if k != "variants"})
            for word in ("hérnia", "hernia", "lombar", "joelho", "dor"):
                assert word not in blob.lower(), (ev.action, blob)


def test_evidence_and_limits(c):
    ev = c.get("/api/p/me/evidence?ids=E21,RM").json()
    assert {e["id"] for e in ev} == {"E21", "RM"}
    lim = c.get("/api/p/me/limits").json()
    assert lim["bike"] == {"min": 20, "max": 30}
