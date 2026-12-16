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

## Publicação Railway — 16/12/2026

Publicação autorizada pelo dono em https://gym.alndigital.com.br. Projeto ALN Gym separado do site principal, serviço alngym e PostgreSQL dedicado.

- Projeto: `1a7d0a7d-c811-481d-b9d5-b7305878afb1`.
- Deployment: `0629deba-1fdf-4af4-9c13-391f2ed9777b`, estado `SUCCESS`; Docker construído pelo Railway e healthcheck aprovado.
- Ambiente production, PostgreSQL, cookies seguros e `SEED_DEMO=false`.
- Conta inicial `auleon.aln`, senha exclusiva com troca obrigatória. Credencial em arquivo local ignorado `artifacts/production-first-access.txt`.
- Cloudflare: CNAME `gym` para `2x1vb0qi.up.railway.app` (DNS only), TXT de verificação criado; ambos confirmados no DNS público. Site principal preservado.
- Railway confirmou domínio verificado, DNS propagado e certificado HTTPS válido. Smoke no domínio final: health, página, manifest e service worker 200; login 200, troca obrigatória ativa, cookie Secure, sessão 200, logout 200 e acesso após logout 401. O resolvedor local ainda tinha cache negativo; o teste usou o IP retornado pelo DNS público, preservando hostname e validação TLS.

Dockerfile e healthcheck foram configurados diretamente no serviço. O `railway.json` legado permanece no projeto, mas não é a única fonte dessa configuração.

## Próximas etapas

1. Primeiro acesso real pelo dono, troca da senha e guarda dos códigos de recuperação.
2. Instalar no iPhone pelo Safari: Compartilhar → Adicionar à Tela de Início.
3. Ensaiar backup/restauração PostgreSQL em banco isolado e registrar evidência; o README contém o procedimento, ainda não executado.

Continuam pendentes: piloto em iPhone/Android reais; A11 queda de rede durante descanso; A15 VoiceOver, texto ampliado, teclado e monocromático; A16 rede lenta; verificação completa de A17 no navegador compartilhado; revisão dos textos com profissional responsável. Push permanece fora da implementação atual e exige decisão de escopo.

## Identidade visual ALN Digital — 16/12/2026

Aplicadas Manrope local (licença OFL incluída), paleta mineral/papel/lima, árvore geométrica inspirada em Yggdrasil, novos estilos de componentes, navegação responsiva, ícones e splash screens coerentes. Referência: https://alndigital.com.br/ e seus styles.css/home.css.

Validação: build TypeScript/Vite/PWA aprovado; teste frontend aprovado; inspeção visual de Hoje e Perfil em Chrome desktop e viewport 393×852. Ajustado contraste de texto sobre lima. Não foi feito teste em Safari/iPhone físico nem revisão visual de todas as telas. Integração Zepp continua pendente conforme INTEGRACAO-RELOGIO.md.
