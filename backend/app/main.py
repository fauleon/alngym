from __future__ import annotations

import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse

from . import db as dbmod
from .config import settings
from .db import Base
from .errors import not_found
from .routers import account, auth, care, clinical, gyms, health, nutrition, plan, program, training, workouts
from .security import CSRFMiddleware, SecurityHeadersMiddleware
from .seed import run_seed

APP_VERSION = "1.0.0"

mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("font/woff2", ".woff2")


def init_database(url: str | None = None) -> None:
    dbmod.configure(url)
    from . import models  # noqa: F401  (registra as tabelas)
    from .migrate import run_migrations

    # Alembic: banco novo recebe o esquema completo; banco antigo recebe só o que falta.
    run_migrations(dbmod.engine)
    with dbmod.SessionLocal() as session:
        run_seed(session)


def _static_headers(rel: str) -> dict:
    name = rel.rsplit("/", 1)[-1]
    if rel.startswith("assets/"):
        return {"Cache-Control": "public, max-age=31536000, immutable"}
    if name in {"sw.js", "registerSW.js", "index.html"} or name.endswith(".webmanifest") or name.startswith("workbox-"):
        return {"Cache-Control": "no-cache"}
    return {"Cache-Control": "public, max-age=86400"}


def mount_frontend(app: FastAPI) -> None:
    static = Path(settings.static_dir)
    index = static / "index.html"
    if not index.exists():
        @app.get("/", include_in_schema=False)
        def no_frontend():
            return JSONResponse({"app": "ALN Gym API", "frontend": "não compilado — rode npm run build em frontend/"})
        return

    root = static.resolve()

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise not_found()
        if full_path:
            target = (static / full_path).resolve()
            if target.is_file() and (root in target.parents):
                return FileResponse(target, headers=_static_headers(full_path))
        return FileResponse(index, headers={"Cache-Control": "no-cache"})


def create_app(database_url: str | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_database(database_url)
        yield

    app = FastAPI(
        title="ALN Gym",
        version=APP_VERSION,
        lifespan=lifespan,
        docs_url=None if settings.is_prod else "/api/docs",
        openapi_url=None if settings.is_prod else "/api/openapi.json",
        redoc_url=None,
    )
    app.add_middleware(GZipMiddleware, minimum_size=1200)
    app.add_middleware(CSRFMiddleware)
    app.add_middleware(SecurityHeadersMiddleware)

    @app.get("/api/health", include_in_schema=False)
    def health_check():
        return {"ok": True, "version": APP_VERSION}

    for module in (auth, account, training, clinical, plan, program, gyms, nutrition, health, care, workouts):
        app.include_router(module.router)
    mount_frontend(app)
    return app


app = create_app()
