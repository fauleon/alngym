"""Editorial proposal from ALN-GYM-v2/01; never a universal clinical clearance."""
DAYS = [
 ('Anterior de coxa e panturrilha', [('cadeira-extensora', 10, 90), ('panturrilha-sentada-livre', 12, 60)]),
 ('Peito e tríceps', [('supino-sentado-encosto', 10, 90), ('triceps-maquina-apoio', 10, 90)]),
 ('Glúteos e controle do tronco · leve', [('gluteo-isometrico-apoiado', 6, 60), ('ativacao-abdominal', 5, 60)]),
 ('Posterior e anterior de coxa', [('flexora-sentada', 10, 120), ('quadriceps-isometrico', 6, 60)]),
 ('Costas e bíceps', [('remada-apoio-peito', 10, 90), ('rosca-sentada-encosto', 10, 90)]),
 ('Ombros e panturrilhas · leve', [('elevacao-diagonal-sentada', 8, 60), ('panturrilha-sentada-livre', 12, 60)]),
 ('Posterior e quadril · leve', [('pressao-calcanhar-sentada', 5, 60), ('abertura-joelhos-faixa', 8, 60)]),
]
EXTRA = [
 ('pressao-calcanhar-sentada', 'Pressão isométrica do calcanhar', 'Posterior de coxa', 'hold',
  ['Sente com encosto, pé no chão e joelho em posição confortável.'],
  ['Pressione levemente o calcanhar para trás contra o piso, sem movê-lo.', 'Respire, solte a pressão e troque de lado.']),
 ('abertura-joelhos-faixa', 'Abertura dos joelhos com faixa leve', 'Quadril', 'reps',
  ['Sente com os pés apoiados e faixa leve acima dos joelhos.'],
  ['Afaste um pouco os joelhos mantendo o tronco apoiado.', 'Volte lentamente; comece sem faixa se necessário.']),
]


def ensure_model(db, access):
    from sqlalchemy import select
    from sqlalchemy.exc import IntegrityError
    from .models import ExerciseVariant, PersonalWorkout
    for vid, name, group, kind, setup, execution in EXTRA:
        if db.get(ExerciseVariant, vid) is None:
            db.add(ExerciseVariant(id=vid, name=name, group_label=group, category='isometric' if kind == 'hold' else 'strength',
                dose_kind=kind, equipment='Banco com encosto', regions=['joelho', 'lombar'], activities=['musculacao'],
                setup=setup, execution=execution, breathing='Respire durante o esforço.', figure='generic'))
    db.flush()
    out = []
    for wd, (name, entries) in enumerate(DAYS):
        key = f'v2-retorno:{wd}'
        row = db.scalar(select(PersonalWorkout).where(PersonalWorkout.patient_id == access.patient.id, PersonalWorkout.import_key == key))
        if row is None:
            items = [{'variant_id': 'bike-estacionaria', 'duration_min_s': 1200, 'duration_max_s': 1800, 'warmup_s': 300, 'block': 'cardio'}]
            for vid, reps, rest in entries:
                v = db.get(ExerciseVariant, vid)
                if v is None:
                    raise ValueError(f'Missing editorial variant: {vid}')
                light = wd in (2, 5, 6) or v.dose_kind == 'hold'
                items.append({'variant_id': vid, 'sets_min': 1, 'sets_max': 1 if light else 2,
                    'reps_min': reps, 'reps_max': reps, 'hold_s': 5 if v.dose_kind == 'hold' else None,
                    'per_side': vid in ('quadriceps-isometrico', 'pressao-calcanhar-sentada'),
                    'rest_s_min': rest, 'rest_s_max': rest, 'block': 'forca',
                    'load_note': 'Sem carga adicional' if vid in ('panturrilha-sentada-livre', 'elevacao-diagonal-sentada') else 'Leve, conforme orientação',
                    'notes': 'Na primeira passagem, começar com uma série. Ajustar conforme tolerância e orientação.'})
            try:
                with db.begin_nested():
                    row = PersonalWorkout(patient_id=access.patient.id, import_key=key, name=name, focuses=[name], items=items)
                    db.add(row); db.flush()
            except IntegrityError:
                row = db.scalar(select(PersonalWorkout).where(PersonalWorkout.patient_id == access.patient.id, PersonalWorkout.import_key == key))
        out.append(row)
    return out
