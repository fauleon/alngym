# Dados, API e migração da versão antiga

## Estrutura mínima

| Entidade | Campos e invariantes |
|---|---|
| Modelo editorial / ficha pessoal | Modelo global versionado. Ficha tem id, titular, modelo de origem opcional, nome, focos, revisão, arquivamento. Relação única titular + modelo + chave de importação na migração, mantendo duplicação voluntária. |
| Exercício / item da ficha | Catálogo global e variantes pessoais. Item aponta variante, posição, grupo, séries, reps ou segundos, unilateralidade, descanso em segundos, carga/unidade opcional, notas e substituições. |
| Semana / exceção por data | Dia ISO 1–7, fuso do titular, blocos ordenados cardio e força. Vigência inicial/final. Exceção por data prevalece. Aceitar mais de um bloco de força por data. |
| Orientação individual | Escopo movimento/grupo/condição, origem relato ou profissional, autor, vigência e justificativa. Guardar permissão de edição do plano separadamente da disponibilidade para iniciar cada item. |
| Sessão / realização | Snapshot de versão, alvo, dose e nome no início. Cada série guarda instante e realizado. Encerramento parcial válido. Registro importado mantém origem e referência externa. |
| Conexão / timer | Modelo, firmware, capacidade homologada por função, última sincronização; sessão, prazo UTC, saldo pausado, versão e identificador do alerta. Segredos ficam no armazenamento protegido. |

## Contratos para a equipe

| Operação | Comportamento esperado |
|---|---|
| GET /me/week?start=AAAA-MM-DD | Sete datas locais, focos, blocos e ações explícitas por ficha e item. O servidor deriva o titular da sessão autenticada. |
| POST /me/workouts | Criar do zero, por modelo ou duplicação de ficha própria. Retornar 201, id pessoal e revisão. |
| PATCH /me/workouts/{id} | Atualizar foco/nome e lista ordenada com séries, repetições e descanso. Exigir revisão (If-Match), validação no servidor e gravação atômica. |
| POST /me/exercises | Criar variante própria com nome e equipamento opcionais. Disponível imediatamente no editor. |
| PUT /me/schedule/{date} | Receber escopo desta data ou recorrência futura e intenção adicionar/substituir bloco. Preservar exceções; mostrar conflitos antes de substituir. |
| POST /me/workouts/{id}/archive e /restore | Tirar ficha da biblioteca ativa ou restaurar, preservando ocorrências realizadas. |
| POST /me/sessions e /me/sessions/{id}/sets | Chave de idempotência por operação do cliente. Repetição por timeout devolve o resultado já gravado. |
| PATCH /me/sessions/{id}/timer | Comando iniciar/pausar/retomar/estender/cancelar, revisão e operação única. Resposta inclui prazo e controle atual. |
| POST /me/imports/workouts | Upsert por provedor, origem, identificador externo e titular. Em coincidência de horário e tipo, sugerir vínculo com sessão local. Preservar séries manuais e referências de origem. |

**Falhas e permissões.** Titular edita em todas as portas de entrada, inclusive pelo link direto de um modelo herdado. Negar acesso cruzado no backend. Se a revisão divergir, responder 412, devolver a revisão corrente e oferecer revisar os dois rascunhos. Salvar fila local por conta, com id de operação, aplicar em ordem e limpar dados locais na saída conforme política de proteção. A legenda amarela jamais determina 403. Administrador de operação não ganha acesso aos registros clínicos por padrão.

## Migrar uma conta que já usa a versão antiga

1. Identificar versão do seed, modelos herdados, planos alterados, datas futuras e sessões anteriores. Preservar ids históricos e tirar snapshot antes da alteração.
2. Converter fichas herdadas em instâncias editáveis do titular no primeiro acesso/gravação, numa transação com unicidade no banco. Reapontar apenas o planejamento, preservando snapshots de treinos feitos.
3. Para a agenda padrão antiga intacta, preencher a próxima semana aberta com o modelo de sete dias do documento 01. Manter a ocorrência atual editável e oferecer aplicar a partir de hoje. Para agenda personalizada, exibir prévia das diferenças e ação “Completar os dias que só têm bicicleta”. Adicionar somente o bloco ausente. Nunca duplicar a bike.
4. Remover regra antiga que transforma item pendente em bloqueio de todo o dia. Materializar separadamente ações de editar ficha, iniciar sessão e iniciar item. Repetir a migração deve produzir os mesmos registros.
5. Liberar por lote. Verificar persistência de edição, proporção de sete dias completos em contas migradas para o modelo, contagem de históricos e erros. Reverter a apresentação por flag preservando fichas novas e edições já realizadas.

**Dados pessoais.** Login e recuperação por e-mail, sessões revogáveis, autorização de escopo para profissional convidado. Consentimento separado para treino importado, pulso, rota e notificações. Processar localmente quando possível. Informar finalidade, retenção e opção de exclusão antes de sincronizar saúde ou localização ao backend. Evitar coordenadas, dor, tokens ou conteúdo do treino em logs de falha.
