from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.crud.block import get_block
from app.crud.unit import (
    create_unit,
    delete_unit,
    get_unit,
    get_unit_by_catastro,
    get_units,
    update_unit,
)
from app.schemas.auth import AuthenticatedUser
from app.schemas.unit import (
    HousingUnitCreate,
    HousingUnitDetailRead,
    HousingUnitRead,
    HousingUnitUpdate,
)
from app.security.dependencies import require_roles
from app.security.roles import ADMIN_ONLY, PROPERTY_WRITE_ROLES, READ_ROLES

router = APIRouter(
    prefix="/units",
    tags=["Inmuebles y Lotes (RF-36)"],
)


@router.post(
    "",
    response_model=HousingUnitRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar inmueble, vivienda o lote (RF-36)",
)
@router.post(
    "/",
    response_model=HousingUnitRead,
    status_code=status.HTTP_201_CREATED,
    include_in_schema=False,
)
def create_unit_endpoint(
    obj_in: HousingUnitCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*PROPERTY_WRITE_ROLES)),
):
    # Verificar existencia de la manzana / torre
    block = get_block(db, obj_in.block_id)
    if not block:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La manzana o torre especificada no existe",
        )

    # Verificar código catastral único
    existing_catastro = get_unit_by_catastro(db, obj_in.codigo_catastral)
    if existing_catastro:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe un lote o predio con código catastral {obj_in.codigo_catastral}",
        )

    try:
        return create_unit(db, obj_in)
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Error de integridad al registrar el inmueble",
        )


@router.get(
    "",
    response_model=list[HousingUnitDetailRead],
    summary="Listar inmuebles y lotes con filtros (RF-36)",
)
@router.get(
    "/",
    response_model=list[HousingUnitDetailRead],
    include_in_schema=False,
)
def list_units_endpoint(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    block_id: UUID | None = Query(None, description="Filtrar por manzana/torre"),
    tipo_lote: str | None = Query(
        None,
        pattern="^(TERRENO_VACIO|CASA_CONSTRUIDA|EN_CONSTRUCCION|DEPARTAMENTO|COMERCIAL)$",
        description="Filtrar por tipo de lote",
    ),
    owner_id: UUID | None = Query(None, description="Filtrar por propietario"),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    return get_units(
        db,
        skip=skip,
        limit=limit,
        block_id=block_id,
        tipo_lote=tipo_lote,
        owner_id=owner_id,
    )


@router.get(
    "/{id}",
    response_model=HousingUnitDetailRead,
    summary="Consultar inmueble o lote por ID",
)
def get_unit_endpoint(
    id: UUID,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    unit = get_unit(db, id)
    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Inmueble o lote no encontrado",
        )
    return unit


@router.get(
    "/by-catastro/{codigo_catastral}",
    response_model=HousingUnitDetailRead,
    summary="Consultar inmueble por código catastral",
)
def get_unit_by_catastro_endpoint(
    codigo_catastral: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    unit = get_unit_by_catastro(db, codigo_catastral)
    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No se encontró ningún predio con código catastral {codigo_catastral}",
        )
    return unit


@router.patch(
    "/{id}",
    response_model=HousingUnitRead,
    summary="Actualizar datos de lote, m2, alícuota o propietario (RF-36)",
)
def update_unit_endpoint(
    id: UUID,
    obj_in: HousingUnitUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*PROPERTY_WRITE_ROLES)),
):
    unit = get_unit(db, id)
    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Inmueble o lote no encontrado",
        )

    if obj_in.block_id:
        block = get_block(db, obj_in.block_id)
        if not block:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="La manzana o torre especificada no existe",
            )

    if obj_in.codigo_catastral and obj_in.codigo_catastral != unit.codigo_catastral:
        existing = get_unit_by_catastro(db, obj_in.codigo_catastral)
        if existing and existing.id != id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe otro inmueble con código catastral {obj_in.codigo_catastral}",
            )

    return update_unit(db, unit, obj_in)


@router.delete(
    "/{id}",
    response_model=HousingUnitRead,
    summary="Baja lógica de lote o vivienda",
)
def delete_unit_endpoint(
    id: UUID,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*ADMIN_ONLY)),
):
    unit = get_unit(db, id)
    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Inmueble o lote no encontrado",
        )
    return delete_unit(db, unit)

