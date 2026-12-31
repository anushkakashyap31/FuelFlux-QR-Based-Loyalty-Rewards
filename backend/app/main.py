"""FastAPI application entrypoint.

- API routes live under /api/v1 and always take precedence.
- If a built frontend is present (FRONTEND_DIST_DIR env var, or
  ../frontend/dist relative to backend/), it is served with an SPA fallback
  so a single process/container can host the whole product.
- Tables are created on startup as a zero-friction demo fallback; Alembic
  migrations are provided and preferred for production schema changes.
"""

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.errors import ApiError
from app.routes import router

# Import models so metadata is complete before create_all.
from app import models  # noqa: F401,E402

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.seed_on_startup:
        from app.seed import seed

        with SessionLocal() as db:
            seed(db)
    yield


app = FastAPI(
    title="FuelFlux QR Loyalty & Rewards API",
    version="1.0.0",
    description="QR-based fuel loyalty: earn points per fill-up, redeem for fuel discounts.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------- #
# Consistent error envelope
# --------------------------------------------------------------------------- #
@app.exception_handler(ApiError)
async def api_error_handler(_request: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content=exc.to_payload())


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    code = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}.get(exc.status_code, "HTTP_ERROR")
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": code, "message": str(exc.detail)}},
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    details = [
        {
            "field": ".".join(str(part) for part in err["loc"] if part != "body"),
            "message": err["msg"],
            "type": err["type"],
        }
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request validation failed.",
                "details": details,
            }
        },
    )


app.include_router(router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "fuelflux-qr-loyalty"}


# --------------------------------------------------------------------------- #
# Frontend static serving (optional; API routes above take precedence)
# --------------------------------------------------------------------------- #
def _frontend_dist_dir() -> Path | None:
    configured = settings.frontend_dist_dir or os.getenv("FRONTEND_DIST_DIR")
    candidates = []
    if configured:
        candidates.append(Path(configured))
    # backend/app/main.py -> project root is parents[2]
    candidates.append(Path(__file__).resolve().parents[2] / "frontend" / "dist")
    for candidate in candidates:
        if (candidate / "index.html").is_file():
            return candidate.resolve()
    return None


_DIST_DIR = _frontend_dist_dir()

if _DIST_DIR is not None:
    _assets = _DIST_DIR / "assets"
    if _assets.is_dir():
        app.mount("/assets", StaticFiles(directory=_assets), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str):
        if full_path.startswith("api/") or full_path == "health":
            return JSONResponse(
                status_code=404,
                content={"error": {"code": "NOT_FOUND", "message": "Resource not found."}},
            )
        candidate = (_DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and _DIST_DIR in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(_DIST_DIR / "index.html")

else:

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {
            "service": "fuelflux-qr-loyalty",
            "status": "ok",
            "docs": "/docs",
            "health": "/health",
        }