"""FastAPI application entrypoint for EPL Forecast Lab (KHDL Team 5)."""
from __future__ import annotations

from contextlib import asynccontextmanager
import logging
import os
import threading
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .core.config import get_cors_origins
from .core.store import get_store
from .api.routes import router as v1_router
from .api.tv6_routes import router as tv6_router
from .services.live_sync_service import start_background_sync_loop

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Warm up DataStore & joblib models once at startup and run background live sync."""
    get_store()
    stop_sync = (start_background_sync_loop()
                 if os.getenv("LIVE_SYNC_ENABLED", "true").lower() not in {"0", "false", "no"}
                 else threading.Event())
    try:
        yield
    finally:
        stop_sync.set()


def create_app() -> FastAPI:
    application = FastAPI(
        title="EPL Forecast Lab API (KHDL Team 5)",
        version="1.0.0",
        description="Backend API for EPL Match Prediction, 27-Season EDA, Model Evaluation & Link Analysis.",
        lifespan=lifespan,
    )

    cors_origins = get_cors_origins()
    application.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @application.exception_handler(ValueError)
    async def value_error_handler(request: Request, exc: ValueError) -> JSONResponse:
        logger.warning("ValueError on %s: %s", request.url.path, exc)
        return JSONResponse(status_code=400, content={"detail": str(exc)})

    @application.exception_handler(FileNotFoundError)
    async def not_found_handler(request: Request, exc: FileNotFoundError) -> JSONResponse:
        logger.warning("FileNotFoundError on %s: %s", request.url.path, exc)
        return JSONResponse(status_code=404, content={"detail": "Không tìm thấy tệp dữ liệu."})

    application.include_router(v1_router, prefix="/api/v1")
    application.include_router(tv6_router, prefix="/api/v1/tv6")
    return application


app = create_app()
