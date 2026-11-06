from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.block import BlockSector
from app.schemas.block import BlockCreate, BlockUpdate


def create_block(db: Session, obj_in: BlockCreate) -> BlockSector:
    db_obj = BlockSector(**obj_in.model_dump())
    db.add(db_obj)
    db.commit()
    db.refresh(db_obj)
    return db_obj


def get_block(db: Session, block_id: UUID) -> BlockSector | None:
    stmt = select(BlockSector).where(
        BlockSector.id == block_id,
        BlockSector.fecha_eliminacion.is_(None),
    )
    return db.scalar(stmt)


def get_block_by_code(db: Session, codigo: str) -> BlockSector | None:
    stmt = select(BlockSector).where(
        BlockSector.codigo == codigo,
        BlockSector.fecha_eliminacion.is_(None),
    )
    return db.scalar(stmt)


def get_blocks(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    tipo: str | None = None,
) -> list[BlockSector]:
    stmt = select(BlockSector).where(BlockSector.fecha_eliminacion.is_(None))
    if tipo:
        stmt = stmt.where(BlockSector.tipo == tipo)
    stmt = stmt.offset(skip).limit(limit).order_by(BlockSector.codigo.asc())
    return list(db.scalars(stmt).all())


def update_block(
    db: Session,
    db_obj: BlockSector,
    obj_in: BlockUpdate,
) -> BlockSector:
    update_data = obj_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_obj, field, value)

    db.commit()
    db.refresh(db_obj)
    return db_obj


def delete_block(db: Session, db_obj: BlockSector) -> BlockSector:
    db_obj.estado = False
    db_obj.fecha_eliminacion = datetime.now(timezone.utc)
    db.commit()
    db.refresh(db_obj)
    return db_obj

