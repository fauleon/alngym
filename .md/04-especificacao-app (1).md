# 04. Especificação para o app

Arquivo 4 de 4. **Versão 1.1.** Para devs, UX, QA e SRE.

## 0. Leia primeiro

- **Base:** a análise de melhorias de 16/12/2026 (commit 11d5bcf) e o pedido do Felipe. O código não foi visto para escrever isto. Nomes de tabela, rota e tela são propostas. Se já existe algo equivalente no repositório, usar o que existe.
- **Quem decide:** o motor de regras clínicas do servidor continua dono da decisão. Esta entrega acrescenta dados, telas e validações.
- **Conteúdo:** treino no arquivo 01, exercícios e cores no 02, fontes no 03. Os três têm JSON pronto para importar.
- **Aprovação:** o conteúdo clínico ainda não foi validado por fisioterapeuta ou médico. No app, a ficha mostra "Aguardando confirmação do profissional" até alguém confirmar.

## 1. Problema e resultado

**Hoje, segundo o Felipe:**
- Só a segunda mostra treino de força, de peito. Nos outros dias aparece apenas bicicleta.
- Não dá para editar o treino dentro do app.
- Existe um único treino pronto, e ele precisa melhorar.

**Depois desta entrega:**
- De segunda a sábado, todo dia tem força, bloco de coluna e bicicleta de 20 a 30 min.
- O Felipe edita o próprio treino sem depender de dev, e o servidor impede erro perigoso.
- Há treinos prontos para escolher, com cor, motivo, limite e fonte em cada exercício.
- Dia de chuva tem treino em casa.

**Fora desta entrega:** relógio, vídeo de exercício, mensagens com profissional, dieta e treinos para outros perfis clínicos.

## 2. Entrega 0: colocar o treino novo no ar com o que já existe

Dá para cadastrar a ficha de 6 dias pelo fluxo atual de publicar ficha, sem tela nova. Antes, descobrir por que hoje só aparece bicicleta:

1. Existem itens de terça a sábado na versão publicada?
2. O filtro está escondendo exercício amarelo ou sem liberação, e sobra só a bicicleta?
3. O dia da semana é gravado de 0 a 6 e lido de 1 a 7?
4. Exercício sem aparelho na academia atual some da lista, em vez de virar amarelo?

Se a causa for a 2 ou a 4, o treino novo vai sumir do mesmo jeito. Corrigir primeiro, com um teste que reproduza o problema.

## 3. Regras que não podem quebrar

Cada uma precisa de pelo menos um teste automatizado no servidor.

| Código | Regra |
|---|---|
| INV-01 | Exercício vermelho nunca entra em ficha publicada, seja por edição, modelo, troca no treino ou chamada direta à API |
| INV-02 | A cor é calculada no servidor. O front só mostra |
| INV-03 | O aluno pode restringir, nunca afrouxar. Só decisão de profissional, com nome, data e validade, libera algo |
| INV-04 | Todo dia de treino na ficha tem pelo menos 1 exercício de força e 1 bloco de bicicleta. Só no treino em casa a bicicleta é opcional |
| INV-05 | A bicicleta prescrita fica dentro do limite liberado do aluno (hoje, 20 a 30 min). O que foi feito é registrado como foi, mesmo que sejam 12 min |
| INV-06 | Esteira, corrida, salto, elíptico e remo ergômetro ficam bloqueados até liberação registrada |
| INV-07 | Limite de ângulo e teto de esforço fazem parte do exercício. Aparecem sempre, e o aluno não aumenta |
| INV-08 | Editar cria versão nova. Versão publicada não muda. Treino em andamento termina na versão em que começou. Histórico não é reescrito |
| INV-09 | "Sem resposta" nunca vira "sem sintomas". Sem resposta, só os verdes |
| INV-10 | Um dia nunca fica só com bicicleta em silêncio. Se o filtro tirou tudo, a tela diz o motivo e oferece verdes |
| INV-11 | Toda cor mostra motivo, limite e fonte |
| INV-12 | Dado de saúde não vai para log, push, analytics nem monitoramento de erro |

## 4. Editor de treino

### 4.1 O que dá para editar

| Ação do aluno | Permissão | Comportamento |
|---|---|---|
| Mudar nome do treino, ordem, descanso ou anotação | Livre | Salva no rascunho |
| Mudar repetições ou tempo dentro da faixa | Livre | Salva no rascunho |
| Diminuir séries, carga ou esforço | Livre | Salva no rascunho |
| Trocar por exercício verde do mesmo grupo ou da lista "Trocar por" | Livre | Sugere a lista primeiro, na ordem |
| Mudar a bicicleta entre 20 e 30 min | Livre | Mostra quanto é antes e quanto é depois da força |
| Trocar dois dias de lugar | Livre, com aviso | Avisa se os dois dias de pernas ficarem seguidos |
| Adicionar ou trocar por exercício amarelo | Com aviso | Mostra o limite e pede "Entendi o limite". Fica marcado para o profissional ver |
| Adicionar amarelo de fase 2 antes da fase 2 | Com aviso | "O plano sugere este exercício mais para a frente." Fica marcado para o profissional ver |
| Passar de 3 para 4 séries ou mais | Com aviso | Pede confirmação. Fica marcado para o profissional ver |
| Remover exercício | Livre, com checagem | Bloqueia se for o último de força do dia. Avisa se for o último de coluna |
| Adicionar exercício vermelho | Bloqueado | Mostra motivo, fonte e substitutos |
| Aumentar ângulo do joelho ou teto de esforço | Bloqueado | Só profissional |
| Bicicleta acima de 30 min, ou remover a bicicleta | Bloqueado | No dia, dá para registrar "não fiz" |

### 4.2 Caminho da edição

1. Na tela do dia, tocar em **Editar**. O servidor abre um rascunho a partir da versão publicada. Só existe um rascunho por ficha.
2. Cada mudança salva sozinha no rascunho. A ficha publicada continua valendo.
3. **Conferir** chama a validação do servidor e mostra o antes e o depois, com erros e avisos.
4. **Publicar** cria a versão nova. Aparece "Treino atualizado" com **Desfazer**.
5. Desfazer publica de novo o conteúdo da versão anterior, como versão nova. Nada é apagado.

Editar a ficha precisa de internet. Fazer o treino, não: a execução segue na fila de envio que já existe em parte.

### 4.3 Trocar durante o treino

Ao tocar em **Trocar** no meio do treino, o app pergunta: **Só hoje** ou **Sempre**.
- "Só hoje" grava a troca na sessão e não mexe na ficha.
- "Sempre" abre o rascunho com a troca feita. O treino em andamento segue na versão em que começou.

### 4.4 Tela do editor

```
‹ Quarta: Pernas A                    RASCUNHO
------------------------------------------------
Bicicleta antes                          8 min
------------------------------------------------
= [verde]   Ponte de glúteo               ★  ...
            3 x 12, descanso 60 s
= [amarelo] Cadeira flexora                  ...
            3 x 10 a 12, descanso 90 s
            Limite: carga leve
= [amarelo] Leg press com amplitude curta    ...
            3 x 10 a 12, descanso 120 s
            Limite: joelho até 50°
+ Adicionar exercício
------------------------------------------------
Bicicleta depois                        12 min
------------------------------------------------
[ Descartar ]                     [ Conferir ]
```

`=` arrasta para mudar a ordem, com alternativa "Mover para cima / para baixo" no menu `...`, porque arrastar não funciona bem com leitor de tela.

### 4.5 Textos

O tom é neutro. Evitar "proibido", "perigoso" e "coluna frágil". Vermelho é "agora não".

| Situação | Texto |
|---|---|
| Tentou adicionar vermelho | "Agachamento livre com barra está vermelho para você agora. Motivo: o peso fica direto em cima da coluna. Que tal um destes?" |
| Adicionou amarelo | "Fazer com precaução. Joelho até 50°, sem travar na subida. [Entendi o limite]" |
| Passou do limite da bicicleta | "Seu limite liberado é de 30 min por dia." |
| Editou em outro aparelho | "Seu treino mudou em outro aparelho. Ver a versão nova ou continuar com esta?" |
| Filtro tirou tudo do dia | "Nenhum exercício de força está liberado hoje. Veja o motivo e escolha uma alternativa verde." |
| Dias perdidos | "Segunda e terça já passaram, tudo bem. Hoje é Pernas A." |
| Conteúdo sem validação | "Aguardando confirmação do seu profissional." |

## 5. Treinos prontos

| Modelo | `slug` | Para quando |
|---|---|---|
| Coluna e joelhos, 6 dias | `coluna-joelhos-6d` | Padrão, segunda a sábado |
| Coluna e joelhos, 5 dias | `coluna-joelhos-5d` | Semana de segunda a sexta |
| Em casa | `coluna-joelhos-casa` | Chuva, feriado ou academia fechada |

**Versão curta** é um botão na tela do dia ("Tenho pouco tempo"). Mostra só os itens ★ e a bicicleta. Não é um modelo separado.

Regras:
1. Modelo é versionado e não muda depois de publicado. "Usar este treino" **copia** para um rascunho do aluno.
2. Na cópia, o servidor recalcula as cores para aquele aluno. Item que ficou vermelho é trocado pelo primeiro substituto permitido, e a tela mostra o que mudou.
3. Cada modelo tem `perfil_alvo`. Para aluno com perfil diferente, aparece como "Não indicado para o seu perfil" e só um profissional pode aplicar.
4. Versão nova de um modelo nunca altera ficha em uso. O app só avisa: "Há uma versão nova deste treino. Ver o que mudou?"
5. A mesma estrutura serve depois para o profissional salvar os próprios modelos (item 3.2 da lista de melhorias). Não é escopo agora.

## 6. Semana, dia perdido e chuva

```
Semana 1 de 4                       14 a 19 dez
------------------------------------------------
SEG 14  Peito e tríceps              não feito
TER 15  Costas e bíceps              não feito
QUA 16  Pernas A                     HOJE
QUI 17  Ombros e dia da coluna
SEX 18  Pernas B
SÁB 19  Corpo todo leve
------------------------------------------------
[ Treinar agora ]
[ Hoje não vou à academia ]
```

**Estados do dia:** planejado, em andamento, feito, feito em casa, parcial, não feito, movido.

1. "Não feito" é calculado na leitura: a data passou e não há sessão. Não precisa de tarefa agendada.
2. "Hoje" usa o fuso America/Sao_Paulo, no servidor e no app.
3. Dia perdido não acumula. Nunca juntar dois treinos nem somar a bicicleta de dois dias.
4. Dá para mover um treino dentro da mesma semana. Se os dois dias de pernas ficarem com menos de 48 h, avisar.
5. Começar no meio da semana é normal. Os dias anteriores ficam "não feito", sem alerta e sem cobrança.
6. **Hoje não vou à academia** abre três opções: Treinar em casa, Mover para outro dia, Registrar que não fui.

**Cuidado com a virada do ano.** A semana de 28/12/2026 a 02/01/2027 atravessa o ano e é a semana 53 no padrão ISO. Identificar a semana pela data da segunda-feira, nunca pelo número.

## 7. Bloco da bicicleta

- Faz parte de todo dia de treino. O padrão é 8 min antes e o restante depois.
- Guarda separado o planejado e o feito: minutos, esforço de 0 a 10 e dor no joelho.
- Mostra sempre a instrução: "Banco alto, joelho quase esticado embaixo, giro leve. Dá para conversar."
- Aceita um só trecho de 20 a 30 min, para quem preferir.
- O limite vem do perfil do aluno, porque muda quando o profissional liberar mais. Não colocar 20 e 30 como regra fixa no banco.

## 8. "Como você está" define o modo do dia

Reaproveitar a tela que já existe. A tabela de decisão completa está na seção 8 do arquivo 01.

| Modo | Efeito no treino do dia |
|---|---|
| `normal` | Treino completo |
| `leve_pernas` | Remove os amarelos de perna |
| `leve` | Só verdes, 2 séries, esforço até 5, bicicleta de 20 min |
| `parar` | Sem treino. Orienta a falar com o profissional |
| `emergencia` | Tela cheia com orientação de pronto-socorro e botão para ligar 192 |
| `nao_avaliado` | Só verdes, com lembrete para responder |

Se mais de uma linha se aplica, vale a mais grave. O botão "Senti algo" usa a mesma lógica no meio do treino. A tela de emergência funciona sem internet.

## 9. Dados (proposta)

| Tabela | Campos principais | Observação |
|---|---|---|
| `exercicio` (já existe) | + `cor_base`, `motivo`, `limite`, `joelho_min`, `joelho_max`, `equipamento`, `local`, `fase`, `ativo` | Importar do arquivo 02 |
| `exercicio_troca` | `exercicio_id`, `troca_id`, `ordem` | A ordem importa |
| `evidencia` | `id`, `titulo`, `ano`, `tipo`, `peso`, `url`, `texto_app`, `situacao`, `revisado_em` | Importar do arquivo 03. Criar também `CT` e `RM` |
| `exercicio_evidencia` | `exercicio_id`, `evidencia_id` | |
| `modelo_treino` | `slug`, `nome`, `perfil_alvo`, `versao`, `situacao` | Importar do arquivo 01 |
| `modelo_dia`, `modelo_item` | Mesmos campos de `ficha_dia` e `ficha_item` | |
| `ficha_versao` (já existe) | + `situacao` (rascunho, publicada, arquivada), `origem_modelo`, `versao_base`, `precisa_revisao`, `confirmada_por`, `confirmada_em` | |
| `ficha_dia` | `dia_semana` (1 = segunda), `titulo`, `bike_min`, `bike_antes_min` | |
| `ficha_item` | `ordem`, `bloco`, `exercicio_id`, `series`, `reps_min`, `reps_max`, `seg_min`, `seg_max`, `por_lado`, `descanso_s`, `esforco_max`, `essencial`, `nota` | |
| `limite_aluno` | `aluno_id`, `tipo` (bike_min, bike_max, joelho_max...), `valor`, `definido_por`, `valido_ate` | Limites que mudam com a liberação |
| `decisao_profissional` | `aluno_id`, `exercicio_id`, `cor`, `limite`, `motivo`, `profissional_id`, `criado_em`, `valido_ate` | Nunca apagar. Nova decisão substitui a anterior |
| `plano_dia` | `aluno_id`, `data`, `ficha_dia_id`, `movido_para`, `local` | |
| `edicao_log` | `ficha_versao_id`, `autor_id`, `acao`, `antes`, `depois`, `criado_em` | Sem texto livre de saúde |

## 10. API (proposta)

| Método e rota | Para quê |
|---|---|
| `GET /semana?inicio=2026-12-14` | Semana com título, estado e bicicleta de cada dia |
| `GET /treinos-prontos` e `GET /treinos-prontos/{slug}` | Lista e detalhe, com as cores já calculadas para o aluno |
| `POST /treinos-prontos/{slug}/usar` | Copia para um rascunho e diz o que foi trocado |
| `POST /fichas/{id}/rascunho` | Abre ou devolve o rascunho atual |
| `PATCH /rascunhos/{id}` | Aplica uma lista de mudanças. Exige `versao_base` |
| `POST /rascunhos/{id}/conferir` | Valida sem publicar |
| `POST /rascunhos/{id}/publicar` | Valida de novo e publica |
| `POST /fichas/{id}/desfazer` | Republica o conteúdo da versão anterior |
| `GET /exercicios?grupo=&cor=&local=&academia_id=` | Busca para adicionar ou trocar |
| `POST /sessoes/{id}/trocar` | Troca só hoje |
| `POST /dias/{data}/mover` e `POST /dias/{data}/em-casa` | Mover treino ou usar o modelo de casa |

Resposta de `conferir`:

```json
{
  "pode_publicar": false,
  "erros": [
    {
      "codigo": "EXERCICIO_VERMELHO",
      "dia": 3,
      "exercicio_id": "agachamento_barra",
      "mensagem": "Agachamento livre com barra está vermelho para você agora.",
      "motivo": "O peso fica direto em cima da coluna.",
      "fontes": ["CT"],
      "substitutos": ["leg_press_curto", "sentar_levantar_alto", "ponte_gluteo"]
    }
  ],
  "avisos": [
    {
      "codigo": "AMARELO_PRECISA_CIENCIA",
      "dia": 3,
      "exercicio_id": "leg_press_curto",
      "limite": "Joelho dobra até 50° e não trava na subida."
    }
  ]
}
```

| Código | HTTP | Tipo |
|---|---|---|
| `EXERCICIO_VERMELHO` | 422 | Erro |
| `LIMITE_ACIMA_DO_PERMITIDO` | 422 | Erro |
| `BIKE_FORA_DO_LIMITE` | 422 | Erro |
| `CARDIO_BLOQUEADO` | 422 | Erro |
| `DIA_SEM_FORCA` | 422 | Erro |
| `MODELO_FORA_DO_PERFIL` | 422 | Erro |
| `VERSAO_DESATUALIZADA` | 409 | Erro |
| `AMARELO_PRECISA_CIENCIA` | 200 | Aviso, exige confirmação para publicar |
| `ANTES_DA_FASE` | 200 | Aviso, exige confirmação para publicar |
| `SERIES_ACIMA_DO_PLANO` | 200 | Aviso, exige confirmação para publicar |
| `PERNAS_EM_DIAS_SEGUIDOS` | 200 | Aviso |
| `SEM_BLOCO_DE_COLUNA` | 200 | Aviso |

`conferir` sempre responde 200 com a lista. Os códigos 422 e 409 valem para `publicar` e para as rotas que mudam dados.

## 11. Critérios de aceite

```gherkin
Cenário 1: todo dia tem força e bicicleta
  Dado que publiquei o modelo "coluna-joelhos-6d"
  Quando abro a semana de 14 a 19/12/2026
  Então cada dia de segunda a sábado mostra um treino de força e a bicicleta
  E nenhum dia mostra só bicicleta

Cenário 2: começar na quarta
  Dado que hoje é 16/12/2026 e não há sessão em 14 e 15/12
  Quando abro o app
  Então segunda e terça aparecem como "não feito", sem alerta
  E o treino de hoje é "Pernas A", sem exercícios de segunda ou terça somados

Cenário 3: vermelho bloqueado na tela
  Quando procuro "agachamento livre com barra" no editor
  Então ele aparece vermelho, com motivo, fonte e substitutos
  E não existe botão para adicionar

Cenário 4: vermelho bloqueado na API
  Quando envio "agachamento_barra" direto para PATCH /rascunhos/{id}
  Então recebo 422 com o código EXERCICIO_VERMELHO
  E o rascunho não muda

Cenário 5: amarelo mostra o limite
  Quando adiciono "leg_press_curto"
  Então vejo "Joelho dobra até 50°" antes de confirmar
  E a ficha publicada fica marcada para o profissional revisar

Cenário 6: trocar só hoje
  Dado que estou no treino de quinta
  Quando troco "face_pull" por "crucifixo_inverso_maquina" e escolho "Só hoje"
  Então a sessão de hoje registra a troca
  E a ficha da próxima quinta continua com "face_pull"

Cenário 7: treino em andamento não muda
  Dado que comecei o treino na versão 4
  Quando publico a versão 5 em outro aparelho
  Então o treino em andamento termina na versão 4
  E o histórico guarda que foi a versão 4

Cenário 8: dois aparelhos editando
  Dado que o rascunho foi alterado em outro aparelho
  Quando tento publicar a partir da versão antiga
  Então recebo 409 com o código VERSAO_DESATUALIZADA
  E nenhuma das duas edições é perdida

Cenário 9: limite da bicicleta
  Quando mudo a bicicleta para 35 min
  Então recebo 422 com o código BIKE_FORA_DO_LIMITE
  E a mensagem mostra o limite atual de 30 min

Cenário 10: sem resposta no "Como você está"
  Dado que não respondi hoje
  Quando abro o treino de sexta
  Então vejo só os exercícios verdes
  E o app diz que os amarelos dependem da resposta

Cenário 11: filtro tirou tudo
  Dado que nenhum exercício de força do dia está liberado
  Quando abro o dia
  Então vejo o motivo e pelo menos 3 alternativas verdes
  E não vejo a bicicleta sozinha como se fosse o treino completo

Cenário 12: dia de chuva
  Quando toco em "Hoje não vou à academia" e escolho "Treinar em casa"
  Então abre o modelo "coluna-joelhos-casa"
  E ao terminar o dia fica como "feito em casa"

Cenário 13: emergência
  Quando informo dormência na região íntima
  Então a tela de emergência aparece na hora, mesmo sem internet
  E nenhum treino é oferecido

Cenário 14: profissional libera
  Dado que um profissional liberou "remada_baixa" como verde até 31/01/2027
  Quando abro o catálogo em 01/02/2027
  Então a cor volta a ser a do catálogo

Cenário 15: ligamento cruzado posterior
  Quando o perfil passa a ter "ligamento do joelho = cruzado posterior"
  Então as duas versões da extensora e a cadeira flexora ficam vermelhas
  E a ficha publicada avisa quais itens precisam de troca
  E esses itens não podem ser iniciados até a troca

Cenário 16: modelo fora do perfil
  Dado um aluno sem cirurgia e sem problema de joelho
  Quando ele abre "coluna-joelhos-6d"
  Então vê "Não indicado para o seu perfil"
  E não consegue usar sem um profissional
```

## 12. QA

**Servidor (pytest)**
- Tabela de casos para a ordem de decisão da cor e para as regras D1 a D6 do arquivo 02.
- Tabela de casos para o modo do dia, com cada limite testado dos dois lados (3 e 4, 5 e 6).
- Exercício liberado pelo profissional continua bloqueado quando o modo do dia é `parar` ou `emergencia`.
- Teste de propriedade: para qualquer sequência de edições, se `conferir` diz que pode publicar, as regras INV-01, 04, 05 e 07 valem.
- Os 26 testes atuais continuam passando.

**Importação**
- Rodar duas vezes não duplica nada.
- Todo `exercicio_id` dos modelos existe no catálogo, e nenhum é vermelho.
- Todo exercício amarelo ou vermelho tem pelo menos um substituto verde.
- Toda fonte citada existe.

**Navegador (Playwright)**
1. Usar treino pronto, conferir e publicar.
2. Editar a quarta e trocar o leg press.
3. Tentar adicionar um vermelho.
4. Fazer o treino em casa.
5. Trocar "só hoje" sem internet e sincronizar depois.
6. Profissional libera um exercício e a cor muda para o aluno.

**Datas com relógio fixo:** domingo, virada da meia-noite em São Paulo, 25/12/2026, 01/01/2027 e a semana que atravessa o ano.

**Acessibilidade no iPhone real:** o VoiceOver lê "Amarelo, fazer com precaução. Leg press com amplitude curta. Limite: joelho até 50 graus". Testar com texto grande, com movimento reduzido e em escala de cinza.

**Perfis de teste:** perfil do arquivo 01, cruzado posterior, sem resposta no dia, sem perfil preenchido e com liberação vencida.

## 13. SRE

**Antes de mexer no banco:** Alembic no lugar do `create_all()` e backup com restauração testada. São os itens 1.1 e 1.2 da lista de melhorias. Sem eles, só a Entrega 0 pode ir para produção, porque `create_all()` não altera tabela que já existe.

**Ordem da migração**
1. Criar tabelas novas e colunas novas aceitando nulo.
2. Importar catálogo, fontes e modelos.
3. Preencher as fichas antigas.
4. Ligar a leitura nova por chave de ativação.
5. Só em outra versão, tornar obrigatório o que precisar.

**Importação:** repetível, com chave em `id` e `versao_catalogo`. Nunca apaga. Exercício aposentado fica com `ativo = false`, porque o histórico aponta para ele.

**Chaves de ativação, por usuário:** `treinos_prontos`, `editor_treino`, `treino_em_casa`. Começar só com o Felipe.

**O que medir, sem dado pessoal**
- Dias de treino abertos sem nenhum exercício de força, fora os modos `parar` e `emergencia`. O esperado é zero, e qualquer valor acima disso gera alerta.
- Quantidade de cada código de erro de `publicar`.
- Falha e tempo de resposta de `conferir` e `publicar`.
- Itens parados na fila de envio offline.

**Voltar atrás:** desligar a chave de ativação. Como as mudanças no banco só acrescentam, a versão anterior do código continua funcionando.

## 14. Privacidade e segurança

- Diagnóstico, cirurgia, dor e sintomas são dados sensíveis na LGPD. Só o aluno e o profissional com convite ativo acessam.
- Os modelos e o catálogo não levam nome nem dado do Felipe. O perfil dele fica só no cadastro dele.
- Push neutro: "Seu treino de hoje está pronto". Nada de "Dia da coluna".
- `edicao_log` e monitoramento guardam códigos, nunca texto de sintoma.
- Exportar e excluir conta precisam incluir as tabelas novas.

## 15. Ordem de entrega

| Entrega | O que entra | Depende de | Pronto quando |
|---|---|---|---|
| 0. Treino novo no ar | Corrigir a causa do "só bicicleta" e publicar a ficha de 6 dias pelo fluxo atual | Nada | Felipe abre a quarta e vê Pernas A com bicicleta |
| 1. Base | Alembic, backup testado, catálogo, fontes e modelos importados, regras INV no servidor | Itens 1.1 e 1.2 da lista de melhorias | Testes de regra e de importação passam, e cenário 15 |
| 2. Semana e treinos prontos | Semana completa, usar modelo, treino em casa, versão curta | Entrega 1 | Cenários 1, 2, 10 a 13 e 16 |
| 3. Editor | Rascunho, conferir, publicar, trocar, desfazer | Entrega 1 | Cenários 3 a 9 |
| 4. Profissional e progresso | Confirmar ficha, liberar exercício, sugestão de subir ou voltar um passo, revisão de fase | Entregas 2 e 3 | Cenário 14 |

As entregas 2 e 3 podem andar em paralelo. No plano que já existe, a Entrega 1 cabe na Semana 1, e as entregas 2 e 3 entram antes de push e recordes.

**Pronto, para qualquer entrega:** teste automatizado junto, INV-01 a INV-12 valendo, textos revisados, testado no iPhone real e com volta atrás testada.

## 16. Perguntas abertas

| Pergunta | Quem responde | Se ninguém responder |
|---|---|---|
| Qual fisio ou médico confirma a ficha e os amarelos? | Felipe | A ficha fica como "Aguardando confirmação" |
| Qual é o ligamento ou o tendão do joelho? | Felipe, com o médico | Vale a regra D5 |
| A cirurgia deixou limite de peso ou movimento? | Felipe, com o médico | Valem as cores do arquivo 02 |
| Quais aparelhos a academia tem? | Felipe | Valem os substitutos do catálogo |
| O modelo atual já guarda limite de ângulo e versão de ficha por dia? | Dev | Criar como na seção 9 |
