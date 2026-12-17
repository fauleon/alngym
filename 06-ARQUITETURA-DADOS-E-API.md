# Arquitetura, modelo de dados e API

## Stack proposta

PWA em React e TypeScript, API em FastAPI e PostgreSQL como fonte de verdade. Implantação inicial no Railway em ambientes separados de homologação e produção. Mídia licenciada em armazenamento de objetos, com CDN para material público; recursos privados usam acesso temporário. Worker processa lembretes e conversões de mídia. Agendar por fuso IANA do aluno. Redis é opcional para fila e rate limiting conforme a implantação. Credenciais só no servidor.

## Modelo mínimo

| Entidade | Campos e relações essenciais | Invariante |
|---|---|---|
| users, profiles, care_links | identidade externa, papel, fuso e vínculo com escopo/validade | Vínculo revogado deixa de autorizar acesso |
| exercise_variants, media_versions | variante, apoios, equipamento, grupos, instruções, revisão e licença | ID da variante estável; conteúdo publicado tem versão |
| restrictions, clearances | aluno, alvo, condições, vigência, fonte, autor, estado e versão | Proibição ativa prevalece sobre confirmação antiga |
| plans, plan_versions, day_items | aluno, dias, posição, variante e dose estruturada | Versão publicada é imutável; edição cria nova versão |
| sessions, session_items, sets | versão do plano, data local, fuso, variante, meta copiada, realizado e estado | Repetições, duração e kg têm unidades; minutos de bike têm um único registro por segmento |
| checkins, safety_holds, reviews | sessão, momento, local de sintomas, mudança relativa, motivo e desfecho | Ausência de dado é nula; nunca assumir “sem dor” |
| audit_events, outbox | ator, escopo, tipo, referência, data UTC e correlação | Publicação + trilha + evento de notificação na mesma transação |

Guardar kg em decimal com escala declarada e duração em segundos. Modelar por lado, isometria em segundos e campos distintos para mínimo/máximo de séries e repetições. Guardar horários UTC e data clínica local da sessão. Um treino iniciado antes da meia-noite permanece na data de início.

## Contratos HTTP essenciais

| Método e rota | Retorno ou regra |
|---|---|
| GET /v1/me/week?start=YYYY-MM-DD | Sete dias, ocorrência, foco e resumo visível de cada item; deriva o aluno da sessão |
| GET /v1/me/days/{date} | Items ordenados, dose, status, motivo, origem, condição, versão e ações permitidas |
| GET /v1/me/variants/{id} | Instruções versionadas, mídias autorizadas e situação atual desse aluno |
| POST /v1/me/checkins | Deduplicação; avaliar sintomas, atualizar pausa e retornar ações permitidas |
| POST /v1/me/sessions | Recebe ocorrência, versão e chave de idempotência; aceita somente se houver item praticável |
| POST /v1/me/sessions/{id}/items/{item}/start | Confere propriedade, sessão aberta, checagem de sintomas e decisão atual no servidor |
| POST /v1/me/sessions/{id}/sets | Evento com UUID, variante, série, realizado; nova restrição encerra continuidade e preserva o que já ocorreu |
| POST /v1/me/sessions/{id}/finish | Aceita encerramento parcial e repetição segura do mesmo pedido |
| POST /v1/team/patients/{id}/plans/{draft}/publish | Exige vínculo, atribuição e versão-base; grava nova versão atômica |
| POST /v1/team/patients/{id}/restrictions | Reavaliar itens afetados e sessões abertas imediatamente; não depender de notificação push |

**Exemplo de resposta de um item em conta demonstrativa revisada**

```json
{"variant_id":"supino-sentado-encosto","plan_version":4,"decision":{"state":"green","reason_code":"APPROVED_WITH_LIMITS","label":"Liberado com encosto e carga leve","source":"professional_review","can_start":true},"dose":{"sets_min":2,"sets_max":2,"reps_min":10,"reps_max":12,"rest_seconds_min":90,"rest_seconds_max":120},"illustration_version":3}
```

Mesmo item sem confirmação: state = yellow, reason_code = CLEARANCE_MISSING, can_start = false. Requisitar sessão de outro usuário retorna 403/404 conforme política uniforme; entrada inválida, 422; versão obsoleta ou item suspenso em fluxo já aberto, 409 com estado atual e motivo acionável.

## Concorrência e falhas

- Implementar uma função de decisão no domínio e usar o mesmo resultado na semana, no detalhe, no início e durante a sessão. A API reavalia restrições em cada mutação relevante.
- Usar controle otimista de versão ao publicar, índices únicos por UUID de evento/escopo e transação por alteração. Reenvio idempotente retorna o registro existente; mesma chave com payload divergente retorna conflito.
- Sem rede, disponibilizar estrutura da PWA e mídia pública previamente carregada. Impedir novo início sem revalidar o estado. Se a rede cair durante o exercício, pausar e conservar o registro parcial na aba; ao reconectar, sincronizar eventos já ocorridos, reavaliar e informar. Evitar dados clínicos persistentes no cache do navegador na V1.
- Se uma restrição chegou durante a queda de rede, aceitar o relato histórico identificado como tal, sem autorizar nova série. Expirar sessão e limpar a memória local ao sair.
- Alertas de infraestrutura: falhas de login, erro ao publicar, atraso de lembretes, p95 da agenda e crescimento de erros de API. Medir métricas agregadas; testar restauração de backup com base fictícia antes da produção.

## Contrato de disponibilidade e correção de planos existentes

- Separar cor de ação. Verde disponível: can_start=true. Amarelo com cuidado já atendido: state=yellow, reason_code=APPROVED_WITH_PRECAUTIONS, can_start=true, com exibição das condições. Amarelo pendente de ajuste objetivo: can_start=false até salvar o ajuste e reavaliar. Amarelo sem orientação: CLEARANCE_MISSING, can_start=false. Vermelho: RESTRICTED, can_start=false. Pausa clínica global tem precedência.
- GET week calcula sete datas locais consecutivas. Para cada data, resolver versão vigente, recorrência diária e itens específicos do dia. Preservar descanso explicitamente programado e suspensões. Bicicleta diária previamente cadastrada gera ocorrência inclusive quando não há sessão de força. Datas passadas sem treino realizado continuam sem registro de realização.
- Ação do dia usa any(item.can_start) após avaliar a pausa global. Não derivar do pior status do dia e não usar all(items). Abrir uma sessão não autoriza automaticamente o início de seus itens suspensos.
- Migração em homologação: inventariar planos com orientação diária e ocorrências ausentes; oferecer prévia; preencher ocorrências futuras faltantes de forma idempotente por aluno, plano, data e item de origem. Não sobrepor edição manual, suspensão, pausa ou histórico. Recalcular as decisões antigas a partir da origem original; preservar pendências clínicas reais. Corrigir cache desatualizado por usuário e versão antes de verificar o calendário.
- Quando a recorrência ou a extensão da autorização estiver ausente, permitir preenchê-la por quem tem atribuição no modo de uso. Não preencher por inferência a partir do PDF, de um estudo ou de uma demonstração fictícia.
