from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.crud.unit import get_unit
from app.crud.vehicle import (
    create_vehicle,
    delete_vehicle,
    get_vehicle,
    get_vehicle_by_placa,
    get_vehicle_by_tag,
    get_vehicles,
    get_vehicles_by_unit,
    update_vehicle,
)
from app.schemas.auth import AuthenticatedUser
from app.schemas.vehicle import (
    VehicleCreate,
    VehicleRead,
    VehicleUpdate,
)
from app.security.dependencies import require_roles
from app.security.roles import READ_ROLES, VEHICLE_WRITE_ROLES

router = APIRouter(
    prefix="/vehicles",
    tags=["Censo de Vehículos (RF-38)"],
)


@router.post(
    "/",
    response_model=VehicleRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar vehículo en censo (RF-38)",
)
def create_vehicle_endpoint(
    obj_in: VehicleCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*VEHICLE_WRITE_ROLES)),
):
    # Validar existencia de la unidad
    unit = get_unit(db, obj_in.unit_id)
    if not unit:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La unidad habitacional o lote especificado no existe",
        )

    # Validar placa única
    existing_placa = get_vehicle_by_placa(db, obj_in.placa)
    if existing_placa:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya se encuentra registrado un vehículo con placa {obj_in.placa.upper()}",
        )

    # Validar tag de garita único si se proporcionó
    if obj_in.tag_garita:
        existing_tag = get_vehicle_by_tag(db, obj_in.tag_garita)
        if existing_tag:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"El tag de garita {obj_in.tag_garita} ya está asignado a otro vehículo",
            )

    try:
        return create_vehicle(db, obj_in)
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Error de integridad al registrar vehículo",
        )


@router.get(
    "",
    response_model=list[VehicleRead],
    summary="Listar censo de vehículos",
)
@router.get(
    "/",
    response_model=list[VehicleRead],
    include_in_schema=False,
)
def list_vehicles_endpoint(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    solo_activos: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    return get_vehicles(db, skip=skip, limit=limit, solo_activos=solo_activos)


@router.get(
    "/{id}",
    response_model=VehicleRead,
    summary="Consultar vehículo por ID",
)
def get_vehicle_endpoint(
    id: UUID,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    vehicle = get_vehicle(db, id)
    if not vehicle:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehículo no encontrado",
        )
    return vehicle


@router.get(
    "/by-unit/{unit_id}",
    response_model=list[VehicleRead],
    summary="Consultar vehículos registrados por unidad habitacional",
)
def get_vehicles_by_unit_endpoint(
    unit_id: UUID,
    solo_activos: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    return get_vehicles_by_unit(db, unit_id, solo_activos=solo_activos)


@router.get(
    "/by-placa/{placa}",
    response_model=VehicleRead,
    summary="Búsqueda de vehículo por placa (Control de Garita)",
)
def get_vehicle_by_placa_endpoint(
    placa: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    vehicle = get_vehicle_by_placa(db, placa)
    if not vehicle:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No se encontró vehículo registrado con placa {placa.upper()}",
        )
    return vehicle


@router.get(
    "/by-tag/{tag_garita}",
    response_model=VehicleRead,
    summary="Búsqueda de vehículo por tag/RFID (Control de Acceso Garita)",
)
def get_vehicle_by_tag_endpoint(
    tag_garita: str,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    vehicle = get_vehicle_by_tag(db, tag_garita)
    if not vehicle:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No se encontró vehículo asociado al tag de garita {tag_garita}",
        )
    return vehicle


@router.patch(
    "/{id}",
    response_model=VehicleRead,
    summary="Actualizar datos de vehículo o tag de garita",
)
def update_vehicle_endpoint(
    id: UUID,
    obj_in: VehicleUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*VEHICLE_WRITE_ROLES)),
):
    vehicle = get_vehicle(db, id)
    if not vehicle:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehículo no encontrado",
        )

    if obj_in.placa and obj_in.placa.strip().upper() != vehicle.placa:
        existing = get_vehicle_by_placa(db, obj_in.placa)
        if existing and existing.id != id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe otro vehículo con placa {obj_in.placa.strip().upper()}",
            )

    if obj_in.tag_garita and obj_in.tag_garita.strip() != vehicle.tag_garita:
        existing = get_vehicle_by_tag(db, obj_in.tag_garita)
        if existing and existing.id != id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"El tag de garita {obj_in.tag_garita} ya está asignado a otro vehículo",
            )

    return update_vehicle(db, vehicle, obj_in)


@router.delete(
    "/{id}",
    response_model=VehicleRead,
    summary="Baja de vehículo del censo",
)
def delete_vehicle_endpoint(
    id: UUID,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*VEHICLE_WRITE_ROLES)),
):
    vehicle = get_vehicle(db, id)
    if not vehicle:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehículo no encontrado",
        )
    return delete_vehicle(db, vehicle)

