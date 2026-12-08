"""Coordina escrituras HTTP con el bloqueo de respaldo de PostgreSQL."""
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.concurrency import run_in_threadpool
from app.db.session import engine

LOCK = "sgc_backup_write_gate"


def acquire_shared():
    connection = engine.connect()
    try:
        acquired = connection.execute(text('SELECT pg_try_advisory_lock_shared(hashtext(:key))'), {'key': LOCK}).scalar_one()
        if not acquired:
            connection.close()
            return None
        return connection
    except BaseException:
        connection.close()
        raise


def release_shared(connection):
    try:
        connection.execute(text('SELECT pg_advisory_unlock_shared(hashtext(:key))'), {'key': LOCK})
    finally:
        connection.close()


def install_write_gate(app: FastAPI):
    @app.middleware('http')
    async def guard(request: Request, call_next):
        if request.method not in {'POST', 'PUT', 'PATCH', 'DELETE'} or request.url.path == '/api/v1/catastro/exportar-respaldo':
            return await call_next(request)
        try:
            connection = await run_in_threadpool(acquire_shared)
        except Exception:
            return JSONResponse(status_code=503, content={'detail': 'No se pudo verificar la pausa de escrituras'})
        if connection is None:
            return JSONResponse(status_code=503, content={'detail': 'Las escrituras están pausadas temporalmente por un respaldo'})
        try:
            return await call_next(request)
        finally:
            await run_in_threadpool(release_shared, connection)
