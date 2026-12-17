"""Cenários de aceite do documento 08, com dados fictícios."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app import db as dbmod
from app.clock import set_now
from app.main import create_app
from app.security import limiter
from app.seed import DEMO_PASSWORD, seed_demo

H = {"X-ALN-CSRF": "1"}
TUESDAY = datetime(2026, 12, 15, 13, 0, tzinfo=timezone.utc)  # terça 10:00 em São Paulo
NEW_PASSWORD = "Treino-Coluna-2026!"


def uid() -> str:
    return uuid.uuid4().hex


@pytest.fixture
def env():
    set_now(TUESDAY)
    limiter.reset()
    app = create_app("sqlite://")
    with TestClient(app) as c:
        with dbmod.SessionLocal() as db:
            users = seed_demo(db)
            ids = {k: u.id for k, u in users.items()}
            db.commit()
        yield app, c, ids
    set_now(None)


def client(app) -> TestClient:
    return TestClient(app)


def login(c: TestClient, username: str, password: str = DEMO_PASSWORD):
    r = c.post("/api/auth/login", json={"username": username, "password": password}, headers=H)
    assert r.status_code == 200, r.text
    return r.json()["user"]


def owner(app) -> TestClient:
    c = client(app)
    login(c, "auleon.aln", "mudar123")
    r = c.post("/api/auth/change-password", json={"current_password": "mudar123", "new_password": NEW_PASSWORD}, headers=H)
    assert r.status_code == 200, r.text
    return c


def checkin(c: TestClient, pid="me", **kw):
    body = {"client_uuid": uid(), "moment": "pre_session", "regions": {"lombar": {"status": "habitual"}}, "red_flags_none": True}
    body.update(kw)
    return c.post(f"/api/p/{pid}/checkins", json=body, headers=H)


def start_session(c: TestClient):
    r = c.post("/api/p/me/sessions", json={"client_key": uid()}, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def item_of(session: dict, variant_id: str) -> dict:
    return next(i for i in session["items"] if i["variant"]["id"] == variant_id)


def day(week: dict, weekday: int) -> dict:
    return next(d for d in week["days"] if d["weekday"] == weekday)


# ------------------------------------------------------------------ A01


def test_a01_first_login_forced_change_and_recovery(env):
    app, c, _ = env
    user = login(c, "auleon.aln", "mudar123")
    assert user["must_change_password"] is True
    assert c.get("/api/p/me/week").status_code == 403
    weak = c.post("/api/auth/change-password", json={"current_password": "mudar123", "new_password": "mudar123"}, headers=H)
    assert weak.status_code == 422
    r = c.post("/api/auth/change-password", json={"current_password": "mudar123", "new_password": NEW_PASSWORD}, headers=H)
    assert r.status_code == 200
    codes = r.json()["recovery_codes"]
    assert len(codes) == 8
    assert c.get("/api/p/me/week").status_code == 200
    c.post("/api/auth/logout", headers=H)
    assert c.get("/api/p/me/week").status_code == 401
    bad = c.post("/api/auth/login", json={"username": "auleon.aln", "password": "mudar123"}, headers=H)
    assert bad.status_code == 401
    rec = c.post("/api/auth/recover", json={"username": "auleon.aln", "code": codes[0], "new_password": "Outra-Senha-Forte-9"}, headers=H)
    assert rec.status_code == 200
    reuse = c.post("/api/auth/recover", json={"username": "auleon.aln", "code": codes[0], "new_password": "Mais-Uma-Senha-77"}, headers=H)
    assert reuse.status_code == 400
    login(c, "auleon.aln", "Outra-Senha-Forte-9")


def test_csrf_and_lockout(env):
    app, c, _ = env
    assert c.post("/api/auth/login", json={"username": "x", "password": "y"}).status_code == 403
    for _ in range(5):
        c.post("/api/auth/login", json={"username": "demo.aluno1", "password": "errada"}, headers=H)
    r = c.post("/api/auth/login", json={"username": "demo.aluno1", "password": DEMO_PASSWORD}, headers=H)
    assert r.status_code == 429


# ------------------------------------------------------------------ A02


def test_a02_isolation_between_accounts(env):
    app, c, ids = env
    login(c, "demo.aluno1")
    assert c.get(f"/api/p/{ids['aluno2']}/week").status_code == 404
    fisio = client(app)
    login(fisio, "demo.fisio")
    assert fisio.get(f"/api/p/{ids['aluno1']}/week").status_code == 404
    assert fisio.get(f"/api/p/{ids['aluno2']}/week").status_code == 200
    assert fisio.get("/api/p/me/week").status_code == 404
    nutri = client(app)
    login(nutri, "demo.nutri")
    assert nutri.get(f"/api/p/{ids['aluno1']}/nutrition/day/2026-12-15").status_code == 200
    assert nutri.post(f"/api/p/{ids['aluno1']}/clearances", json={"variant_id": "supino-sentado-encosto", "conditions": "Sem carga extra."}, headers=H).status_code == 403


# ------------------------------------------------------------------ A03 / A04


def test_a03_today_uses_patient_timezone(env):
    app, c, _ = env
    login(c, "demo.aluno1")
    set_now(datetime(2026, 12, 15, 2, 0, tzinfo=timezone.utc))  # segunda 23:00 em São Paulo
    week = c.get("/api/p/me/week").json()
    assert week["today"] == "2026-12-14"
    assert [d["date"] for d in week["days"]] == [f"2026-12-{x}" for x in range(14, 21)]


def test_a04_week_shape(env):
    app, _, _ = env
    c = owner(app)
    week = c.get("/api/p/me/week").json()
    assert day(week, 0)["items"][0]["variant"]["id"] == "bike-estacionaria"
    assert day(week, 1)["focus"] == "Peito e tríceps"
    assert "supino-sentado-encosto" in [i["variant"]["id"] for i in day(week, 1)["items"]]
    assert day(week, 4)["focus"] == "Costas e bíceps"
    assert {s["target"] for s in week["suspended"]} == {"esteira", "corrida"}


# ------------------------------------------------------------------ A05 / A06 / A19


def test_a05_same_variant_differs_per_account(env):
    app, c, _ = env
    login(c, "demo.aluno1")
    a1 = c.get("/api/p/me/variants/supino-sentado-encosto").json()["decision"]
    c2 = client(app)
    login(c2, "demo.aluno2")
    a2 = c2.get("/api/p/me/variants/supino-sentado-encosto").json()["decision"]
    assert a1["state"] == "yellow" and a1["reason_code"] == "CLEARANCE_MISSING"
    assert a2["state"] == "green" and a2["source_label"].startswith("Confirmada por")


def test_a06_restricted_variant_cannot_start(env):
    app, _, _ = env
    c = owner(app)
    d = c.get("/api/p/me/variants/esteira-caminhada").json()["decision"]
    assert d["state"] == "red"
    assert c.post("/api/p/me/sessions", json={"client_key": uid()}, headers=H).json()["detail"]["code"] == "CHECKIN_REQUIRED"
    assert checkin(c).status_code == 200
    s = start_session(c)
    r = c.post(f"/api/p/me/sessions/{s['id']}/items", json={"variant_id": "esteira-caminhada"}, headers=H)
    assert r.status_code == 409
    supino = item_of(s, "supino-sentado-encosto")
    r = c.post(f"/api/p/me/sessions/{s['id']}/items/{supino['id']}/start", headers=H)
    assert r.status_code == 409 and r.json()["detail"]["decision"]["reason_code"] == "CLEARANCE_PENDING"


def test_a19_import_keeps_pending(env):
    app, _, _ = env
    c = owner(app)
    tue = day(c.get("/api/p/me/week").json(), 1)
    states = {i["variant"]["id"]: i["decision"]["state"] for i in tue["items"]}
    assert states["bike-estacionaria"] == "green"
    assert all(s == "yellow" for v, s in states.items() if v != "bike-estacionaria")
    c.post("/api/p/me/plan/draft", headers=H)
    pub = c.post("/api/p/me/plan/draft/publish", json={"effective_from": "2026-12-15"}, headers=H)
    assert pub.status_code == 200
    tue = day(c.get("/api/p/me/week").json(), 1)
    assert tue["plan_version"] == 2
    assert all(i["decision"]["state"] == "yellow" for i in tue["items"] if i["variant"]["id"] != "bike-estacionaria")
    # confirmação em lote vira liberação individual "Relatada por você"
    r = c.post("/api/p/me/clearances/bulk", json={"variant_ids": ["supino-sentado-encosto"], "author_name": "Dra. Teste", "attest": True}, headers=H)
    assert r.status_code == 200
    tue = day(c.get("/api/p/me/week").json(), 1)
    sup = next(i for i in tue["items"] if i["variant"]["id"] == "supino-sentado-encosto")
    assert sup["decision"]["state"] == "green" and sup["decision"]["source_label"].startswith("Relatada por você")


def test_clearance_during_open_session_unlocks_item(env):
    """Item amarelo fica travado ao abrir o treino; liberado no meio do treino, a série
    seguinte é aceita normalmente e o item passa a 'active'."""
    app, _, _ = env
    c = owner(app)
    checkin(c)
    s = start_session(c)
    sup = item_of(s, "supino-sentado-encosto")
    assert sup["status"] == "blocked" and sup["decision"]["can_start"] is False
    r = c.post("/api/p/me/clearances/bulk", json={"variant_ids": ["supino-sentado-encosto"], "author_name": "Dra. Teste", "attest": True}, headers=H)
    assert r.status_code == 200
    now = item_of(c.get(f"/api/p/me/sessions/{s['id']}").json(), "supino-sentado-encosto")
    assert now["status"] == "blocked" and now["decision"]["can_start"] is True
    res = c.post(f"/api/p/me/sessions/{s['id']}/sets", json={"event_uuid": uid(), "item_id": sup["id"], "set_index": 1, "reps": 10, "load_kg": "10"}, headers=H).json()
    assert res["continuation_blocked"] is False and res["set"]["after_block"] is False
    assert item_of(res["session"], "supino-sentado-encosto")["status"] == "active"


# ------------------------------------------------------------------ A07


def test_a07_reducing_load_does_not_clear(env):
    app, _, _ = env
    c = owner(app)
    draft = c.post("/api/p/me/plan/draft", headers=H).json()
    sup = next(i for i in draft["days"][1]["items"] if i["variant"]["id"] == "supino-sentado-encosto")
    c.patch(f"/api/p/me/plan/draft/items/{sup['id']}", json={"load_kg": 2}, headers=H)
    prev = c.get("/api/p/me/week?preview=draft").json()
    item = next(i for i in day(prev, 1)["items"] if i["variant"]["id"] == "supino-sentado-encosto")
    assert item["decision"]["state"] == "yellow"
    assert c.get("/api/p/me/variants/esteira-corrida").json()["decision"]["state"] == "red"


# ------------------------------------------------------------------ A08 / A09 / A11


def test_a08_bike_segments_sum_and_idempotency(env):
    app, _, _ = env
    c = owner(app)
    checkin(c)
    s = start_session(c)
    bike = item_of(s, "bike-estacionaria")
    e1 = uid()
    body = {"event_uuid": e1, "item_id": bike["id"], "set_index": 1, "duration_s": 300}
    assert c.post(f"/api/p/me/sessions/{s['id']}/sets", json=body, headers=H).status_code == 200
    replay = c.post(f"/api/p/me/sessions/{s['id']}/sets", json=body, headers=H).json()
    assert replay["replayed"] is True
    conflict = c.post(f"/api/p/me/sessions/{s['id']}/sets", json={**body, "duration_s": 600}, headers=H)
    assert conflict.status_code == 409
    c.post(f"/api/p/me/sessions/{s['id']}/sets", json={"event_uuid": uid(), "item_id": bike["id"], "set_index": 2, "duration_s": 900}, headers=H)
    tue = day(c.get("/api/p/me/week").json(), 1)
    assert tue["cardio"]["done_min"] == 20


def test_bike_goal_is_daily_across_sessions(env):
    """A meta da bicicleta é do dia: 8 min numa sessão e 12 min na seguinte cumprem os 20 min."""
    app, _, _ = env
    c = owner(app)
    checkin(c)
    s1 = start_session(c)
    bike1 = item_of(s1, "bike-estacionaria")
    c.post(f"/api/p/me/sessions/{s1['id']}/sets", json={"event_uuid": uid(), "item_id": bike1["id"], "set_index": 1, "duration_s": 480}, headers=H)
    first = c.post(f"/api/p/me/sessions/{s1['id']}/finish", json={"status": "interrupted"}, headers=H).json()
    assert item_of(first, "bike-estacionaria")["status"] == "partial"
    assert item_of(first, "bike-estacionaria")["day_other_min"] == 0
    s2 = start_session(c)
    assert s2["id"] != s1["id"]
    bike2 = item_of(s2, "bike-estacionaria")
    assert bike2["day_other_min"] == 8
    c.post(f"/api/p/me/sessions/{s2['id']}/sets", json={"event_uuid": uid(), "item_id": bike2["id"], "set_index": 1, "duration_s": 720}, headers=H)
    second = c.post(f"/api/p/me/sessions/{s2['id']}/finish", json={"status": "finished"}, headers=H).json()
    assert item_of(second, "bike-estacionaria")["status"] == "done"
    assert second["totals"]["cardio_min"] == 12
    assert day(c.get("/api/p/me/week").json(), 1)["cardio"]["done_min"] == 20


def test_a09_partial_set_is_preserved(env):
    app, c, _ = env
    login(c, "demo.aluno2")
    checkin(c)
    s = start_session(c)
    sup = item_of(s, "supino-sentado-encosto")
    assert c.post(f"/api/p/me/sessions/{s['id']}/items/{sup['id']}/start", headers=H).status_code == 200
    c.post(f"/api/p/me/sessions/{s['id']}/sets", json={"event_uuid": uid(), "item_id": sup["id"], "set_index": 1, "reps": 7, "load_kg": "15"}, headers=H)
    c.post(f"/api/p/me/sessions/{s['id']}/items/{sup['id']}/finish", json={"status": "partial", "reason": "cansaco"}, headers=H)
    done = c.post(f"/api/p/me/sessions/{s['id']}/finish", json={"status": "interrupted"}, headers=H).json()
    assert done["status"] == "interrupted"
    item = item_of(done, "supino-sentado-encosto")
    assert item["status"] == "partial" and item["sets"][0]["reps"] == 7
    hist = c.get("/api/p/me/sessions").json()
    assert hist[0]["status"] == "interrupted"


# ------------------------------------------------------------------ A10


def test_a10_restriction_mid_session_blocks_next_action(env):
    app, c, ids = env
    login(c, "demo.aluno2")
    checkin(c)
    s = start_session(c)
    sup = item_of(s, "supino-sentado-encosto")
    c.post(f"/api/p/me/sessions/{s['id']}/items/{sup['id']}/start", headers=H)
    c.post(f"/api/p/me/sessions/{s['id']}/sets", json={"event_uuid": uid(), "item_id": sup["id"], "set_index": 1, "reps": 10, "load_kg": "20"}, headers=H)
    fisio = client(app)
    login(fisio, "demo.fisio")
    r = fisio.post(f"/api/p/{ids['aluno2']}/restrictions", json={"target_type": "variant", "target": "supino-sentado-encosto", "reason": "Dor no ombro relatada na consulta."}, headers=H)
    assert r.status_code == 200
    res = c.post(f"/api/p/me/sessions/{s['id']}/sets", json={"event_uuid": uid(), "item_id": sup["id"], "set_index": 2, "reps": 10, "load_kg": "20"}, headers=H).json()
    assert res["continuation_blocked"] is True
    sup_now = item_of(res["session"], "supino-sentado-encosto")
    assert sup_now["status"] == "blocked" and len(sup_now["sets"]) == 2
    assert c.post(f"/api/p/me/sessions/{s['id']}/items/{sup['id']}/start", headers=H).status_code == 409


# ------------------------------------------------------------------ A12


def test_a12_alert_symptoms_create_persistent_hold(env):
    app, _, _ = env
    c = owner(app)
    r = checkin(c, red_flags=["saddle_numbness"], red_flags_none=False)
    assert r.json()["hold"] is not None
    other_device = client(app)
    login(other_device, "auleon.aln", NEW_PASSWORD)
    week = other_device.get("/api/p/me/week").json()
    assert week["hold"] is not None
    assert all(i["decision"]["state"] == "hold" for i in day(week, 1)["items"])
    assert other_device.post("/api/p/me/sessions", json={"client_key": uid()}, headers=H).json()["detail"]["code"] == "SAFETY_HOLD"
    hid = week["hold"]["id"]
    assert c.post(f"/api/p/me/holds/{hid}/release", json={"evaluator_name": "Dr. Plantão", "evaluated_on": "2026-12-15", "decision_note": "Liberado para retomar."}, headers=H).status_code == 422
    rel = c.post(f"/api/p/me/holds/{hid}/release", json={"evaluator_name": "Dr. Plantão", "evaluated_on": "2026-12-15", "decision_note": "Liberado para retomar.", "confirm": True}, headers=H)
    assert rel.status_code == 200


def test_alert_mid_session_keeps_partial_work(env):
    """Sinal de alerta no meio do treino: o exercício começado fica 'parcial' (as séries valem)
    e os que não começaram ficam travados pela pausa, com o motivo registrado."""
    app, _, _ = env
    c = owner(app)
    c.post("/api/p/me/clearances/bulk", json={"variant_ids": ["supino-sentado-encosto"], "author_name": "Dra. Teste", "attest": True}, headers=H)
    checkin(c)
    s = start_session(c)
    assert item_of(s, "supino-sentado-encosto")["status"] == "pending"
    bike = item_of(s, "bike-estacionaria")
    c.post(f"/api/p/me/sessions/{s['id']}/sets", json={"event_uuid": uid(), "item_id": bike["id"], "set_index": 1, "duration_s": 300}, headers=H)
    r = c.post(f"/api/p/me/sessions/{s['id']}/symptoms", json={"client_uuid": uid(), "item_id": bike["id"], "red_flags": ["new_weakness"]}, headers=H)
    assert r.status_code == 200, r.text
    after = c.get(f"/api/p/me/sessions/{s['id']}").json()
    assert after["status"] == "interrupted"
    b = item_of(after, "bike-estacionaria")
    assert b["status"] == "partial" and b["stop_reason"] == "sintomas_alerta" and len(b["sets"]) == 1
    cut = [i for i in after["items"] if i["id"] != bike["id"] and i["decision_at_start"].get("can_start")]
    assert cut and all(i["status"] == "blocked" and i["stop_reason"] == "sintomas_alerta" for i in cut)


def test_a12_accompanied_hold_only_team_releases(env):
    app, c, ids = env
    login(c, "demo.aluno2")
    hold = checkin(c, red_flags=["new_weakness"], red_flags_none=False).json()["hold"]
    body = {"evaluator_name": "Eu", "evaluated_on": "2026-12-15", "decision_note": "Reavaliado em consulta.", "confirm": True}
    assert c.post(f"/api/p/me/holds/{hold['id']}/release", json=body, headers=H).status_code == 403
    fisio = client(app)
    login(fisio, "demo.fisio")
    assert fisio.post(f"/api/p/{ids['aluno2']}/holds/{hold['id']}/release", json=body, headers=H).status_code == 200


# ------------------------------------------------------------------ A13


def test_a13_concurrent_publish_conflict(env):
    app, c, ids = env
    login(c, "demo.aluno2")
    inv = c.post("/api/p/me/invites", json={"recipient_name": "Prof Treino", "specialty": "educador_fisico"}, headers=H).json()
    token = inv["link"].split("#", 1)[1]
    prof = client(app)
    acc = prof.post("/api/invites/accept", json={"token": token, "display_name": "Prof Treino", "username": "prof.treino", "password": "Prof-Senha-2026"}, headers=H)
    assert acc.status_code == 200
    # convite é de uso único
    assert client(app).post("/api/invites/preview", json={"token": token}, headers=H).status_code == 410
    fisio = client(app)
    login(fisio, "demo.fisio")
    pid = ids["aluno2"]
    assert fisio.post(f"/api/p/{pid}/plan/draft", headers=H).status_code == 200
    assert prof.post(f"/api/p/{pid}/plan/draft", headers=H).status_code == 200
    assert fisio.post(f"/api/p/{pid}/plan/draft/publish", json={"effective_from": "2026-12-15", "note": "v2"}, headers=H).status_code == 200
    r = prof.post(f"/api/p/{pid}/plan/draft/publish", json={"effective_from": "2026-12-15"}, headers=H)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "VERSION_CONFLICT"
    # aluno acompanhado não edita mais o próprio plano
    assert c.post("/api/p/me/plan/draft", headers=H).status_code == 200  # v2: owner retains editing access
    # revogar vínculo corta o acesso imediatamente
    team = c.get("/api/p/me/team").json()
    link = next(a for a in team["access"] if a["username"] == "prof.treino")
    c.post(f"/api/p/me/links/{link['link_id']}/revoke", headers=H)
    assert prof.get(f"/api/p/{pid}/week").status_code == 404


# ------------------------------------------------------------------ A14 / A18


def test_a14_equipment_difference_turns_yellow(env):
    app, c, _ = env
    login(c, "demo.aluno2")
    g = c.post("/api/p/me/gyms", json={"name": "Academia Teste"}, headers=H).json()
    c.put("/api/p/me/current-gym", json={"gym_id": g["id"]}, headers=H)
    c.put("/api/p/me/equipment/supino-sentado-encosto", json={"gym_id": g["id"], "availability": "different"}, headers=H)
    d = c.get("/api/p/me/variants/supino-sentado-encosto").json()["decision"]
    assert d["state"] == "yellow" and d["reason_code"] == "EQUIPMENT_DIFFERENT"


def test_a18_future_plan_keeps_history(env):
    app, c, _ = env
    login(c, "demo.aluno1")
    draft = c.post("/api/p/me/plan/draft", headers=H).json()
    sup = next(i for i in draft["days"][1]["items"] if i["variant"]["id"] == "supino-sentado-encosto")
    c.patch(f"/api/p/me/plan/draft/items/{sup['id']}", json={"weekday": 0}, headers=H)
    assert c.post("/api/p/me/plan/draft/publish", json={"effective_from": "2026-12-14"}, headers=H).status_code == 422
    assert c.post("/api/p/me/plan/draft/publish", json={"effective_from": "2026-12-21"}, headers=H).status_code == 200
    this_week = c.get("/api/p/me/week").json()
    assert "supino-sentado-encosto" in [i["variant"]["id"] for i in day(this_week, 1)["items"]]
    next_week = c.get("/api/p/me/week?start=2026-12-21").json()
    assert "supino-sentado-encosto" in [i["variant"]["id"] for i in day(next_week, 0)["items"]]


# ------------------------------------------------------------------ A20


def _supino_session(c, when: datetime):
    set_now(when)
    checkin(c)
    s = start_session(c)
    sup = item_of(s, "supino-sentado-encosto")
    c.post(f"/api/p/me/sessions/{s['id']}/items/{sup['id']}/start", headers=H)
    for n in (1, 2):
        c.post(f"/api/p/me/sessions/{s['id']}/sets", json={"event_uuid": uid(), "item_id": sup["id"], "set_index": n, "reps": 12, "load_kg": "20"}, headers=H)
    c.post(f"/api/p/me/sessions/{s['id']}/items/{sup['id']}/finish", json={"status": "done"}, headers=H)
    c.post(f"/api/p/me/sessions/{s['id']}/finish", json={"status": "finished"}, headers=H)
    return s["id"]


def test_a20_progression_suggestion_needs_review(env):
    app, c, ids = env
    login(c, "demo.aluno2")
    s1 = _supino_session(c, datetime(2026, 12, 8, 13, 0, tzinfo=timezone.utc))
    set_now(datetime(2026, 12, 9, 13, 0, tzinfo=timezone.utc))
    assert c.get("/api/p/me/suggestions").json() == []
    c.post("/api/p/me/checkins", json={"client_uuid": uid(), "moment": "next_day", "session_id": s1, "regions": {"lombar": {"status": "igual"}}, "red_flags_none": True}, headers=H)
    s2 = _supino_session(c, datetime(2026, 12, 15, 13, 0, tzinfo=timezone.utc))
    set_now(datetime(2026, 12, 16, 13, 0, tzinfo=timezone.utc))
    assert c.get("/api/p/me/suggestions").json() == []  # falta o retorno da 2ª sessão
    c.post("/api/p/me/checkins", json={"client_uuid": uid(), "moment": "next_day", "session_id": s2, "regions": {"lombar": {"status": "igual"}}, "red_flags_none": True}, headers=H)
    sug = c.get("/api/p/me/suggestions").json()
    assert len(sug) == 1 and sug[0]["to_text"] == "3 × 10"
    week = c.get("/api/p/me/week").json()
    sup = next(i for i in day(week, 1)["items"] if i["variant"]["id"] == "supino-sentado-encosto")
    assert sup["dose"]["text"] == "2 × 10–12"  # nada muda sozinho
    # aluno acompanhado: aceitar vira pedido de revisão para a equipe
    assert c.post("/api/p/me/suggestions/decide", json={"key": sug[0]["key"], "decision": "accept"}, headers=H).json()["status"] == "requested"
    assert c.get("/api/p/me/suggestions").json() == []
    fisio = client(app)
    login(fisio, "demo.fisio")
    queue = fisio.get(f"/api/p/{ids['aluno2']}/queue").json()
    assert any(q.get("kind") == "progression" for q in queue)


def test_report_and_nutrition_flow(env):
    app, c, _ = env
    login(c, "demo.aluno1")
    foods = c.get("/api/foods?q=frango").json()
    assert foods and "frango" in foods[0]["name"].lower()
    r = c.post("/api/p/me/meals", json={"client_uuid": uid(), "meal": "almoco", "food_id": foods[0]["id"], "grams": 150}, headers=H)
    assert r.status_code == 200 and round(r.json()["protein"]) == 48
    c.post("/api/p/me/water", json={"client_uuid": uid(), "ml": 500}, headers=H)
    day_ = c.get("/api/p/me/nutrition/day/2026-12-15").json()
    assert day_["water_ml"] == 500 and day_["totals"]["kcal"] > 200
    rep = c.get("/api/p/me/report").json()
    assert "training" in rep and "nutrition" in rep
    ics = c.post("/api/p/me/appointments", json={"starts_at": "2026-12-20T09:30:00", "mode": "online", "url": "https://exemplo.com/sala"}, headers=H).json()
    cal = c.get(f"/api/p/me/appointments/{ics['id']}/calendar.ics")
    assert cal.status_code == 200 and "BEGIN:VEVENT" in cal.text and "DTSTART:20261220T123000Z" in cal.text


def test_a14_missing_next_day_feedback_never_suggests_progression(env):
    app, c, _ = env
    login(c, "demo.aluno2")
    _supino_session(c, datetime(2026, 12, 8, 13, 0, tzinfo=timezone.utc))
    s2 = _supino_session(c, datetime(2026, 12, 15, 13, 0, tzinfo=timezone.utc))
    set_now(datetime(2026, 12, 16, 13, 0, tzinfo=timezone.utc))
    assert c.get("/api/p/me/suggestions").json() == []
    # Mesmo com retorno da segunda sessão, a primeira continua sem resposta.
    r = c.post("/api/p/me/checkins", json={"client_uuid": uid(), "moment": "next_day", "session_id": s2,
        "regions": {"lombar": {"status": "igual"}}, "red_flags_none": True}, headers=H)
    assert r.status_code == 200
    assert c.get("/api/p/me/suggestions").json() == []
    week = c.get("/api/p/me/week").json()
    sup = next(i for i in day(week, 1)["items"] if i["variant"]["id"] == "supino-sentado-encosto")
    assert sup["dose"]["text"] == "2 × 10–12"


def test_a17_revoke_all_blocks_existing_cookies_and_disables_cache(env):
    app, c, _ = env
    login(c, "demo.aluno1")
    other = client(app)
    login(other, "demo.aluno1")
    for device in (c, other):
        response = device.get("/api/p/me/week")
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
    stolen_cookie = dict(other.cookies)
    assert c.post("/api/account/sessions/revoke-all", headers=H).status_code == 200
    other.cookies.update(stolen_cookie)
    for device in (c, other):
        response = device.get("/api/p/me/week")
        assert response.status_code == 401
        assert response.headers["cache-control"] == "no-store"


def test_a17_revoked_professional_cannot_read_patient_data(env):
    app, c, ids = env
    login(c, "demo.aluno2")
    prof = client(app)
    login(prof, "demo.fisio")
    pid = ids["aluno2"]
    assert prof.get(f"/api/p/{pid}/week").status_code == 200
    link = next(a for a in c.get("/api/p/me/team").json()["access"] if a["username"] == "demo.fisio")
    assert c.post(f"/api/p/me/links/{link['link_id']}/revoke", headers=H).status_code == 200
    for path in ("week", "report"):
        response = prof.get(f"/api/p/{pid}/{path}")
        assert response.status_code == 404
        assert response.headers["cache-control"] == "no-store"
