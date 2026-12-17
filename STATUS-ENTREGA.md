# ALN Gym — finalização técnica

Atualização: 16 de dezembro de 2026. Complementa o documento Word original, preservado na raiz.

## Concluído nesta revisão

- Leitura do status anterior e comparação com implementação e testes.
- README em português: execução, build, ambiente, Docker, Railway, manutenção e procedimento de backup/restauração.
- `.env.example` sem credenciais reais; exclusão de backups e artefatos do Git e do contexto Docker.
- Inicialização do repositório Git local. Nenhum repositório remoto publicado.
- Correção: logout e sessão expirada removem fila de séries offline, cronômetros e senha temporária em memória. Reenvio em andamento não continua com itens da conta anterior nem aplica seu resultado após a limpeza.
- A14: teste dedicado confirma que a ausência de retorno da primeira sessão impede progressão, mesmo com retorno da segunda.
- A17: testes confirmam revogação de todas as sessões (inclusive reapresentando cookie antigo), revogação do profissional e `Cache-Control: no-store` em respostas autorizadas e negadas.
- Teste HTTP real em processo Uvicorn com `APP_ENV=production` e `FORWARDED_ALLOW_IPS=*` no ambiente: inicialização, healthcheck, páginas do app, manifest, service worker, HSTS, CSP, cookies Secure/HttpOnly e documentação da API desativada.

## Resultado reproduzível

| Verificação | Resultado |
|---|---|
| `npm.cmd run build` em `frontend` | Passou: TypeScript + Vite + PWA; 74 entradas de precache |
| `npm.cmd test` em `frontend` | 1 teste passou: limpeza e interrupção do reenvio após logout |
| `backend/.venv/Scripts/python.exe -m pytest -q` na raiz, depois do build | 26 testes passaram |
| Dados usados | Fictícios; SQLite em memória ou diretório temporário |

Aviso não bloqueante: Starlette informa descontinuação de seu suporte ao cliente de teste `httpx`. O teste continua passando; avaliar a atualização coordenada das dependências numa próxima manutenção.

O smoke de produção utiliza SQLite isolado e não substitui validação de Docker/PostgreSQL. Não houve novo QA visual nesta revisão. O QA visual descrito no Word pertence à entrega anterior.

## Publicação bloqueada

O Railway permitiu listar projetos, sem ALN Gym entre os existentes. A tentativa de criar `ALN Gym` foi recusada com `Unauthorized. Please run railway login again`. Foi iniciado `railway login` para o usuário concluir no navegador. Nenhum projeto, banco, domínio ou deployment novo foi confirmado.

Docker não está instalado na máquina. A imagem ainda precisa ser construída localmente em máquina com Docker ou pelo builder remoto do Railway.

As chaves do `railway.json` correspondem à [referência de configuração](https://docs.railway.com/config-as-code/reference), que agora informa descontinuação do formato. Para a publicação, configurar Dockerfile e healthcheck diretamente no serviço; não depender apenas do arquivo legado.

## Próximas etapas

1. Concluir autenticação Railway; criar projeto, PostgreSQL e serviço do app.
2. Configurar referência `DATABASE_URL`, senha inicial forte, ambiente de produção, domínio HTTPS e `PUBLIC_URL`; manter `SEED_DEMO=false`.
3. Construir/publicar a imagem e verificar `SUCCESS`, logs, healthcheck, login e PWA no domínio final.
4. Primeiro acesso real pelo dono, troca da senha e guarda dos códigos de recuperação.
5. Ensaiar backup/restauração PostgreSQL em banco isolado e registrar evidência; o README contém o procedimento, ainda não executado.

Continuam pendentes: piloto em iPhone/Android reais; A11 queda de rede durante descanso; A15 VoiceOver, texto ampliado, teclado e monocromático; A16 rede lenta; verificação completa de A17 no navegador compartilhado; revisão dos textos com profissional responsável. Push permanece fora da implementação atual e exige decisão de escopo.

## Identidade visual ALN Digital — 16/12/2026

Aplicadas Manrope local (licença OFL incluída), paleta mineral/papel/lima, árvore geométrica inspirada em Yggdrasil, novos estilos de componentes, navegação responsiva, ícones e splash screens coerentes. Referência: https://alndigital.com.br/ e seus styles.css/home.css.

Validação: build TypeScript/Vite/PWA aprovado; teste frontend aprovado; inspeção visual de Hoje e Perfil em Chrome desktop e viewport 393×852. Ajustado contraste de texto sobre lima. Não foi feito teste em Safari/iPhone físico nem revisão visual de todas as telas. Integração Zepp continua pendente conforme INTEGRACAO-RELOGIO.md.

## Publicação catálogo com semáforo — 16/12/2026

- Entregas 0 a 4 dos arquivos 01–04: catálogo de 77 exercícios com cor, fontes e substitutos; treinos prontos (6d, 5d, casa); programa de 4 semanas com tetos; feriados; regras da ficha (conferir, publicar com avisos, desfazer); modo do dia; versão curta; "Hoje não vou à academia"; "Entendi o limite"; troca "Só hoje/Sempre".
- Esquema versionado com Alembic (revisão `0002`, só aditiva). Testado em SQLite e Postgres a partir do esquema anterior com dados.
- Backup antes do deploy: exportação CSV de 36 tabelas (162 linhas) em `artifacts/backups/` (fora do Git). Restauração ensaiada em Postgres local, sem divergência de contagem, e migrada com sucesso. O `pg_dump` local era 16 e o servidor é 18, por isso o formato CSV.
- Deployment `57d3b048` SUCCESS; health, /entrar, manifest e sw 200. A porta TCP temporária do Postgres foi removida após o backup.
- `.railwayignore` impede o envio de `.md`, backups e bancos locais.

## Revisão v1.1 (docs 00–08) — 16/12/2026

- Verificado o código da outra sessão (orientação com escopo, ajuste de execução, "Orientação pendente", reparo dos sete dias, migração `0003`). Ajustes: substituto de item vermelho volta a entrar na cópia do treino pronto (iniciáveis primeiro, pendentes continuam pendentes); aviso de bloco de coluna só em dia com força; "Iniciar itens disponíveis"; registro do ajuste também dentro do treino.
- Testes: 54 passando, incluindo A21–A27 (`backend/tests/test_v11_agenda.py`). Migração `0003` testada em Postgres com os dados do backup anterior, duas execuções.
- Publicado: deployment `a0dfd3f1` SUCCESS, banco migrado para `0003` na inicialização; health, /entrar, manifest e sw 200. Por decisão do dono, sem backup novo: a garantia é o backup CSV da mesma tarde (`artifacts/backups/`), já ensaiado.
