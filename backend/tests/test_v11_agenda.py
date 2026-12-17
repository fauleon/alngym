"""Regressões A21–A27 da semana distribuída (documento 08, versão 1.1).

Quarta 16/12/2026, perfil fictício. A cor do catálogo nunca libera sozinha:
só a orientação registrada, com escopo explícito, torna um item iniciável.
"""
from __future__ import annotations

from test_semaforo import (  # noqa: F401  (fixtures app e c)
    H,
    app,
    apply_template,
    c,
    checkin,
    day_items,
    guidance,
    publish,
    uid,
)


def today_of(c):
    week = c.get("/api/p/me/week").json()
    return week, next(d for d in week["days"] if d["is_today"])


def plan_bike_and_two_strength_days(c):
    """Rascunho do treino pronto com força só na terça e na sexta; os outros dias ficam só com bicicleta."""
    draft = apply_template(c)
    for wd in range(7):
        if wd in (1, 4):
            continue
        for i in day_items(draft, wd):
            if i["variant"]["id"] != "bike":
                assert c.delete(f"/api/p/me/plan/draft/items/{i['id']}", headers=H).status_code == 200
    return c.get("/api/p/me/plan").json()["draft"]


def test_a21_daily_bike_seven_cards(c):
    """A21: bicicleta diária e força em apenas duas datas → sete cartões com bicicleta, todos iniciáveis."""
    draft = plan_bike_and_two_strength_days(c)
    guidance(c, ["bike"], group="Bicicleta", daily=True)
    checkin(c)
    bike = next(i for i in day_items(draft, 0) if i["variant"]["id"] == "bike")
    # Domingo não tinha bicicleta: a repetição diária vem da orientação, nunca de inferência.
    r = c.post("/api/p/me/plan/draft/schedule", json={"source_item_id": bike["id"], "fill_days": [6], "apply": True}, headers=H)
    assert r.status_code == 200, r.text
    assert [a["weekday"] for a in r.json()["additions"]] == [6]
    assert publish(c).status_code == 200
    week, today = today_of(c)
    assert len(week["days"]) == 7
    # Datas passadas não são reescritas: a nova agenda vale da vigência em diante.
    for d in [x for x in week["days"] if x["date"] >= week["today"]]:
        bikes = [i for i in d["items"] if i["variant"]["id"] == "bike"]
        assert bikes, d["date"]
    assert any(i["decision"]["can_start"] for i in today["items"])
    r = c.post("/api/p/me/sessions", json={"client_key": uid()}, headers=H)
    assert r.status_code == 200, r.text


def test_a21_daily_fill_requires_daily_guidance(c):
    draft = plan_bike_and_two_strength_days(c)
    bike = next(i for i in day_items(draft, 0) if i["variant"]["id"] == "bike")
    r = c.post("/api/p/me/plan/draft/schedule", json={"source_item_id": bike["id"], "fill_days": [6]}, headers=H)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "DAILY_GUIDANCE_REQUIRED"


def test_a22_green_pending_and_red_on_same_day(c):
    """A22: inicia o verde; amarelo pendente e vermelho ficam identificados e indisponíveis."""
    apply_template(c)
    assert publish(c).status_code == 200
    guidance(c, ["ponte_gluteo"])  # verde com orientação
    guidance(c, ["bike"], group="Bicicleta", daily=True)
    r = c.post("/api/p/me/restrictions", json={"target_type": "variant", "target": "cadeira_abdutora", "reason": "Fora do treino por orientação."}, headers=H)
    assert r.status_code == 200, r.text
    checkin(c)
    _, today = today_of(c)
    by = {i["variant"]["id"]: i["decision"] for i in today["items"]}
    assert by["ponte_gluteo"]["can_start"] and by["ponte_gluteo"]["state"] == "green"
    assert by["cadeira_flexora"]["state"] == "yellow" and not by["cadeira_flexora"]["can_start"]
    assert by["cadeira_flexora"]["reason_code"] == "CLEARANCE_MISSING"
    assert by["cadeira_abdutora"]["state"] == "red" and not by["cadeira_abdutora"]["can_start"]
    s = c.post("/api/p/me/sessions", json={"client_key": uid()}, headers=H)
    assert s.status_code == 200, s.text
    items = {it["variant"]["id"]: it for it in s.json()["items"]}
    assert items["cadeira_abdutora"]["status"] == "blocked"
    assert items["ponte_gluteo"]["status"] == "pending"


def test_a24_scope_covers_only_listed_variants(c):
    """A24: variante dentro do escopo é praticável; fora do escopo ou proibida continua impedida."""
    apply_template(c)
    assert publish(c).status_code == 200
    guidance(c, ["cadeira_abdutora", "agachamento_barra"], group="Pernas")
    checkin(c)
    lib = {v["id"]: v["decision"] for v in c.get("/api/p/me/library").json()}
    assert lib["cadeira_abdutora"]["state"] == "green"
    assert lib["cadeira_adutora"]["state"] == "yellow"  # mesmo grupo, não listada
    assert lib["agachamento_barra"]["state"] == "red"  # vermelho do catálogo não vira liberado por relato


def test_a25_some_exercises_without_ids_releases_nothing(c):
    """A25: "alguns exercícios" sem identificação não libera força; a bicicleta já liberada continua."""
    apply_template(c)
    assert publish(c).status_code == 200
    guidance(c, ["bike"], group="Bicicleta", daily=True)
    r = c.post("/api/p/me/guidance", json={"group": "Musculação leve", "variant_ids": [], "conditions": "Alguns exercícios.", "author_name": "Fisioterapeuta", "attest": True}, headers=H)
    assert r.status_code == 422
    checkin(c)
    _, today = today_of(c)
    by = {i["variant"]["id"]: i["decision"] for i in today["items"]}
    assert by["bike"]["can_start"]
    assert not any(d["can_start"] for vid, d in by.items() if vid != "bike")


def test_a26_repeated_repair_is_idempotent(c):
    """A26: aplicar a correção duas vezes não duplica cartões nem reescreve o passado."""
    draft = plan_bike_and_two_strength_days(c)
    guidance(c, ["bike"], group="Bicicleta", daily=True)
    checkin(c)
    bike = next(i for i in day_items(draft, 0) if i["variant"]["id"] == "bike")
    body = {"source_item_id": bike["id"], "fill_days": [0, 1, 2, 3, 4, 5, 6], "apply": True}
    first = c.post("/api/p/me/plan/draft/schedule", json=body, headers=H).json()
    second = c.post("/api/p/me/plan/draft/schedule", json=body, headers=H).json()
    assert [a["weekday"] for a in first["additions"]] == [6]
    assert second["additions"] == []
    draft = c.get("/api/p/me/plan").json()["draft"]
    for wd in range(7):
        assert sum(1 for i in day_items(draft, wd) if i["variant"]["id"] == "bike") == 1
    # versão publicada anterior continua igual
    before = c.get("/api/p/me/plan").json()["current"]
    assert publish(c).status_code == 200
    old = c.get(f"/api/p/me/plan/versions/{before['number']}").json()
    assert [len(d["items"]) for d in old["days"]] == [len(d["items"]) for d in before["days"]]


def test_a27_distribute_strength_keeps_weekly_sets(c):
    """A27: distribuir blocos exige frequência orientada e conserva as séries semanais."""
    draft = plan_bike_and_two_strength_days(c)
    tue = [i for i in day_items(draft, 1) if i["dose"]["block"] == "forca"]
    move = {tue[0]["id"]: 2}
    r = c.post("/api/p/me/plan/draft/schedule", json={"moves": move}, headers=H)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "FREQUENCY_REQUIRED"
    r = c.post("/api/p/me/plan/draft/schedule", json={"moves": move, "strength_days": 3}, headers=H)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "FREQUENCY_PENDING"
    strength_ids = sorted({i["variant"]["id"] for wd in range(7) for i in day_items(draft, wd) if i["dose"]["block"] == "forca"})
    guidance(c, strength_ids, frequency=2)
    r = c.post("/api/p/me/plan/draft/schedule", json={"moves": move, "strength_days": 3}, headers=H)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "FREQUENCY_EXCEEDED"
    guidance(c, strength_ids, frequency=3)
    r = c.post("/api/p/me/plan/draft/schedule", json={"moves": move, "strength_days": 3, "apply": True}, headers=H)
    assert r.status_code == 200, r.text
    assert r.json()["weekly_sets_before"] == r.json()["weekly_sets_after"]
    draft = c.get("/api/p/me/plan").json()["draft"]
    assert any(i["id"] == tue[0]["id"] for i in day_items(draft, 2))
    # bicicleta não é duplicada nem ganha aquecimento extra
    assert sum(1 for i in day_items(draft, 2) if i["variant"]["id"] == "bike") == 1
