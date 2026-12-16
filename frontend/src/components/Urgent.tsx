import { useEffect } from 'react'
import { MapPin, Phone, Siren } from 'lucide-react'
import { closeUrgent, useUrgent } from '../state/urgent'
import { haptic, mapsUrl } from '../lib/device'
import { Button } from './ui'

export const URGENT_TEXT = 'Pare o treino e procure um pronto-socorro agora.'
export const WORSE_TEXT = 'Interrompa o exercício e fale com a equipe antes de repeti-lo.'

/** Tela de urgência: texto direto, ligação e mapa. Fechar não libera a pausa. */
export function UrgentScreen() {
  const { open, reasons } = useUrgent()
  useEffect(() => {
    if (open) haptic('error')
  }, [open])
  if (!open) return null
  return (
    <div className="urgent" role="alertdialog" aria-modal="true" aria-labelledby="urgent-title" aria-describedby="urgent-desc">
      <div className="urgent-icon" aria-hidden>
        <Siren size={34} />
      </div>
      <h1 id="urgent-title">{URGENT_TEXT}</h1>
      {reasons.length > 0 && (
        <div id="urgent-desc">
          <p className="urgent-lead">Você marcou:</p>
          <ul>
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="stack">
        <a className="btn btn-xl btn-block btn-call" href="tel:192">
          <Phone size={22} aria-hidden />
          <span className="btn-label">Ligar 192 (SAMU)</span>
        </a>
        <a className="btn btn-lg btn-block btn-secondary" href={mapsUrl('pronto-socorro')} target="_blank" rel="noreferrer">
          <MapPin size={20} aria-hidden />
          <span className="btn-label">Pronto-socorro mais próximo</span>
        </a>
      </div>
      <p className="urgent-note">
        O treino fica pausado em todos os seus aparelhos até um profissional avaliar você e registrar a liberação.
      </p>
      <Button variant="secondary" block onClick={closeUrgent}>
        Entendi
      </Button>
    </div>
  )
}
