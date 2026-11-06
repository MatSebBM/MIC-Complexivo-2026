from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.crud.occupancy import (
    create_occupancy,
    delete_occupancy,
    get_occupancies,
    get_occupancies_by_unit,
    get_occupancy,
    update_occupancy,
)
from app.crud.unit import get_unit
from app.schemas.auth import AuthenticatedUser
from app.schemas.occupancy import (
    OccupancyCreate,
    OccupancyRead,
    OccupancyUpdate,
)
from app.security.dependencies import require_roles
from app.security.roles import ADMIN_ONLY, OCCUPANCY_WRITE_ROLES, READ_ROLES

router = APIRouter(
    prefix="/occupancies",
    tags=["Control de Ocupación e Inquilinos (RF-37)"],
)


@router.post(
    "/",
    response_model=OccupancyRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar estado de ocupación o contrato de alquiler (RF-37)",
)
def create_occupancy_endpoint(
    obj_in: OccupancyCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*OCCUPANCY_WRITE_ROLES)),
):
    unit = get_unit(db, obj_in.unit_id)
    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La unidad habitacional o lote especificado no existe",
        )
    return create_occupancy(db, obj_in)


@router.get(
    "",
    response_model=list[OccupancyRead],
    summary="Listar registros de ocupación y contratos",
)
@router.get(
    "/",
    response_model=list[OccupancyRead],
    include_in_schema=False,
)
def list_occupancies_endpoint(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    estado_vivienda: str | None = Query(
        None,
        pattern="^(PROPIETARIO|ARRENDATARIO|DESOCUPADO|EN_CONSTRUCCION)$",
    ),
    solo_vigentes: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    return get_occupancies(
        db,
        skip=skip,
        limit=limit,
        estado_vivienda=estado_vivienda,
        solo_vigentes=solo_vigentes,
    )


@router.get(
    "/{id}",
    response_model=OccupancyRead,
    summary="Consultar registro de ocupación por ID",
)
def get_occupancy_endpoint(
    id: UUID,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    occupancy = get_occupancy(db, id)
    if not occupancy:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de ocupación no encontrado",
        )
    return occupancy


@router.get(
    "/by-unit/{unit_id}",
    response_model=list[OccupancyRead],
    summary="Consultar ocupaciones por unidad o lote",
)
def get_occupancies_by_unit_endpoint(
    unit_id: UUID,
    solo_vigentes: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    return get_occupancies_by_unit(db, unit_id, solo_vigentes=solo_vigentes)


@router.patch(
    "/{id}",
    response_model=OccupancyRead,
    summary="Actualizar contrato o datos de ocupación",
)
def update_occupancy_endpoint(
    id: UUID,
    obj_in: OccupancyUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*OCCUPANCY_WRITE_ROLES)),
):
    occupancy = get_occupancy(db, id)
    if not occupancy:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de ocupación no encontrado",
        )
    return update_occupancy(db, occupancy, obj_in)


@router.delete(
    "/{id}",
    response_model=OccupancyRead,
    summary="Finalizar o dar de baja registro de ocupación",
)
def delete_occupancy_endpoint(
    id: UUID,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*ADMIN_ONLY)),
):
    occupancy = get_occupancy(db, id)
    if not occupancy:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de ocupación no encontrado",
        )
    return delete_occupancy(db, occupancy)

