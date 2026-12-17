# 02. Exercícios e semáforo

Arquivo 2 de 4. **Versão 1.1.** Catálogo com 77 exercícios: 26 verdes, 29 amarelos e 22 vermelhos.

> As cores valem para **este perfil e esta fase**: lombar operada por endoscopia entre 6 meses e 1 ano atrás, hérnia ou protrusão, e os dois joelhos sensíveis. Não copiar as cores para outro aluno. Cada aluno precisa do próprio perfil.

## 1. O que cada cor quer dizer

| Cor | Significado para o aluno | Critério usado |
|---|---|---|
| 🟢 Verde | Liberado | Tronco apoiado ou parado, pouca carga na lombar, sem impacto, joelho em faixa confortável |
| 🟡 Amarelo | Fazer com precaução | Bom exercício, mas só dentro de um limite de ângulo, carga ou técnica. O limite aparece junto |
| 🔴 Vermelho | Agora não | Peso direto na coluna, tronco inclinado com carga, giro com carga, impacto, joelho muito dobrado com carga, ou falta de liberação |

Na tela, cor nunca aparece sozinha. Sempre vem com ícone e palavra, para quem não distingue verde de vermelho e para o VoiceOver.

## 2. Como o servidor decide a cor

A ordem importa. O passo 1 vale sempre, mesmo para exercício que o profissional liberou.

1. **Modo do dia**, que vem do "Como você está". "Parar" e "emergência" bloqueiam o treino inteiro. "Leve" e "não avaliado" deixam só os verdes. Nenhuma liberação passa por cima disso.
2. **Decisão do profissional** registrada para este aluno, com nome, data e validade. Ela substitui a cor do catálogo, para liberar ou para restringir.
3. Sem decisão do profissional, vale a **mais restritiva** entre a cor do catálogo, a regra do diagnóstico (seção 3) e a regra do aparelho (a atual, em que aparelho diferente vira amarelo).
4. O aluno pode restringir mais ("não quero fazer este"). Nunca pode afrouxar.
5. Faltou resposta ou faltou dado: trata como não avaliado. Nunca como "sem sintomas".

## 3. Regras que dependem do diagnóstico

| Código | Se | Então | Fonte |
|---|---|---|---|
| D1 | Ligamento do joelho = cruzado posterior (LCP) | `extensora_isometrica_60`, `extensora_90_45` e `cadeira_flexora` ficam vermelhas até o profissional liberar | E10, CT |
| D2 | Ligamento do joelho = cruzado anterior (LCA) | Mantém como está. A parte final da extensora (45° até esticar) nunca abre sem liberação | E10 |
| D3 | Tendão da patela ou do quadríceps | `extensora_isometrica_60` entra antes de `extensora_90_45`. Só avança com dor até 3 de 10 e pelo menos 1 semana na etapa | E15 |
| D4 | Ajoelhar dói | Trocar `bird_dog` por `dead_bug` e `prancha_lateral_joelhos` por `prancha_lateral_parede` | CT, E22 |
| D5 | Ligamento ou tendão não informado (situação de hoje) | As três da regra D1 ficam amarelas, com a pergunta pendente na ficha. Quando o profissional confirmar que não é o cruzado posterior, ele pode passar a `cadeira_flexora` para verde | CT |
| D6 | Sintoma novo na perna no "Como você está" | Nenhum exercício de força é liberado no dia | CT, E21 |

**CT** é critério técnico: precaução sem estudo direto consultado, e por isso é a primeira coisa a validar com o fisio. **RM** é regra médica, liberação ou restrição, informada pelo Felipe.

## 4. Catálogo

### Peito

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Supino na máquina sentado<br>`supino_maquina` | Costas apoiadas e nenhum peso descendo pela coluna. | Lombar e glúteo encostados. Soltar o ar ao empurrar. | `supino_inclinado_maquina`, `flexao_inclinada` | CT |
| 🟢 | Supino inclinado na máquina<br>`supino_inclinado_maquina` | Mesmo apoio do supino sentado. | Não arquear para empurrar mais. | `supino_maquina`, `crucifixo_maquina` | CT |
| 🟢 | Crucifixo na máquina (peck deck)<br>`crucifixo_maquina` | Isola o peito com as costas apoiadas. | Abrir até a linha do ombro, sem forçar. | `supino_inclinado_maquina`, `supino_maquina` | CT |
| 🟢 | Flexão com as mãos na parede ou bancada<br>`flexao_inclinada` | Carga baixa, dá para fazer em casa. | Corpo reto da cabeça ao calcanhar. Quanto mais alto o apoio, mais leve. | `supino_maquina` | CT |
| 🟡 | Supino com halteres<br>`supino_halteres` | O risco maior é pegar e devolver o halter. | Alguém entrega e recebe. Nunca puxar do chão. | `supino_maquina` | CT |
| 🟡 | Supino reto com barra<br>`supino_barra` | É fácil arquear a lombar para empurrar mais. | Sem arco, esforço até 6, com ajudante. | `supino_maquina` | CT |
| 🟡 | Crossover em pé na polia<br>`crossover_em_pe` | Em pé, o tronco precisa segurar o puxão do cabo. | Carga leve, um pé à frente, tronco parado. | `crucifixo_maquina` | CT |

### Costas

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Puxada na frente na polia alta<br>`puxada_frontal` | Sentado, com a coxa presa e sem peso em cima da coluna. | Puxar até o alto do peito sem jogar o tronco para trás. | `remada_peito_apoiado` | CT |
| 🟢 | Remada com o peito apoiado<br>`remada_peito_apoiado` | O apoio no peito segura o tronco no lugar da lombar. | Peito colado no apoio do começo ao fim. | `puxada_frontal` | E05, CT |
| 🟢 | Crucifixo inverso na máquina<br>`crucifixo_inverso_maquina` | Trabalha o meio das costas e a parte de trás do ombro com o peito apoiado. | Carga leve, sem tranco. | `face_pull` | CT |
| 🟡 | Remada baixa sentado no cabo<br>`remada_baixa` | Sem apoio no peito, é fácil arredondar a lombar na volta. | Tronco parado. O cabo não pode puxar você para a frente. | `remada_peito_apoiado` | CT |
| 🟡 | Remada com um braço no cabo<br>`remada_unilateral_cabo` | O cabo tenta girar o tronco. | Carga leve, quadril e ombros de frente. | `remada_peito_apoiado` | E05 |
| 🟡 | Remada invertida na barra ou TRX<br>`remada_invertida` | Teve carga lombar baixa no estudo, mas exige segurar o corpo reto. | Começar com o corpo quase em pé. Dobrar os joelhos se precisar. | `remada_peito_apoiado` | E05 |
| 🟡 | Pulldown com braço estendido<br>`pulldown_braco_reto` | Em pé e inclinado, a lombar trabalha para segurar. | Carga leve, tronco quase reto. | `puxada_frontal` | CT |
| 🟡 | Barra fixa assistida (graviton)<br>`barra_assistida` | Subir e descer do aparelho pede cuidado, e o apoio de joelho pode incomodar a patela. | Usar o degrau, nunca pular. | `puxada_frontal` | CT |
| 🔴 | Remada curvada com barra<br>`remada_curvada` | Foi a remada com maior carga na lombar entre as três testadas. | Não fazer nesta fase. | `remada_peito_apoiado` | E05 |
| 🔴 | Remada cavalinho sem apoio no peito<br>`remada_cavalinho_livre` | Mesma posição inclinada da remada curvada. | Não fazer nesta fase. | `remada_peito_apoiado` | E05, CT |
| 🔴 | Levantamento terra<br>`levantamento_terra` | Carga alta com o tronco inclinado. | Não fazer nesta fase. | `remada_peito_apoiado`, `ponte_gluteo` | CT |

### Ombros

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Elevação lateral sentado com encosto<br>`elevacao_lateral_sentado` | Carga leve e costas apoiadas. | Subir até a altura do ombro. Pegar os halteres do suporte, nunca do chão. | `face_pull` | CT |
| 🟢 | Face pull na polia<br>`face_pull` | Fortalece a parte de trás do ombro com carga leve. | Um pé à frente, tronco parado, puxar até a altura do rosto. | `crucifixo_inverso_maquina` | CT |
| 🟢 | Rotação externa com elástico ou polia<br>`rotacao_externa` | Carga bem baixa, sem efeito na lombar. | Cotovelo colado no corpo. | `face_pull` | CT |
| 🟡 | Desenvolvimento na máquina com encosto<br>`desenvolvimento_maquina` | Peso acima da cabeça comprime a coluna. Encosto e carga leve reduzem isso. | Esforço até 6, sem arquear, descer só até a altura da orelha. | `elevacao_lateral_sentado` | CT |
| 🟡 | Elevação lateral em pé<br>`elevacao_lateral_em_pe` | É fácil balançar o tronco. | Carga leve, joelhos soltos, sem impulso. | `elevacao_lateral_sentado` | CT |
| 🔴 | Desenvolvimento em pé com barra ou halter<br>`desenvolvimento_em_pe` | Peso acima da cabeça sem encosto. | Não fazer nesta fase. | `elevacao_lateral_sentado` | CT |

### Bíceps

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Rosca Scott na máquina<br>`rosca_scott_maquina` | Braço e peito apoiados, o tronco não participa. | Não esticar o cotovelo com tranco. | `rosca_martelo_sentado` | CT |
| 🟢 | Rosca martelo sentado com encosto<br>`rosca_martelo_sentado` | Sentado e apoiado, sem balançar. | Pegar os halteres do suporte, nunca do chão. | `rosca_scott_maquina` | CT |
| 🟡 | Rosca direta em pé<br>`rosca_direta_em_pe` | Em pé é fácil puxar com a lombar. | Costas na parede ou carga leve. | `rosca_scott_maquina` | CT |

### Tríceps

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Tríceps na polia com corda<br>`triceps_corda` | Carga leve com o tronco parado. | Um pé à frente, cotovelo colado no corpo. | `triceps_maquina` | CT |
| 🟢 | Tríceps na máquina sentado<br>`triceps_maquina` | Costas apoiadas. | Não travar o cotovelo no fim. | `triceps_corda` | CT |
| 🟡 | Tríceps francês acima da cabeça<br>`triceps_frances` | Braço acima da cabeça convida a arquear a lombar. | Sentado com encosto e carga leve. | `triceps_corda` | CT |

### Quadril e glúteo

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Ponte de glúteo no chão<br>`ponte_gluteo` | Fortalece o glúteo com esforço baixo na lombar. | Subir até alinhar tronco e coxa, sem arquear. | `abducao_deitado` | E07, E13 |
| 🟢 | Cadeira abdutora<br>`cadeira_abdutora` | Fortalece a lateral do quadril, que ajuda a aliviar a patela. | Costas no encosto, sem inclinar para a frente. | `abducao_deitado` | E13, E14 |
| 🟢 | Abertura de perna deitado de lado<br>`abducao_deitado` | Mesma função da abdutora, sem aparelho. | Quadril parado, perna um pouco para trás. | `cadeira_abdutora` | E13, E14 |
| 🟢 | Cadeira adutora<br>`cadeira_adutora` | Completa o trabalho do quadril, sentado e apoiado. | Abrir só até onde é confortável. | `ponte_gluteo` | CT |
| 🟡 | Elevação de quadril na máquina (hip thrust)<br>`hip_thrust_maquina` | Ótima para o glúteo, mas com carga é fácil arquear no topo. | Parar com o tronco reto e o queixo recolhido. | `ponte_gluteo` | CT |
| 🟡 | Coice de glúteo na polia<br>`coice_polia` | É fácil compensar com a lombar. | Amplitude curta e tronco apoiado. | `ponte_gluteo` | CT |
| 🔴 | Stiff ou levantamento romeno<br>`stiff` | Carrega a lombar com o tronco inclinado. | Não fazer nesta fase. | `cadeira_flexora`, `ponte_gluteo` | CT |
| 🔴 | Bom-dia com barra<br>`bom_dia` | Barra nas costas com o tronco inclinado. | Não fazer nesta fase. | `ponte_gluteo` | CT |
| 🔴 | Balanço com kettlebell (swing)<br>`kettlebell_swing` | Inclina e acelera o tronco com carga. | Não fazer nesta fase. | `ponte_gluteo` | CT |

### Frente da coxa (quadríceps)

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟡 | Leg press com amplitude curta<br>`leg_press_curto` | Fortalece a coxa sem peso em cima da coluna, desde que não desça muito. | Joelho dobra até 50° e não trava na subida. Quadril colado no banco, pés um pouco mais abertos que o quadril. Preferir máquina de pino. | `sentar_levantar_alto`, `ponte_gluteo` | E10, E11 |
| 🟡 | Cadeira extensora parada a 60°<br>`extensora_isometrica_60` | Nesse ângulo o cruzado anterior quase não recebe carga, e é por onde começa o tratamento do tendão da patela. | Segurar parado com o joelho a 60°. Dor até 3 de 10. | `leg_press_curto`, `cadeira_abdutora` | E10, E15 |
| 🟡 | Cadeira extensora na metade de baixo (90° a 45°)<br>`extensora_90_45` | Nessa faixa a patela sofre menos. | Subir só até 45°, sem esticar o resto. Dor até 3 de 10. | `extensora_isometrica_60`, `cadeira_abdutora` | E09, E12 |
| 🟡 | Sentar e levantar de banco alto<br>`sentar_levantar_alto` | É o agachamento do dia a dia, em amplitude curta. | Banco alto: joelho dobra até 45° e não avança muito além do pé. | `leg_press_curto`, `ponte_gluteo` | E09, E10 |
| 🟡 | Cadeirinha na parede, rasa<br>`isometria_parede` | Trabalha a coxa sem impacto, desde que seja rasa. | Joelho até 45°, pés bem à frente, 15 a 30 s. | `sentar_levantar_alto`, `ponte_gluteo` | E09, E10 |
| 🟡 | Subir degrau baixo (10 a 15 cm)<br>`subir_degrau_baixo` | Prepara a perna para escada, só com o peso do corpo. | Devagar e com apoio de mão. | `sentar_levantar_alto`, `ponte_gluteo` | CT |
| 🔴 | Cadeira extensora até esticar tudo, com carga<br>`extensora_completa` | Na parte final, a carga na patela e no cruzado anterior aumenta. | Não fazer nesta fase. | `extensora_isometrica_60`, `extensora_90_45`, `cadeira_abdutora` | E09, E10 |
| 🔴 | Leg press descendo tudo<br>`leg_press_profundo` | A carga na patela cresce com o joelho muito dobrado, e o quadril enrola e arredonda a lombar. | Não fazer nesta fase. | `leg_press_curto`, `ponte_gluteo` | E10, E11 |
| 🔴 | Agachamento livre com barra<br>`agachamento_barra` | O peso fica direto em cima da coluna. | Não fazer nesta fase. | `leg_press_curto`, `sentar_levantar_alto`, `ponte_gluteo` | CT |
| 🔴 | Agachamento na máquina hack<br>`agachamento_hack` | Peso nos ombros e joelho muito dobrado. | Não fazer nesta fase. | `leg_press_curto`, `ponte_gluteo` | CT |
| 🔴 | Afundo, passada e búlgaro<br>`afundo_passada` | Dobra muito o joelho com a carga em uma perna só. | Não fazer nesta fase. | `sentar_levantar_alto`, `abducao_deitado` | E10 |

### Parte de trás da coxa

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟡 | Cadeira flexora (sentado)<br>`cadeira_flexora` | Fortalece a parte de trás da coxa com as costas apoiadas. Amarela porque falta saber qual é o ligamento do joelho. | Carga leve. Se puxar ou formigar atrás da perna, parar. | `ponte_gluteo` | CT |
| 🟡 | Mesa flexora (de bruços)<br>`mesa_flexora` | De bruços é fácil arquear a lombar para puxar mais. | Quadril colado no banco e carga leve. | `cadeira_flexora`, `ponte_gluteo` | CT |

### Panturrilha

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Panturrilha sentado<br>`panturrilha_sentado` | Sem peso na coluna. | Descer devagar, sem tranco. | `panturrilha_leg_press` | CT |
| 🟡 | Panturrilha no leg press<br>`panturrilha_leg_press` | Boa opção, mas o joelho não pode travar. | Joelho levemente dobrado e carga leve. | `panturrilha_sentado` | CT |
| 🔴 | Panturrilha em pé na máquina<br>`panturrilha_em_pe_maquina` | O peso entra pelos ombros e desce pela coluna. | Não fazer nesta fase. | `panturrilha_sentado` | CT |

### Coluna e abdômen

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Bird dog (quatro apoios)<br>`bird_dog` | Treina os músculos das costas com esforço baixo. | Quadril parado, perna só até a linha do tronco. Colchonete dobrado embaixo do joelho. | `dead_bug`, `bird_dog_em_pe` | E07, E08 |
| 🟢 | Prancha lateral com joelhos no chão<br>`prancha_lateral_joelhos` | Fortalece a lateral do tronco com esforço moderado. | Corpo reto do joelho ao ombro, respirando normal. | `prancha_lateral_parede` | E07, E08 |
| 🟢 | Prancha lateral em pé na parede<br>`prancha_lateral_parede` | Versão mais leve, para quando ajoelhar incomoda. | Antebraço na parede, corpo reto. | `prancha_lateral_joelhos` | CT |
| 🟢 | Dead bug (barriga para cima)<br>`dead_bug` | Treina o abdômen com as costas apoiadas no chão. | Descer a perna só até a lombar começar a mexer. | `bird_dog` | E02, CT |
| 🟡 | Curl-up do McGill<br>`curl_up_mcgill` | Trabalha o abdômen com menos compressão que o abdominal comum. | Mão embaixo da lombar. Só cabeça e ombros saem do chão. | `dead_bug` | E06, E08 |
| 🟡 | Pallof press na polia<br>`pallof_press` | Treina o tronco a não girar. | Carga leve. Se o tronco girar, baixar a carga. | `dead_bug` | CT |
| 🟡 | Bird dog em pé com apoio<br>`bird_dog_em_pe` | Alternativa quando ajoelhar dói. Pede equilíbrio. | Uma mão na parede, movimento curto. | `dead_bug` | E22 |
| 🟡 | Prancha frontal<br>`prancha_frontal` | Se o quadril cai, a lombar arqueia. | Antebraços na bancada ou joelhos no chão, até 20 s. | `dead_bug` | CT |
| 🟡 | Prancha lateral com pernas esticadas<br>`prancha_lateral_completa` | Passo seguinte da prancha lateral. | Só depois de segurar 30 s com os joelhos no chão. | `prancha_lateral_joelhos` | E07 |
| 🔴 | Extensão no banco romano<br>`banco_romano` | Pede esforço alto da lombar. | Não fazer nesta fase. | `bird_dog` | E07 |
| 🔴 | Superman no chão<br>`superman` | Levanta braços e pernas juntos e pede esforço alto com a lombar arqueada. | Não fazer nesta fase. | `bird_dog` | E07 |
| 🔴 | Abdominal completo, canivete e infra<br>`abdominal_completo` | Dobra a coluna com mais compressão. | Não fazer nesta fase. | `dead_bug`, `curl_up_mcgill` | E06 |
| 🔴 | Giro russo e máquina de rotação<br>`giro_tronco` | Gira a coluna com carga. | Não fazer nesta fase. | `dead_bug`, `pallof_press` | CT |

### Mobilidade

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Gato-camelo<br>`gato_camelo` | Solta a coluna sem carga. | Devagar, sem forçar o fim do movimento. | `along_flexor_quadril` | CT |
| 🟢 | Alongamento da frente do quadril em pé<br>`along_flexor_quadril` | Alonga a frente do quadril sem precisar ajoelhar. | Contrair o glúteo e não arquear a lombar. | `gato_camelo` | CT |
| 🟡 | Alongamento de posterior deitado com faixa<br>`along_posterior_faixa` | Pode irritar o nervo se puxar demais. | Parar se formigar. | `gato_camelo` | CT |
| 🔴 | Encostar a mão no pé, em pé<br>`mao_no_pe` | Dobra a lombar até o limite. | Não fazer nesta fase. | `gato_camelo` | CT |

### Cardio

| Cor | Exercício | Por quê | Limite | Trocar por | Fonte |
|---|---|---|---|---|---|
| 🟢 | Bicicleta ergométrica<br>`bike` | Liberada para você, com carga pequena no joelho em intensidade moderada. | 20 a 30 min por dia, selim alto, giro leve e constante. | Nenhum | RM, E16, E17, E18 |
| 🔴 | Esteira (andar ou correr)<br>`esteira` | Ainda não liberada para você. | Só muda com liberação registrada pelo profissional. | `bike` | RM |
| 🔴 | Corrida, corda e saltos<br>`corrida_saltos` | Impacto. Só entram no fim da reabilitação. | Só muda com liberação registrada pelo profissional. | `bike` | RM, E15 |
| 🔴 | Elíptico<br>`eliptico` | Sem liberação registrada. | Só muda com liberação registrada pelo profissional. | `bike` | RM |
| 🔴 | Remo ergômetro<br>`remo_ergometro` | Dobra a lombar muitas vezes com carga. | Só muda com liberação registrada pelo profissional. | `bike` | CT |

## 5. O que muda em cada fase

O app nunca muda a cor nem a fase sozinho quando a data chega. Quem muda é o profissional. Na fase 2, o limite do leg press também pode subir de 50° para 60°.

| Fase | O que muda | Exercícios |
|---|---|---|
| 2, com OK do fisio | O plano passa a sugerir. Já são amarelos, então dá para escolher antes, com aviso de que é cedo | Remada baixa sentado no cabo; remada com um braço no cabo; remada invertida na barra ou TRX; barra fixa assistida; elevação de quadril na máquina; coice de glúteo na polia; subir degrau baixo; prancha lateral com pernas esticadas |
| 3, com novo OK | Vermelhos que o profissional pode reavaliar | Desenvolvimento em pé com barra ou halter; stiff ou levantamento romeno; cadeira extensora até esticar tudo; leg press descendo tudo; afundo, passada e búlgaro; panturrilha em pé na máquina; extensão no banco romano; superman no chão; encostar a mão no pé |
| Sem data | Vermelhos que só abrem com liberação explícita | Remada curvada com barra; remada cavalinho sem apoio no peito; levantamento terra; bom-dia com barra; balanço com kettlebell; agachamento livre com barra; agachamento na máquina hack; abdominal completo, canivete e infra; giro russo e máquina de rotação; esteira; corrida, corda e saltos; elíptico; remo ergômetro |

## 6. Academia sem o aparelho

1. Oferecer primeiro os substitutos da coluna "Trocar por", na ordem, filtrando pelo que a academia tem e pulando o que já está no treino do dia.
2. Se nenhum servir, mostrar os verdes do mesmo grupo.
3. Se ainda assim não houver, oferecer o item equivalente do treino em casa.
4. Preferir sempre máquina de pino a máquina de anilha.

## 7. Dados para importar

Uma linha por exercício. `joelho` é a faixa permitida em graus, sendo 0 a perna esticada.

| `fase` | Significado |
|---|---|
| `1` | Pode entrar no plano agora |
| `2` | Já é amarelo. O plano só sugere na fase 2, e o editor avisa que é cedo |
| `3` | Vermelho que o profissional pode reavaliar na fase 3 |
| `"medico"` | Vermelho que só abre com liberação explícita |

```json
[
  {"id": "supino_maquina", "nome": "Supino na máquina sentado", "grupo": "peito", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Costas apoiadas e nenhum peso descendo pela coluna.", "limite": "Lombar e glúteo encostados. Soltar o ar ao empurrar.", "troca": ["supino_inclinado_maquina", "flexao_inclinada"], "fontes": ["CT"]},
  {"id": "supino_inclinado_maquina", "nome": "Supino inclinado na máquina", "grupo": "peito", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Mesmo apoio do supino sentado.", "limite": "Não arquear para empurrar mais.", "troca": ["supino_maquina", "crucifixo_maquina"], "fontes": ["CT"]},
  {"id": "crucifixo_maquina", "nome": "Crucifixo na máquina (peck deck)", "grupo": "peito", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Isola o peito com as costas apoiadas.", "limite": "Abrir até a linha do ombro, sem forçar.", "troca": ["supino_inclinado_maquina", "supino_maquina"], "fontes": ["CT"]},
  {"id": "flexao_inclinada", "nome": "Flexão com as mãos na parede ou bancada", "grupo": "peito", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Carga baixa, dá para fazer em casa.", "limite": "Corpo reto da cabeça ao calcanhar. Quanto mais alto o apoio, mais leve.", "troca": ["supino_maquina"], "fontes": ["CT"]},
  {"id": "supino_halteres", "nome": "Supino com halteres", "grupo": "peito", "cor": "amarelo", "equipamento": "halter", "local": "academia", "fase": 1, "motivo": "O risco maior é pegar e devolver o halter.", "limite": "Alguém entrega e recebe. Nunca puxar do chão.", "troca": ["supino_maquina"], "fontes": ["CT"]},
  {"id": "supino_barra", "nome": "Supino reto com barra", "grupo": "peito", "cor": "amarelo", "equipamento": "barra", "local": "academia", "fase": 1, "motivo": "É fácil arquear a lombar para empurrar mais.", "limite": "Sem arco, esforço até 6, com ajudante.", "troca": ["supino_maquina"], "fontes": ["CT"]},
  {"id": "crossover_em_pe", "nome": "Crossover em pé na polia", "grupo": "peito", "cor": "amarelo", "equipamento": "polia", "local": "academia", "fase": 1, "motivo": "Em pé, o tronco precisa segurar o puxão do cabo.", "limite": "Carga leve, um pé à frente, tronco parado.", "troca": ["crucifixo_maquina"], "fontes": ["CT"]},
  {"id": "puxada_frontal", "nome": "Puxada na frente na polia alta", "grupo": "costas", "cor": "verde", "equipamento": "polia", "local": "academia", "fase": 1, "motivo": "Sentado, com a coxa presa e sem peso em cima da coluna.", "limite": "Puxar até o alto do peito sem jogar o tronco para trás.", "troca": ["remada_peito_apoiado"], "fontes": ["CT"]},
  {"id": "remada_peito_apoiado", "nome": "Remada com o peito apoiado", "grupo": "costas", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "O apoio no peito segura o tronco no lugar da lombar.", "limite": "Peito colado no apoio do começo ao fim.", "troca": ["puxada_frontal"], "fontes": ["E05", "CT"]},
  {"id": "crucifixo_inverso_maquina", "nome": "Crucifixo inverso na máquina", "grupo": "costas", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Trabalha o meio das costas e a parte de trás do ombro com o peito apoiado.", "limite": "Carga leve, sem tranco.", "troca": ["face_pull"], "fontes": ["CT"]},
  {"id": "remada_baixa", "nome": "Remada baixa sentado no cabo", "grupo": "costas", "cor": "amarelo", "equipamento": "polia", "local": "academia", "fase": 2, "motivo": "Sem apoio no peito, é fácil arredondar a lombar na volta.", "limite": "Tronco parado. O cabo não pode puxar você para a frente.", "troca": ["remada_peito_apoiado"], "fontes": ["CT"]},
  {"id": "remada_unilateral_cabo", "nome": "Remada com um braço no cabo", "grupo": "costas", "cor": "amarelo", "equipamento": "polia", "local": "academia", "fase": 2, "motivo": "O cabo tenta girar o tronco.", "limite": "Carga leve, quadril e ombros de frente.", "troca": ["remada_peito_apoiado"], "fontes": ["E05"]},
  {"id": "remada_invertida", "nome": "Remada invertida na barra ou TRX", "grupo": "costas", "cor": "amarelo", "equipamento": "corpo", "local": "academia", "fase": 2, "motivo": "Teve carga lombar baixa no estudo, mas exige segurar o corpo reto.", "limite": "Começar com o corpo quase em pé. Dobrar os joelhos se precisar.", "troca": ["remada_peito_apoiado"], "fontes": ["E05"]},
  {"id": "pulldown_braco_reto", "nome": "Pulldown com braço estendido", "grupo": "costas", "cor": "amarelo", "equipamento": "polia", "local": "academia", "fase": 1, "motivo": "Em pé e inclinado, a lombar trabalha para segurar.", "limite": "Carga leve, tronco quase reto.", "troca": ["puxada_frontal"], "fontes": ["CT"]},
  {"id": "barra_assistida", "nome": "Barra fixa assistida (graviton)", "grupo": "costas", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 2, "motivo": "Subir e descer do aparelho pede cuidado, e o apoio de joelho pode incomodar a patela.", "limite": "Usar o degrau, nunca pular.", "troca": ["puxada_frontal"], "fontes": ["CT"]},
  {"id": "remada_curvada", "nome": "Remada curvada com barra", "grupo": "costas", "cor": "vermelho", "equipamento": "barra", "local": "academia", "fase": "medico", "motivo": "Foi a remada com maior carga na lombar entre as três testadas.", "limite": "Não fazer nesta fase.", "troca": ["remada_peito_apoiado"], "fontes": ["E05"]},
  {"id": "remada_cavalinho_livre", "nome": "Remada cavalinho sem apoio no peito", "grupo": "costas", "cor": "vermelho", "equipamento": "barra", "local": "academia", "fase": "medico", "motivo": "Mesma posição inclinada da remada curvada.", "limite": "Não fazer nesta fase.", "troca": ["remada_peito_apoiado"], "fontes": ["E05", "CT"]},
  {"id": "levantamento_terra", "nome": "Levantamento terra", "grupo": "costas", "cor": "vermelho", "equipamento": "barra", "local": "academia", "fase": "medico", "motivo": "Carga alta com o tronco inclinado.", "limite": "Não fazer nesta fase.", "troca": ["remada_peito_apoiado", "ponte_gluteo"], "fontes": ["CT"]},
  {"id": "elevacao_lateral_sentado", "nome": "Elevação lateral sentado com encosto", "grupo": "ombros", "cor": "verde", "equipamento": "halter", "local": "academia", "fase": 1, "motivo": "Carga leve e costas apoiadas.", "limite": "Subir até a altura do ombro. Pegar os halteres do suporte, nunca do chão.", "troca": ["face_pull"], "fontes": ["CT"]},
  {"id": "face_pull", "nome": "Face pull na polia", "grupo": "ombros", "cor": "verde", "equipamento": "polia", "local": "academia", "fase": 1, "motivo": "Fortalece a parte de trás do ombro com carga leve.", "limite": "Um pé à frente, tronco parado, puxar até a altura do rosto.", "troca": ["crucifixo_inverso_maquina"], "fontes": ["CT"]},
  {"id": "rotacao_externa", "nome": "Rotação externa com elástico ou polia", "grupo": "ombros", "cor": "verde", "equipamento": "polia", "local": "ambos", "fase": 1, "motivo": "Carga bem baixa, sem efeito na lombar.", "limite": "Cotovelo colado no corpo.", "troca": ["face_pull"], "fontes": ["CT"]},
  {"id": "desenvolvimento_maquina", "nome": "Desenvolvimento na máquina com encosto", "grupo": "ombros", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Peso acima da cabeça comprime a coluna. Encosto e carga leve reduzem isso.", "limite": "Esforço até 6, sem arquear, descer só até a altura da orelha.", "troca": ["elevacao_lateral_sentado"], "fontes": ["CT"]},
  {"id": "elevacao_lateral_em_pe", "nome": "Elevação lateral em pé", "grupo": "ombros", "cor": "amarelo", "equipamento": "halter", "local": "academia", "fase": 1, "motivo": "É fácil balançar o tronco.", "limite": "Carga leve, joelhos soltos, sem impulso.", "troca": ["elevacao_lateral_sentado"], "fontes": ["CT"]},
  {"id": "desenvolvimento_em_pe", "nome": "Desenvolvimento em pé com barra ou halter", "grupo": "ombros", "cor": "vermelho", "equipamento": "barra", "local": "academia", "fase": 3, "motivo": "Peso acima da cabeça sem encosto.", "limite": "Não fazer nesta fase.", "troca": ["elevacao_lateral_sentado"], "fontes": ["CT"]},
  {"id": "rosca_scott_maquina", "nome": "Rosca Scott na máquina", "grupo": "biceps", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Braço e peito apoiados, o tronco não participa.", "limite": "Não esticar o cotovelo com tranco.", "troca": ["rosca_martelo_sentado"], "fontes": ["CT"]},
  {"id": "rosca_martelo_sentado", "nome": "Rosca martelo sentado com encosto", "grupo": "biceps", "cor": "verde", "equipamento": "halter", "local": "academia", "fase": 1, "motivo": "Sentado e apoiado, sem balançar.", "limite": "Pegar os halteres do suporte, nunca do chão.", "troca": ["rosca_scott_maquina"], "fontes": ["CT"]},
  {"id": "rosca_direta_em_pe", "nome": "Rosca direta em pé", "grupo": "biceps", "cor": "amarelo", "equipamento": "barra", "local": "academia", "fase": 1, "motivo": "Em pé é fácil puxar com a lombar.", "limite": "Costas na parede ou carga leve.", "troca": ["rosca_scott_maquina"], "fontes": ["CT"]},
  {"id": "triceps_corda", "nome": "Tríceps na polia com corda", "grupo": "triceps", "cor": "verde", "equipamento": "polia", "local": "academia", "fase": 1, "motivo": "Carga leve com o tronco parado.", "limite": "Um pé à frente, cotovelo colado no corpo.", "troca": ["triceps_maquina"], "fontes": ["CT"]},
  {"id": "triceps_maquina", "nome": "Tríceps na máquina sentado", "grupo": "triceps", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Costas apoiadas.", "limite": "Não travar o cotovelo no fim.", "troca": ["triceps_corda"], "fontes": ["CT"]},
  {"id": "triceps_frances", "nome": "Tríceps francês acima da cabeça", "grupo": "triceps", "cor": "amarelo", "equipamento": "halter", "local": "academia", "fase": 1, "motivo": "Braço acima da cabeça convida a arquear a lombar.", "limite": "Sentado com encosto e carga leve.", "troca": ["triceps_corda"], "fontes": ["CT"]},
  {"id": "ponte_gluteo", "nome": "Ponte de glúteo no chão", "grupo": "quadril", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Fortalece o glúteo com esforço baixo na lombar.", "limite": "Subir até alinhar tronco e coxa, sem arquear.", "troca": ["abducao_deitado"], "fontes": ["E07", "E13"]},
  {"id": "cadeira_abdutora", "nome": "Cadeira abdutora", "grupo": "quadril", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Fortalece a lateral do quadril, que ajuda a aliviar a patela.", "limite": "Costas no encosto, sem inclinar para a frente.", "troca": ["abducao_deitado"], "fontes": ["E13", "E14"]},
  {"id": "abducao_deitado", "nome": "Abertura de perna deitado de lado", "grupo": "quadril", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Mesma função da abdutora, sem aparelho.", "limite": "Quadril parado, perna um pouco para trás.", "troca": ["cadeira_abdutora"], "fontes": ["E13", "E14"]},
  {"id": "cadeira_adutora", "nome": "Cadeira adutora", "grupo": "quadril", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Completa o trabalho do quadril, sentado e apoiado.", "limite": "Abrir só até onde é confortável.", "troca": ["ponte_gluteo"], "fontes": ["CT"]},
  {"id": "hip_thrust_maquina", "nome": "Elevação de quadril na máquina (hip thrust)", "grupo": "quadril", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 2, "motivo": "Ótima para o glúteo, mas com carga é fácil arquear no topo.", "limite": "Parar com o tronco reto e o queixo recolhido.", "troca": ["ponte_gluteo"], "fontes": ["CT"]},
  {"id": "coice_polia", "nome": "Coice de glúteo na polia", "grupo": "quadril", "cor": "amarelo", "equipamento": "polia", "local": "academia", "fase": 2, "motivo": "É fácil compensar com a lombar.", "limite": "Amplitude curta e tronco apoiado.", "troca": ["ponte_gluteo"], "fontes": ["CT"]},
  {"id": "stiff", "nome": "Stiff ou levantamento romeno", "grupo": "quadril", "cor": "vermelho", "equipamento": "barra", "local": "academia", "fase": 3, "motivo": "Carrega a lombar com o tronco inclinado.", "limite": "Não fazer nesta fase.", "troca": ["cadeira_flexora", "ponte_gluteo"], "fontes": ["CT"]},
  {"id": "bom_dia", "nome": "Bom-dia com barra", "grupo": "quadril", "cor": "vermelho", "equipamento": "barra", "local": "academia", "fase": "medico", "motivo": "Barra nas costas com o tronco inclinado.", "limite": "Não fazer nesta fase.", "troca": ["ponte_gluteo"], "fontes": ["CT"]},
  {"id": "kettlebell_swing", "nome": "Balanço com kettlebell (swing)", "grupo": "quadril", "cor": "vermelho", "equipamento": "halter", "local": "academia", "fase": "medico", "motivo": "Inclina e acelera o tronco com carga.", "limite": "Não fazer nesta fase.", "troca": ["ponte_gluteo"], "fontes": ["CT"]},
  {"id": "leg_press_curto", "nome": "Leg press com amplitude curta", "grupo": "quadriceps", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 1, "joelho": [0, 50], "motivo": "Fortalece a coxa sem peso em cima da coluna, desde que não desça muito.", "limite": "Joelho dobra até 50° e não trava na subida. Quadril colado no banco, pés um pouco mais abertos que o quadril. Preferir máquina de pino.", "troca": ["sentar_levantar_alto", "ponte_gluteo"], "fontes": ["E10", "E11"]},
  {"id": "extensora_isometrica_60", "nome": "Cadeira extensora parada a 60°", "grupo": "quadriceps", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 1, "joelho": [60, 60], "motivo": "Nesse ângulo o cruzado anterior quase não recebe carga, e é por onde começa o tratamento do tendão da patela.", "limite": "Segurar parado com o joelho a 60°. Dor até 3 de 10.", "troca": ["leg_press_curto", "cadeira_abdutora"], "fontes": ["E10", "E15"]},
  {"id": "extensora_90_45", "nome": "Cadeira extensora na metade de baixo (90° a 45°)", "grupo": "quadriceps", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 1, "joelho": [45, 90], "motivo": "Nessa faixa a patela sofre menos.", "limite": "Subir só até 45°, sem esticar o resto. Dor até 3 de 10.", "troca": ["extensora_isometrica_60", "cadeira_abdutora"], "fontes": ["E09", "E12"]},
  {"id": "sentar_levantar_alto", "nome": "Sentar e levantar de banco alto", "grupo": "quadriceps", "cor": "amarelo", "equipamento": "corpo", "local": "ambos", "fase": 1, "joelho": [0, 45], "motivo": "É o agachamento do dia a dia, em amplitude curta.", "limite": "Banco alto: joelho dobra até 45° e não avança muito além do pé.", "troca": ["leg_press_curto", "ponte_gluteo"], "fontes": ["E09", "E10"]},
  {"id": "isometria_parede", "nome": "Cadeirinha na parede, rasa", "grupo": "quadriceps", "cor": "amarelo", "equipamento": "corpo", "local": "ambos", "fase": 1, "joelho": [0, 45], "motivo": "Trabalha a coxa sem impacto, desde que seja rasa.", "limite": "Joelho até 45°, pés bem à frente, 15 a 30 s.", "troca": ["sentar_levantar_alto", "ponte_gluteo"], "fontes": ["E09", "E10"]},
  {"id": "subir_degrau_baixo", "nome": "Subir degrau baixo (10 a 15 cm)", "grupo": "quadriceps", "cor": "amarelo", "equipamento": "corpo", "local": "ambos", "fase": 2, "motivo": "Prepara a perna para escada, só com o peso do corpo.", "limite": "Devagar e com apoio de mão.", "troca": ["sentar_levantar_alto", "ponte_gluteo"], "fontes": ["CT"]},
  {"id": "extensora_completa", "nome": "Cadeira extensora até esticar tudo, com carga", "grupo": "quadriceps", "cor": "vermelho", "equipamento": "máquina", "local": "academia", "fase": 3, "motivo": "Na parte final, a carga na patela e no cruzado anterior aumenta.", "limite": "Não fazer nesta fase.", "troca": ["extensora_isometrica_60", "extensora_90_45", "cadeira_abdutora"], "fontes": ["E09", "E10"]},
  {"id": "leg_press_profundo", "nome": "Leg press descendo tudo", "grupo": "quadriceps", "cor": "vermelho", "equipamento": "máquina", "local": "academia", "fase": 3, "motivo": "A carga na patela cresce com o joelho muito dobrado, e o quadril enrola e arredonda a lombar.", "limite": "Não fazer nesta fase.", "troca": ["leg_press_curto", "ponte_gluteo"], "fontes": ["E10", "E11"]},
  {"id": "agachamento_barra", "nome": "Agachamento livre com barra", "grupo": "quadriceps", "cor": "vermelho", "equipamento": "barra", "local": "academia", "fase": "medico", "motivo": "O peso fica direto em cima da coluna.", "limite": "Não fazer nesta fase.", "troca": ["leg_press_curto", "sentar_levantar_alto", "ponte_gluteo"], "fontes": ["CT"]},
  {"id": "agachamento_hack", "nome": "Agachamento na máquina hack", "grupo": "quadriceps", "cor": "vermelho", "equipamento": "máquina", "local": "academia", "fase": "medico", "motivo": "Peso nos ombros e joelho muito dobrado.", "limite": "Não fazer nesta fase.", "troca": ["leg_press_curto", "ponte_gluteo"], "fontes": ["CT"]},
  {"id": "afundo_passada", "nome": "Afundo, passada e búlgaro", "grupo": "quadriceps", "cor": "vermelho", "equipamento": "corpo", "local": "ambos", "fase": 3, "motivo": "Dobra muito o joelho com a carga em uma perna só.", "limite": "Não fazer nesta fase.", "troca": ["sentar_levantar_alto", "abducao_deitado"], "fontes": ["E10"]},
  {"id": "cadeira_flexora", "nome": "Cadeira flexora (sentado)", "grupo": "posterior", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Fortalece a parte de trás da coxa com as costas apoiadas. Amarela porque falta saber qual é o ligamento do joelho.", "limite": "Carga leve. Se puxar ou formigar atrás da perna, parar.", "troca": ["ponte_gluteo"], "fontes": ["CT"]},
  {"id": "mesa_flexora", "nome": "Mesa flexora (de bruços)", "grupo": "posterior", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "De bruços é fácil arquear a lombar para puxar mais.", "limite": "Quadril colado no banco e carga leve.", "troca": ["cadeira_flexora", "ponte_gluteo"], "fontes": ["CT"]},
  {"id": "panturrilha_sentado", "nome": "Panturrilha sentado", "grupo": "panturrilha", "cor": "verde", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Sem peso na coluna.", "limite": "Descer devagar, sem tranco.", "troca": ["panturrilha_leg_press"], "fontes": ["CT"]},
  {"id": "panturrilha_leg_press", "nome": "Panturrilha no leg press", "grupo": "panturrilha", "cor": "amarelo", "equipamento": "máquina", "local": "academia", "fase": 1, "motivo": "Boa opção, mas o joelho não pode travar.", "limite": "Joelho levemente dobrado e carga leve.", "troca": ["panturrilha_sentado"], "fontes": ["CT"]},
  {"id": "panturrilha_em_pe_maquina", "nome": "Panturrilha em pé na máquina", "grupo": "panturrilha", "cor": "vermelho", "equipamento": "máquina", "local": "academia", "fase": 3, "motivo": "O peso entra pelos ombros e desce pela coluna.", "limite": "Não fazer nesta fase.", "troca": ["panturrilha_sentado"], "fontes": ["CT"]},
  {"id": "bird_dog", "nome": "Bird dog (quatro apoios)", "grupo": "coluna", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Treina os músculos das costas com esforço baixo.", "limite": "Quadril parado, perna só até a linha do tronco. Colchonete dobrado embaixo do joelho.", "troca": ["dead_bug", "bird_dog_em_pe"], "fontes": ["E07", "E08"]},
  {"id": "prancha_lateral_joelhos", "nome": "Prancha lateral com joelhos no chão", "grupo": "coluna", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Fortalece a lateral do tronco com esforço moderado.", "limite": "Corpo reto do joelho ao ombro, respirando normal.", "troca": ["prancha_lateral_parede"], "fontes": ["E07", "E08"]},
  {"id": "prancha_lateral_parede", "nome": "Prancha lateral em pé na parede", "grupo": "coluna", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Versão mais leve, para quando ajoelhar incomoda.", "limite": "Antebraço na parede, corpo reto.", "troca": ["prancha_lateral_joelhos"], "fontes": ["CT"]},
  {"id": "dead_bug", "nome": "Dead bug (barriga para cima)", "grupo": "coluna", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Treina o abdômen com as costas apoiadas no chão.", "limite": "Descer a perna só até a lombar começar a mexer.", "troca": ["bird_dog"], "fontes": ["E02", "CT"]},
  {"id": "curl_up_mcgill", "nome": "Curl-up do McGill", "grupo": "coluna", "cor": "amarelo", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Trabalha o abdômen com menos compressão que o abdominal comum.", "limite": "Mão embaixo da lombar. Só cabeça e ombros saem do chão.", "troca": ["dead_bug"], "fontes": ["E06", "E08"]},
  {"id": "pallof_press", "nome": "Pallof press na polia", "grupo": "coluna", "cor": "amarelo", "equipamento": "polia", "local": "academia", "fase": 1, "motivo": "Treina o tronco a não girar.", "limite": "Carga leve. Se o tronco girar, baixar a carga.", "troca": ["dead_bug"], "fontes": ["CT"]},
  {"id": "bird_dog_em_pe", "nome": "Bird dog em pé com apoio", "grupo": "coluna", "cor": "amarelo", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Alternativa quando ajoelhar dói. Pede equilíbrio.", "limite": "Uma mão na parede, movimento curto.", "troca": ["dead_bug"], "fontes": ["E22"]},
  {"id": "prancha_frontal", "nome": "Prancha frontal", "grupo": "coluna", "cor": "amarelo", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Se o quadril cai, a lombar arqueia.", "limite": "Antebraços na bancada ou joelhos no chão, até 20 s.", "troca": ["dead_bug"], "fontes": ["CT"]},
  {"id": "prancha_lateral_completa", "nome": "Prancha lateral com pernas esticadas", "grupo": "coluna", "cor": "amarelo", "equipamento": "corpo", "local": "ambos", "fase": 2, "motivo": "Passo seguinte da prancha lateral.", "limite": "Só depois de segurar 30 s com os joelhos no chão.", "troca": ["prancha_lateral_joelhos"], "fontes": ["E07"]},
  {"id": "banco_romano", "nome": "Extensão no banco romano", "grupo": "coluna", "cor": "vermelho", "equipamento": "corpo", "local": "academia", "fase": 3, "motivo": "Pede esforço alto da lombar.", "limite": "Não fazer nesta fase.", "troca": ["bird_dog"], "fontes": ["E07"]},
  {"id": "superman", "nome": "Superman no chão", "grupo": "coluna", "cor": "vermelho", "equipamento": "corpo", "local": "ambos", "fase": 3, "motivo": "Levanta braços e pernas juntos e pede esforço alto com a lombar arqueada.", "limite": "Não fazer nesta fase.", "troca": ["bird_dog"], "fontes": ["E07"]},
  {"id": "abdominal_completo", "nome": "Abdominal completo, canivete e infra", "grupo": "coluna", "cor": "vermelho", "equipamento": "corpo", "local": "ambos", "fase": "medico", "motivo": "Dobra a coluna com mais compressão.", "limite": "Não fazer nesta fase.", "troca": ["dead_bug", "curl_up_mcgill"], "fontes": ["E06"]},
  {"id": "giro_tronco", "nome": "Giro russo e máquina de rotação", "grupo": "coluna", "cor": "vermelho", "equipamento": "máquina", "local": "academia", "fase": "medico", "motivo": "Gira a coluna com carga.", "limite": "Não fazer nesta fase.", "troca": ["dead_bug", "pallof_press"], "fontes": ["CT"]},
  {"id": "gato_camelo", "nome": "Gato-camelo", "grupo": "mobilidade", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Solta a coluna sem carga.", "limite": "Devagar, sem forçar o fim do movimento.", "troca": ["along_flexor_quadril"], "fontes": ["CT"]},
  {"id": "along_flexor_quadril", "nome": "Alongamento da frente do quadril em pé", "grupo": "mobilidade", "cor": "verde", "equipamento": "corpo", "local": "ambos", "fase": 1, "motivo": "Alonga a frente do quadril sem precisar ajoelhar.", "limite": "Contrair o glúteo e não arquear a lombar.", "troca": ["gato_camelo"], "fontes": ["CT"]},
  {"id": "along_posterior_faixa", "nome": "Alongamento de posterior deitado com faixa", "grupo": "mobilidade", "cor": "amarelo", "equipamento": "elástico", "local": "ambos", "fase": 1, "motivo": "Pode irritar o nervo se puxar demais.", "limite": "Parar se formigar.", "troca": ["gato_camelo"], "fontes": ["CT"]},
  {"id": "mao_no_pe", "nome": "Encostar a mão no pé, em pé", "grupo": "mobilidade", "cor": "vermelho", "equipamento": "corpo", "local": "ambos", "fase": 3, "motivo": "Dobra a lombar até o limite.", "limite": "Não fazer nesta fase.", "troca": ["gato_camelo"], "fontes": ["CT"]},
  {"id": "bike", "nome": "Bicicleta ergométrica", "grupo": "cardio", "cor": "verde", "equipamento": "máquina", "local": "ambos", "fase": 1, "motivo": "Liberada para você, com carga pequena no joelho em intensidade moderada.", "limite": "20 a 30 min por dia, selim alto, giro leve e constante.", "troca": [], "fontes": ["RM", "E16", "E17", "E18"]},
  {"id": "esteira", "nome": "Esteira (andar ou correr)", "grupo": "cardio", "cor": "vermelho", "equipamento": "máquina", "local": "academia", "fase": "medico", "motivo": "Ainda não liberada para você.", "limite": "Só muda com liberação registrada pelo profissional.", "troca": ["bike"], "fontes": ["RM"]},
  {"id": "corrida_saltos", "nome": "Corrida, corda e saltos", "grupo": "cardio", "cor": "vermelho", "equipamento": "corpo", "local": "ambos", "fase": "medico", "motivo": "Impacto. Só entram no fim da reabilitação.", "limite": "Só muda com liberação registrada pelo profissional.", "troca": ["bike"], "fontes": ["RM", "E15"]},
  {"id": "eliptico", "nome": "Elíptico", "grupo": "cardio", "cor": "vermelho", "equipamento": "máquina", "local": "academia", "fase": "medico", "motivo": "Sem liberação registrada.", "limite": "Só muda com liberação registrada pelo profissional.", "troca": ["bike"], "fontes": ["RM"]},
  {"id": "remo_ergometro", "nome": "Remo ergômetro", "grupo": "cardio", "cor": "vermelho", "equipamento": "máquina", "local": "academia", "fase": "medico", "motivo": "Dobra a lombar muitas vezes com carga.", "limite": "Só muda com liberação registrada pelo profissional.", "troca": ["bike"], "fontes": ["CT"]}
]
```
