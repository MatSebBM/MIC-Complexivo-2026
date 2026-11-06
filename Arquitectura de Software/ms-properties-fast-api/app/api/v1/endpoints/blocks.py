from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.crud.block import (
    create_block,
    delete_block,
    get_block,
    get_block_by_code,
    get_blocks,
    update_block,
)
from app.schemas.auth import AuthenticatedUser
from app.schemas.block import BlockCreate, BlockRead, BlockUpdate
from app.security.dependencies import require_roles
from app.security.roles import ADMIN_ONLY, PROPERTY_WRITE_ROLES, READ_ROLES

router = APIRouter(
    prefix="/blocks",
    tags=["Manzanas y Torres"],
)


@router.post(
    "/",
    response_model=BlockRead,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar manzana o torre",
)
def create_block_endpoint(
    obj_in: BlockCreate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*PROPERTY_WRITE_ROLES)),
):
    existing = get_block_by_code(db, obj_in.codigo)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe una manzana/torre con código {obj_in.codigo}",
        )
    try:
        return create_block(db, obj_in)
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Error de integridad al registrar manzana/torre",
        )


@router.get(
    "",
    response_model=list[BlockRead],
    summary="Listar manzanas y torres",
)
@router.get(
    "/",
    response_model=list[BlockRead],
    include_in_schema=False,
)
def list_blocks_endpoint(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    tipo: str | None = Query(None, pattern="^(MANZANA|TORRE)$"),
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    return get_blocks(db, skip=skip, limit=limit, tipo=tipo)


@router.get(
    "/{id}",
    response_model=BlockRead,
    summary="Consultar manzana o torre por ID",
)
def get_block_endpoint(
    id: UUID,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*READ_ROLES)),
):
    block = get_block(db, id)
    if not block:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Manzana o torre no encontrada",
        )
    return block


@router.patch(
    "/{id}",
    response_model=BlockRead,
    summary="Actualizar manzana o torre",
)
def update_block_endpoint(
    id: UUID,
    obj_in: BlockUpdate,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*PROPERTY_WRITE_ROLES)),
):
    block = get_block(db, id)
    if not block:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Manzana o torre no encontrada",
        )
    if obj_in.codigo and obj_in.codigo != block.codigo:
        existing = get_block_by_code(db, obj_in.codigo)
        if existing and existing.id != id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe otra manzana/torre con código {obj_in.codigo}",
            )
    return update_block(db, block, obj_in)


@router.delete(
    "/{id}",
    response_model=BlockRead,
    summary="Baja lógica de manzana o torre",
)
def delete_block_endpoint(
    id: UUID,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(require_roles(*ADMIN_ONLY)),
):
    block = get_block(db, id)
    if not block:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Manzana o torre no encontrada",
        )
    return delete_block(db, block)

