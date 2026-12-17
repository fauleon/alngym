"""Personal library: revisions, date scope, immutable agenda, repeated import."""
from test_semaforo import app, c, H, uid, checkin


def test_library_revision_and_archive(c):
    initial = c.get('/api/p/me/workouts')
    assert initial.status_code == 200, initial.text
    assert len(c.get('/api/p/me/workouts').json()) == len(initial.json())
    body = {'name': 'Posterior pessoal', 'items': [{'variant_id': 'flexora-sentada', 'sets_min': 1, 'sets_max': 2}]}
    r = c.post('/api/p/me/workouts', json=body, headers=H)
    assert r.status_code == 201, r.text
    w = r.json()
    path = '/api/p/me/workouts/' + w['id']
    assert c.patch(path, json=body, headers=H).status_code == 428
    r = c.patch(path, json={**body, 'name': 'Posterior atualizado'}, headers={**H, 'If-Match': '1'})
    assert r.status_code == 200, r.text
    assert r.json()['revision'] == 2
    assert c.patch(path, json=body, headers={**H, 'If-Match': '1'}).status_code == 412
    copy = c.post(path + '/duplicate', headers=H)
    assert copy.status_code == 201 and copy.json()['id'] != w['id']
    assert c.post(path + '/archive', headers=H).json()['archived']
    assert not c.post(path + '/restore', headers=H).json()['archived']


def test_model_schedule_snapshot_and_repeat(c):
    r = c.post('/api/p/me/workout-models/retorno-v2', json={}, headers=H)
    assert r.status_code == 201, r.text
    rows = r.json()
    assert len(rows) == 7 and all(len(w['items']) == 3 for w in rows)
    again = c.post('/api/p/me/workout-models/retorno-v2', json={}, headers=H).json()
    assert [w['id'] for w in again] == [w['id'] for w in rows]
    w = rows[4]
    body = {'workout_id': w['id'], 'revision': 1, 'operation_id': uid(), 'scope': 'date', 'intent': 'replace'}
    r = c.put('/api/p/me/schedule/2026-12-16', json=body, headers=H)
    assert r.status_code == 200, r.text
    assert c.put('/api/p/me/schedule/2026-12-16', json=body, headers=H).json() == r.json()
    today = next(d for d in c.get('/api/p/me/week').json()['days'] if d['is_today'])
    assert {i['variant']['id'] for i in today['items']} == {i['variant_id'] for i in w['items']}
    changed = c.patch('/api/p/me/workouts/' + w['id'], json={**w, 'items': []}, headers={**H, 'If-Match': '1'})
    assert changed.status_code == 200, changed.text
    today2 = next(d for d in c.get('/api/p/me/week').json()['days'] if d['is_today'])
    assert [i['id'] for i in today['items']] == [i['id'] for i in today2['items']]
    assert c.put('/api/p/me/schedule/2026-12-15', json={**body, 'operation_id': uid()}, headers=H).status_code == 422


def test_model_guidance_and_seven_days(c):
    r = c.post('/api/p/me/workout-models/retorno-v2', json={'start': '2026-12-21', 'schedule': True, 'report_guidance': True}, headers=H)
    assert r.status_code == 201, r.text
    week = c.get('/api/p/me/week?start=2026-12-21')
    assert week.status_code == 200, week.text


def test_schedule_conflict_and_owner_isolation(c):
    from app import db as dbmod
    from app.models import PersonalWorkout, User
    from sqlalchemy import select
    r = c.post('/api/p/me/workouts', json={'name': 'Teste pessoal'}, headers=H)
    w = r.json()
    body = {'workout_id': w['id'], 'revision': 1, 'operation_id': uid(), 'scope': 'date', 'intent': 'replace'}
    assert c.put('/api/p/me/schedule/2026-12-16', json=body, headers=H).status_code == 200
    assert c.put('/api/p/me/schedule/2026-12-17', json=body, headers=H).status_code == 409
    with dbmod.SessionLocal() as db:
        owner = db.scalar(select(User).where(User.username == 'auleon.aln'))
        foreign = User(username='private.other', display_name='Other', password_hash=owner.password_hash, role='patient')
        db.add(foreign); db.flush()
        record = PersonalWorkout(patient_id=foreign.id, name='Private', items=[])
        db.add(record); db.commit()
        wid = record.id
    assert c.get('/api/p/me/workouts/' + wid).status_code == 404
    assert c.post('/api/p/me/workouts/' + wid + '/duplicate', headers=H).status_code == 404


def test_untouched_migration_is_repeatable_and_keeps_current_week(c):
    before = c.get('/api/p/me/week').json()
    first = c.get('/api/p/me/workouts')
    assert first.status_code == 200, first.text
    after = c.get('/api/p/me/week').json()
    assert [[i['id'] for i in d['items']] for d in before['days']] == [[i['id'] for i in d['items']] for d in after['days']]
    future = c.get('/api/p/me/week?start=2026-12-21').json()
    assert all(len(d['items']) == 3 for d in future['days'])
    assert len(c.get('/api/p/me/workouts').json()) == len(first.json())
    future2 = c.get('/api/p/me/week?start=2026-12-21').json()
    assert [[i['id'] for i in d['items']] for d in future['days']] == [[i['id'] for i in d['items']] for d in future2['days']]
