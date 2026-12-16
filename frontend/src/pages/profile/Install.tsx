import { CircleCheck, EllipsisVertical, Share, SquarePlus } from 'lucide-react'
import { AppBar, Page, Section } from '../../components/ui'
import { Logo } from '../../components/Logo'
import { isIOS, isStandalone } from '../../lib/device'

export default function Install() {
  const installed = isStandalone()
  const ios = isIOS()
  return (
    <>
      <AppBar title="Instalar o app" back="/perfil" />
      <Page>
        <div className="install-hero">
          <Logo size={72} />
          <h2>ALN Gym na tela de início</h2>
          <p className="faint">Abre em tela cheia, sem barra do navegador, direto no treino de hoje.</p>
        </div>

        {installed ? (
          <div className="state-panel s-green" role="status">
            <div className="state-panel-title">
              <CircleCheck size={20} aria-hidden /> Já instalado neste aparelho
            </div>
          </div>
        ) : (
          <>
            <Section title={ios ? 'No iPhone (Safari)' : 'No iPhone'}>
              <ol className="steps">
                <li>
                  Abra este endereço no <strong>Safari</strong>.
                </li>
                <li>
                  Toque em <Share size={16} aria-label="Compartilhar" className="inline-ic" /> <strong>Compartilhar</strong>, na barra de baixo.
                </li>
                <li>
                  Role e toque em <SquarePlus size={16} aria-hidden className="inline-ic" /> <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  Confirme em <strong>Adicionar</strong>.
                </li>
              </ol>
            </Section>
            <Section title="No Android (Chrome)">
              <ol className="steps">
                <li>
                  Toque em <EllipsisVertical size={16} aria-label="menu" className="inline-ic" /> no canto superior.
                </li>
                <li>
                  Escolha <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.
                </li>
              </ol>
            </Section>
          </>
        )}

        <Section title="O que muda instalado">
          <ul className="bullets">
            <li>Tela cheia e ícone próprio, como um app.</li>
            <li>A tela fica acesa durante o treino, e o descanso continua contando se você bloquear o aparelho.</li>
            <li>Com sinal fraco na academia, as séries ficam na fila e são enviadas quando a internet voltar.</li>
            <li>Dados de saúde não ficam guardados no aparelho: tudo vem do servidor com a sua sessão.</li>
          </ul>
        </Section>
      </Page>
    </>
  )
}
