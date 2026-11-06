from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.unit import HousingUnit
from app.schemas.unit import HousingUnitCreate, HousingUnitUpdate


def create_unit(db: Session, obj_in: HousingUnitCreate) -> HousingUnit:
    db_obj = HousingUnit(**obj_in.model_dump())
    db.add(db_obj)
    db.commit()
    db.refresh(db_obj)
    return db_obj


def get_unit(db: Session, unit_id: UUID) -> HousingUnit | None:
    stmt = (
        select(HousingUnit)
        .options(joinedload(HousingUnit.block))
        .where(
            HousingUnit.id == unit_id,
            HousingUnit.fecha_eliminacion.is_(None),
        )
    )
    return db.scalar(stmt)


def get_unit_by_catastro(db: Session, codigo_catastral: str) -> HousingUnit | None:
    stmt = select(HousingUnit).where(
        HousingUnit.codigo_catastral == codigo_catastral,
        HousingUnit.fecha_eliminacion.is_(None),
    )
    return db.scalar(stmt)


def get_units(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    block_id: UUID | None = None,
    tipo_lote: str | None = None,
    owner_id: UUID | None = None,
) -> list[HousingUnit]:
    stmt = (
        select(HousingUnit)
        .options(joinedload(HousingUnit.block))
        .where(HousingUnit.fecha_eliminacion.is_(None))
    )
    if block_id:
        stmt = stmt.where(HousingUnit.block_id == block_id)
    if tipo_lote:
        stmt = stmt.where(HousingUnit.tipo_lote == tipo_lote)
    if owner_id:
        stmt = stmt.where(HousingUnit.owner_id == owner_id)

    stmt = stmt.offset(skip).limit(limit).order_by(HousingUnit.numero_unidad.asc())
    return list(db.scalars(stmt).all())


def update_unit(
    db: Session,
    db_obj: HousingUnit,
    obj_in: HousingUnitUpdate,
) -> HousingUnit:
    update_data = obj_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_obj, field, value)

    db.commit()
    db.refresh(db_obj)
    return db_obj


def delete_unit(db: Session, db_obj: HousingUnit) -> HousingUnit:
    db_obj.estado = False
    db_obj.fecha_eliminacion = datetime.now(timezone.utc)
    db.commit()
    db.refresh(db_obj)
    return db_obj

