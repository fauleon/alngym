# Entrega v2 — 16/12/2026

Fontes: ALN-GYM-v2 e ALN-GYM-v2 (1). Usado o complemento Active 2 da segunda pasta. A especificação v2 substitui a limitação de duas sessões e a proibição de edição pelo titular acompanhado.

## Incluído nesta publicação

- Biblioteca pessoal em /meus-treinos: criar, renomear, favoritos, duplicar, arquivar/restaurar, buscar e editar exercícios, doses, descanso, carga e notas.
- Edição pelo titular mesmo com equipe vinculada. Restrições de início continuam separadas da edição. Progressões sugeridas para aluno acompanhado continuam passando pela equipe.
- Revisão If-Match, resposta 412 com versão corrente e preservação de rascunho nesta aba. Dados do rascunho limpos ao sair.
- Agendamento por data e recorrência, adicionar/substituir, prévia dos itens da data, cópia estável da ficha e chave idempotente validada por conteúdo. Operações de um titular serializadas no banco PostgreSQL.
- Importação repetível das fichas legadas para biblioteca, sem alterar sessões anteriores.
- Modelo editorial de sete dias do documento 01. Agenda padrão intacta do titular migra ao abrir Meus treinos para a próxima segunda; agenda alterada, rascunhos ou exceções não são substituídos automaticamente. Aplicação manual dos sete dias tem prévia.
- Relato clínico do documento restrito ao titular configurado; não copiado para outras pessoas. Amarelo exige ajuste concreto registrado por dia/academia e não apenas uma confirmação de leitura.
- Cronômetro por prazo persistente com 60/90/120 segundos, pausa, retomada e +/-15 segundos. Não conclui séries automaticamente.
- Logo transparente e ícone PWA com somente o A preservados.

## Validação

- Suíte backend: 57 testes aprovados antes dos dois casos adicionais; suíte específica v2 final: 5 aprovados, incluindo migração repetida, preservação da semana atual, isolamento de titular e chave idempotente conflitante.
- Build de produção frontend aprovado; teste de limpeza de dados locais aprovado.
- Sem homologação visual em navegador nesta sessão: host de automação indisponível.

## Pendências explícitas — não considerar 100% concluído

- Offline integral: iniciar/reabrir sessão, finalizar e sincronizar alterações de fichas após fechar o app. Atualmente há rascunho nesta aba e fila de séries durante sessão; isso não equivale ao aceite offline completo.
- Timer sincronizado entre aparelhos e notificações nativas com tela bloqueada. O PWA recalcula o prazo ao voltar; não há garantia de áudio enquanto suspenso.
- Aplicativo iOS assinado, HealthKit com âncoras/exclusões, importação com deduplicação, consentimentos específicos e CoreLocation para percurso externo.
- Active 2: histórico via Zepp/Apple Saúde, leitura de firmware e homologação por função; detecção ao vivo de séries permanece não implementada. Não inferir séries por pulso ou GPS.
- Serviço contratado de identidade/e-mail: nome ainda não informado pelo titular; confirmação, recuperação por e-mail e MFA não integrados.
- Completar somente blocos de força ausentes em agenda personalizada com comparação específica por dia. Nesta versão há prévia e aplicação explícita do modelo, ou adição individual de ficha.
- Certificação completa dos casos de aceite em iPhone físico e com cópia sanitizada da conta de produção.

Não foram feitas alegações de autorização clínica universal nem de compatibilidade ao vivo com o Active 2.

## Publicação confirmada

Railway deployment c635aa5b-192a-46dd-b724-f4bb246f073c: SUCCESS.
Domínio https://gym.alndigital.com.br: /api/health ok, /meus-treinos HTTP 200 e chunk Workouts-BDYPRynt.js contendo a API v2 confirmado. Manifest mantém ícones icon-192-v2, icon-512-v2 e maskable-512-v2.
