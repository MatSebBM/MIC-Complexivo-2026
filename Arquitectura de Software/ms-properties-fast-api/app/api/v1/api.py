from fastapi import APIRouter

from app.api.v1.endpoints.blocks import router as blocks_router
from app.api.v1.endpoints.occupancies import router as occupancies_router
from app.api.v1.endpoints.units import router as units_router
from app.api.v1.endpoints.vehicles import router as vehicles_router
from app.api.v1.endpoints.properties import router as properties_router
from app.api.v1.endpoints.configuracion import router as configuracion_router
from app.api.v1.endpoints.catastro import router as catastro_router
from app.api.v1.endpoints.respaldo import router as respaldo_router
from app.api.v1.endpoints.asambleas import router as asambleas_router
from app.api.v1.endpoints.directorio import router as directorio_router

api_router = APIRouter()
# Las rutas heredadas carecen de aislamiento por conjunto y no se publican.
# Se rehabilitarán cuando apliquen el contexto del usuario en todas las consultas.
# api_router.include_router(blocks_router)
# api_router.include_router(units_router)
# api_router.include_router(occupancies_router)
# api_router.include_router(vehicles_router)
# El catálogo antiguo sigue cerrado hasta adaptar todos sus filtros.
# api_router.include_router(properties_router)

api_router.include_router(configuracion_router)

api_router.include_router(catastro_router)

api_router.include_router(respaldo_router)

api_router.include_router(asambleas_router)

api_router.include_router(directorio_router)
