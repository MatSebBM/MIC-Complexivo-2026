from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.occupancy import Occupancy
from app.schemas.occupancy import OccupancyCreate, OccupancyUpdate


def create_occupancy(db: Session, obj_in: OccupancyCreate) -> Occupancy:
    db_obj = Occupancy(**obj_in.model_dump())
    db.add(db_obj)
    db.commit()
    db.refresh(db_obj)
    return db_obj


def get_occupancy(db: Session, occupancy_id: UUID) -> Occupancy | None:
    stmt = select(Occupancy).where(
        Occupancy.id == occupancy_id,
        Occupancy.fecha_eliminacion.is_(None),
    )
    return db.scalar(stmt)


def get_occupancies_by_unit(
    db: Session,
    unit_id: UUID,
    solo_vigentes: bool = True,
) -> list[Occupancy]:
    stmt = select(Occupancy).where(
        Occupancy.unit_id == unit_id,
        Occupancy.fecha_eliminacion.is_(None),
    )
    if solo_vigentes:
        stmt = stmt.where(Occupancy.vigente.is_(True))
    stmt = stmt.order_by(Occupancy.fecha_creacion.desc())
    return list(db.scalars(stmt).all())


def get_occupancies(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    estado_vivienda: str | None = None,
    solo_vigentes: bool = True,
) -> list[Occupancy]:
    stmt = select(Occupancy).where(Occupancy.fecha_eliminacion.is_(None))
    if estado_vivienda:
        stmt = stmt.where(Occupancy.estado_vivienda == estado_vivienda)
    if solo_vigentes:
        stmt = stmt.where(Occupancy.vigente.is_(True))
    stmt = stmt.offset(skip).limit(limit).order_by(Occupancy.fecha_creacion.desc())
    return list(db.scalars(stmt).all())


def update_occupancy(
    db: Session,
    db_obj: Occupancy,
    obj_in: OccupancyUpdate,
) -> Occupancy:
    update_data = obj_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_obj, field, value)

    db.commit()
    db.refresh(db_obj)
    return db_obj


def delete_occupancy(db: Session, db_obj: Occupancy) -> Occupancy:
    db_obj.vigente = False
    db_obj.fecha_eliminacion = datetime.now(timezone.utc)
    db.commit()
    db.refresh(db_obj)
    return db_obj

