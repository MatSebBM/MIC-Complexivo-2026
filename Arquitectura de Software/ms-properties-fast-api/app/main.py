from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI

from app.api.v1.api import api_router
from app.core.config import settings
from app.middleware.backup_write_gate import install_write_gate


@asynccontextmanager
async def lifespan(app: FastAPI):
    print(f"🚀 Iniciando {settings.APP_NAME}...")

    # El esquema y los datos de demostración se gestionan explícitamente.
    # No se realizan escrituras implícitas durante el arranque.

    # Cliente HTTP para introspección con ms-users-nestjs
    timeout = httpx.Timeout(
        settings.USER_SERVICE_TIMEOUT_SECONDS,
        connect=2.0,
    )

    app.state.user_service_client = httpx.AsyncClient(
        base_url=(settings.USER_SERVICE_URL.rstrip("/")),
        timeout=timeout,
        follow_redirects=False,
    )

    app.state.finances_service_client = httpx.AsyncClient(
        base_url=settings.FINANCES_SERVICE_URL.rstrip("/"),
        timeout=httpx.Timeout(settings.FINANCES_SERVICE_TIMEOUT_SECONDS, connect=2.0),
        follow_redirects=False,
    )

    print(f"✅ {settings.APP_NAME} inicializado correctamente")

    try:
        yield
    finally:
        await app.state.user_service_client.aclose()
        await app.state.finances_service_client.aclose()
        print(f"🛑 {settings.APP_NAME} detenido")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Microservicio de Gestión de Inmuebles, Lotes, Vivienda y Censo Vehicular (Módulo 9)",
    lifespan=lifespan,
)


install_write_gate(app)


@app.get(
    "/health",
    tags=["Health"],
)
def health():
    return {
        "status": "ok",
        "service": settings.APP_NAME,
    }


app.include_router(
    api_router,
    prefix=settings.API_V1_STR,
)
