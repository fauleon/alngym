# Design do aplicativo e produção visual

## Direção de interface

Projetar primeiro para um iPhone de 390 px, com teste adicional em 320 px e no modo de texto ampliado. Usar fundo claro, títulos em Barlow Condensed ou DM Sans Bold, corpo em DM Sans e números tabulares no cronômetro. Navegação inferior com Hoje, Semana, Histórico e Perfil. O catálogo abre pela semana ou pela busca dentro da ficha.

| Componente | Construção | Comportamento |
|---|---|---|
| Dia da semana | Abreviação, número e estado “Hoje”; alvo de toque de pelo menos 44 × 44 px | Hoje é identificado por contorno e texto; data selecionada pode ser outra |
| Cartão de exercício | Foto do modelo, nome comum no Brasil e alias em inglês, séries, descanso, origem e motivo | A cor aparece em faixa lateral, ícone e texto. A foto e o título abrem o detalhe |
| Rótulo de estado | Verde escuro sobre verde-claro, âmbar escuro sobre amarelo-claro, vermelho escuro sobre rosa-claro | Testar contraste WCAG AA em cada tema. Leitor de tela anuncia “Supino sentado. Ajustar antes. Ver motivo” |
| Galeria | Foto inteira do aparelho, detalhe do ajuste, início e fim do movimento, vídeo curto | Carregar primeiro a foto. Oferecer legendas e descrição textual; sem reprodução automática com som |
| Execução | Meta e realizado lado a lado, botões amplos para repetições e carga, unidades visíveis | “Encerrar exercício” acessível com uma mão. Registrar parcial e motivo opcional |
| Evolução | Comparar sessões do mesmo exercício e variante, mostrar sintomas e função informados | Gráfico acompanhado de lista com valores. Ponto sem dado aparece como lacuna |

## Roteiro visual pronto para o supino sentado

1. **Reconhecer:** fotografia em três quartos mostra banco, encosto, alças e seletor de carga. Título “Supino sentado na máquina” e nome alternativo “Chest press”.
2. **Regular:** close lateral. Marcador 1 no ajuste do banco e marcador 2 na alça à altura do meio do peito. Descrição para leitor de tela: “Pessoa sentada com pés apoiados, mãos à altura do peito e costas em contato com o encosto”.
3. **Iniciar:** foto lateral com cabeça e tronco confortáveis, mãos nas alças. Texto curto: “Ajuste o banco antes de selecionar a carga”.
4. **Executar:** sequência correspondente ao mesmo modelo, câmera e lado. Empurrar e retornar com controle. Mostrar a amplitude prevista no exemplo aprovado pelo revisor.
5. **Reconhecer uma dificuldade:** “O quadril sai do assento ou a lombar arqueia?” Oferecer ações “Pausar” e “Ver regulagem”. Ao relatar dor crescente, abrir o fluxo de sintomas.
6. **Consultar a dose:** a legenda do vídeo mostra técnica; o rodapé busca séries do plano individual. O mesmo vídeo pode atender pessoas com doses diferentes.

## Padrão de publicação de mídia

- Cada variante tem no mínimo foto identificadora e quadros de início/fim com descrição. Isometrias pedem um detalhe visual da região e indicação de respiração, já que há pouca movimentação visível.
- Registrar origem, autorização de uso, identificação de quem aparece, equipamento, idioma, subtítulos, revisor, versão e data da revisão. Manter originais e derivados em armazenamento com controle de acesso.
- Nos itens suspensos, priorizar identificação da máquina e explicação da restrição. Retirar chamada para reproduzir um treino que está bloqueado.
- Usar fotos próprias ou licenciadas na produção. Um link público de treinador pode abrir a aula original, sem inferir direito de copiar a filmagem, nem usar imagem da pessoa como endosso ao app.
- Homologar o teste de reconhecimento: mostrar o cartão, pedir ao participante que encontre a máquina e identifique a regulagem. Observar confusão entre remada apoiada e remada sem apoio e entre flexora e extensora.
