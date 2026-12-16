import { useState } from 'react'
import { ExerciseFigure, type FigureMode } from '../components/Figure'
import { FIGURES } from '../figures/defs'

const MUSCLES: Record<string, string[]> = {
  'bike-estacionaria': ['quadriceps'],
  'supino-sentado-encosto': ['peito', 'triceps'],
  'crucifixo-maquina': ['peito'],
  'supino-reto-barra': ['peito', 'triceps'],
  'remada-apoio-peito': ['dorsal', 'biceps'],
  'remada-sentada-polia': ['dorsal', 'biceps'],
  'puxada-alta': ['dorsal', 'biceps'],
  'remada-curvada-barra': ['dorsal', 'lombar'],
  'levantamento-terra': ['posterior', 'gluteo', 'lombar'],
  'elevacao-diagonal-sentada': ['ombro'],
  'desenvolvimento-maquina': ['ombro', 'triceps'],
  'elevacao-lateral': ['ombro'],
  'triceps-maquina-apoio': ['triceps'],
  'triceps-polia': ['triceps'],
  'rosca-sentada-encosto': ['biceps'],
  'rosca-scott-maquina': ['biceps'],
  'panturrilha-sentada-livre': ['panturrilha'],
  'panturrilha-em-pe': ['panturrilha'],
  'quadriceps-isometrico': ['quadriceps'],
  'flexora-sentada': ['posterior'],
  'flexora-deitada': ['posterior'],
  'cadeira-extensora': ['quadriceps'],
  'leg-press-45': ['quadriceps', 'gluteo'],
  'cadeira-abdutora': ['gluteo'],
  'cadeira-adutora': ['adutores'],
  'agachamento-livre': ['quadriceps', 'gluteo'],
  afundo: ['quadriceps', 'gluteo'],
  'elevacao-pelvica': ['gluteo', 'posterior'],
  'gluteo-isometrico-apoiado': ['gluteo'],
  'ativacao-abdominal': ['abdomen'],
  'prancha-frontal': ['abdomen'],
  perdigueiro: ['lombar', 'gluteo'],
  'dead-bug': ['abdomen'],
  'rotacao-tronco-polia': ['abdomen'],
  'abdominal-maquina': ['abdomen'],
}

/** Página de conferência visual das ilustrações (só em desenvolvimento). */
export default function DevFigures() {
  const params = new URLSearchParams(window.location.search)
  const [mode, setMode] = useState<FigureMode>((params.get('mode') as FigureMode) || 'compare')
  const only = params.get('only')
  const ids = Object.keys(FIGURES).filter((id) => !only || only.split(',').includes(id))
  return (
    <div style={{ padding: 12, background: 'var(--bg)', minHeight: '100vh' }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        {(['compare', 'start', 'end', 'animate', 'static'] as FigureMode[]).map((m) => (
          <button key={m} className={`chip ${m === mode ? 'chip-on' : ''}`} onClick={() => setMode(m)}>
            {m}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
        {ids.map((id) => (
          <div key={id} className="card card-tight" data-fig={id}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{id}</div>
            <div style={{ background: 'var(--bg-tint)', borderRadius: 12 }}>
              <ExerciseFigure figure={id} muscles={MUSCLES[id] ?? ['quadriceps']} mode={mode} markers />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
