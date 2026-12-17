# Aplicativo de treino com foco em coluna

Especificação de produto e implementação · versão 1.1 · português do Brasil

Ao abrir o aplicativo na academia, a pessoa deve conseguir responder em segundos: “O que treino hoje? Qual é a máquina? O que está liberado para mim? Como ajusto o banco? Quantas séries faço?”. O primeiro toque depois do login abre o dia atual. Um segundo toque em um exercício abre a demonstração.

## Entregáveis da equipe

| Documento | Responsáveis | Decisão que resolve |
|---|---|---|
| [01 · Jornada e telas](01-JORNADA-E-TELAS.md) | Produto, UX/UI, front-end | O que aparece ao entrar, tocar em um dia e abrir o aparelho |
| [02 · Regras da coluna e das cores](02-COLUNA-E-CORES.md) | Profissional de saúde habilitado, produto, back-end | O que cada pessoa pode iniciar e o motivo |
| [03 · Agenda e exercícios](03-AGENDA-E-EXERCICIOS.md) | Conteúdo, profissionais de saúde e exercício, dados | Semana completa, variações e doses do exemplo |
| [04 · Design e demonstrações](04-DESIGN-E-DEMONSTRACOES.md) | UX/UI, audiovisual, acessibilidade | Como mostrar postura, apoios e movimentos no celular |
| [05 · Login, perfis e privacidade](05-LOGIN-E-PRIVACIDADE.md) | Identidade, segurança, privacidade | Cadastro, recuperação, vínculo profissional e acesso |
| [06 · Arquitetura, dados e API](06-ARQUITETURA-DADOS-E-API.md) | Arquitetura, front-end, back-end, DBA e SRE | Como persistir e sincronizar a ficha corretamente |
| [07 · Painel profissional e evolução](07-PAINEL-E-EVOLUCAO.md) | Produto, equipe clínica e full-stack | Como revisar restrições, publicar e acompanhar resultados |
| [08 · QA e entrega](08-QA-E-ENTREGA.md) | QA, SRE e líderes das áreas | Critérios testáveis para liberar a primeira versão |

## Escopo e premissas

- **V1 proposta:** PWA responsiva para aluno e painel web para profissionais. A PWA abre no Safari do iPhone, pode ser adicionada à tela inicial e também funciona no Android e no desktop. Priorizar o acesso por link, sem exigir instalação.
- **Primeira entrega de valor:** login real → plano individual → agenda de sete dias → foto e execução de cada aparelho → registro da sessão → resposta no dia seguinte → revisão do plano.
- **Especialidade:** contexto de coluna cervical, torácica e lombar; restrições concomitantes, como as do joelho, entram na mesma decisão. A cor pertence à pessoa, à variante e ao momento da consulta.
- **Uso pessoal e com equipe:** registrar a origem da orientação trazida pelo aluno e distinguir de uma revisão assinada pelo profissional vinculado. A decisão clínica e a autorização profissional cabem a pessoas habilitadas dentro de suas atribuições.
- **Ambientes:** usar dados fictícios em demonstrações, testes, capturas e material comercial. A agenda do documento 03 inclui a agenda do guia e uma opção de redistribuir seus blocos semanais para orientar design e QA. Iniciar contas novas sem importar esse caso pessoal.
- **Fora da primeira entrega:** prescrição por IA, análise postural automática por câmera, ranking por carga e pagamentos. O produto já deve funcionar integralmente com planos editados e publicados por humanos.

## Correção funcional da agenda

Gerar sete ocorrências em qualquer semana, inclusive nas contas que já existem. Uma cautela em um aparelho não fecha o dia. Na ficha pessoal, a autorização relatada pode abranger uma categoria de movimentos e suas condições. O aluno consegue registrar essa orientação no próprio fluxo, com origem explícita. Regras de decisão e de migração estão nos documentos 02, 03 e 06.
