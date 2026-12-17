# ALN Gym

PWA de treino, saúde e alimentação. React + TypeScript no frontend, FastAPI + SQLAlchemy no backend. A API serve o frontend compilado no mesmo domínio. SQLite no desenvolvimento; PostgreSQL na publicação.

## Rodar no Windows

Requisitos: Python 3.12 e Node.js 24. Na raiz do projeto:

```powershell
py -3.12 -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
cd frontend
npm.cmd ci
npm.cmd run dev
```

Em outro terminal, a partir da raiz:

```powershell
cd backend
.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Abra http://localhost:5173. O Vite encaminha `/api` para a porta 8000. No Linux/macOS, use `python3.12`, `.venv/bin/python` e `npm` nos comandos correspondentes.

A conta local inicial é `auleon.aln`, com senha temporária `mudar123` quando nenhuma variável foi configurada. A troca é obrigatória no primeiro acesso. Em produção, configure uma senha inicial forte e exclusiva antes da primeira inicialização. Alterar a variável depois não redefine uma conta existente. Guarde os oito códigos de recuperação apresentados pelo app.

## Verificações

Compile o frontend antes de executar os testes: o teste de produção verifica os arquivos gerados. Na raiz:

```powershell
cd frontend
npm.cmd run build
npm.cmd test
cd ..
backend/.venv/Scripts/python.exe -m pytest -q
```

O build executa TypeScript e gera `frontend/dist`, incluindo manifest e service worker. Com esse diretório pronto, a API atende também o app na porta 8000. Os testes usam banco descartável em memória.

## Variáveis de ambiente

A API lê o ambiente do processo. Ela não carrega `.env` automaticamente. Use `$env:NOME='valor'` no PowerShell, o painel de variáveis do Railway ou `docker run --env-file .env`. O arquivo `.env.example` é apenas um modelo, sem credenciais reais.

| Variável | Uso / padrão |
|---|---|
| `DATABASE_URL` | SQLite local em `backend/alngym.db`; em produção, URL do PostgreSQL. Aceita `postgres://` e `postgresql://`. |
| `APP_ENV` | `development`; use `production` para HSTS, cookies seguros e documentação da API desativada. |
| `PUBLIC_URL` | URL pública com HTTPS, sem barra final. Usada nos links de convite. |
| `SECURE_COOKIES` | `true` em produção; `false` somente para testes locais por HTTP. |
| `ALLOWED_ORIGINS` | Origens adicionais separadas por vírgula. Deixe vazio quando app e API compartilham domínio. |
| `OWNER_USERNAME` | `auleon.aln`; só na criação inicial. |
| `OWNER_INITIAL_PASSWORD` | Senha temporária do dono; trocar no primeiro acesso. Configure antes do primeiro deploy. |
| `OWNER_DISPLAY_NAME` | `Auleon`; só na criação inicial. |
| `OWNER_TIMEZONE` | `America/Sao_Paulo`. |
| `SEED_DEMO` | `false`; `true` cria usuários fictícios com senha conhecida. Nunca habilitar no serviço real. |
| `STATIC_DIR` | `frontend/dist` relativo à raiz do código; no Docker, `/app/frontend/dist`. |
| `SESSION_DAYS` | Duração da sessão, padrão `30`. |
| `PORT` | Porta no Docker, padrão `8000`; Railway fornece a porta. |
| `FORWARDED_ALLOW_IPS` | Proxies confiáveis para Uvicorn. Docker usa `*` atrás do proxy do Railway. Não exponha diretamente esse container em rede não confiável. |

## Docker e Railway

```powershell
docker build -t alngym:1.0.0 .
docker run --rm -p 8000:8000 --env-file .env alngym:1.0.0
```

O container roda sem privilégios e espera PostgreSQL externo. Não use o SQLite padrão dentro da imagem: o diretório da aplicação não é gravável e o disco de deploy não é persistente. Para um teste HTTP local, ajuste `PUBLIC_URL=http://localhost:8000` e `SECURE_COOKIES=false` somente nesse ambiente.

No Railway, crie um serviço da aplicação e um PostgreSQL no mesmo projeto. Configure `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `APP_ENV=production`, `SEED_DEMO=false`, `SECURE_COOKIES=true`, a senha inicial e um domínio HTTPS em `PUBLIC_URL`. Use o Dockerfile na raiz, healthcheck `/api/health` com 120 segundos e reinício `ON_FAILURE` com até cinco tentativas. Mantenha uma réplica: limitação de login é local ao processo e a inicialização de tabelas não é um sistema de migrações concorrentes.

O `railway.json` existente registra essas opções no formato legado. A [documentação atual](https://docs.railway.com/config-as-code/reference) informa sua descontinuação; para serviços novos, configure também as opções diretamente no serviço ou migre para IaC. Não dependa apenas do arquivo legado.

Após configurar o destino, envie a raiz do projeto com `railway up --project ID --environment production --service alngym --detach`. Confirme o estado `SUCCESS` do deployment e teste `/api/health`, `/entrar`, `/manifest.webmanifest` e `/sw.js`. Nunca envie `.env`, bancos locais ou backups ao repositório.

## Manutenção e recuperação

Execute no diretório `backend`, com o mesmo ambiente e banco da instância:

```text
python -m app.cli reset-password auleon.aln
python -m app.cli unlock auleon.aln
python -m app.cli seed-demo
```

`reset-password` imprime uma senha temporária, exige troca e revoga as sessões existentes. `unlock` remove bloqueio por tentativas. `seed-demo` destina-se exclusivamente a homologação. Não copie senhas temporárias para tickets ou logs públicos.

O esquema é versionado com Alembic (`backend/app/migrations`). Na inicialização, `run_migrations` marca um banco antigo como `0001` e aplica as revisões pendentes. As migrações são só aditivas e idempotentes. Faça backup antes de todo deploy que traga revisão nova.

## Backup e restauração

Use ferramentas PostgreSQL compatíveis com a versão do servidor. Guarde a URL em uma variável privada do terminal e o backup em armazenamento com acesso restrito:

```powershell
pg_dump --dbname=$env:DATABASE_URL --format=custom --file=alngym.dump
pg_restore --list alngym.dump
```

Para ensaiar, provisione um banco vazio e isolado e defina `RESTORE_DATABASE_URL` para ele. Confira o destino antes de executar:

```powershell
pg_restore --dbname=$env:RESTORE_DATABASE_URL --no-owner --no-acl --exit-on-error alngym.dump
```

Conecte uma instância de homologação ao banco restaurado, confira login, semana, histórico, vínculos e contagens de registros. Registre data, versão, duração e resultado do ensaio. Não restaure sobre o banco ativo. Agende backups no provedor e revise a retenção; um arquivo gerado sem restauração validada não conclui o ensaio.

## Privacidade e limites da entrega

Respostas da API usam `no-store`; o service worker armazena a casca do app. A fila offline usa `sessionStorage`, e os cronômetros usam `localStorage` para sobreviver a recargas. Sair ou receber uma sessão expirada remove esses dados temporários. Preferências visuais permanecem. Não há envio de e-mail, push, integração automática Wellhub ou prescrição por IA.

Os documentos `00` a `08` descrevem o planejamento. O DOCX de status registra a entrega anterior. Consulte `STATUS-ENTREGA.md` para as verificações desta finalização e pendências de piloto, acessibilidade, revisão clínica e operação.
