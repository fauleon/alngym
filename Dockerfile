# ALN Gym — imagem única: a API (FastAPI) serve a PWA compilada no mesmo domínio.

# ---------------------------------------------------------------- 1) PWA (React + Vite)
FROM node:24-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------------------------------------------------------------- 2) API servindo a PWA
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    APP_ENV=production \
    STATIC_DIR=/app/frontend/dist \
    FORWARDED_ALLOW_IPS=*
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install -r backend/requirements.txt
COPY backend/app backend/app
COPY --from=web /web/dist frontend/dist
RUN useradd --create-home --uid 10001 aln
USER aln
WORKDIR /app/backend
EXPOSE 8000
# --proxy-headers + FORWARDED_ALLOW_IPS: atrás do proxy do Railway o esquema real é https
# (cookies seguros e links de convite corretos). O Railway define $PORT.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
