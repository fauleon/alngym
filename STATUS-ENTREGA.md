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
