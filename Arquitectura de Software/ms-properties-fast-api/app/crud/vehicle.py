from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.vehicle import Vehicle
from app.schemas.vehicle import VehicleCreate, VehicleUpdate


def create_vehicle(db: Session, obj_in: VehicleCreate) -> Vehicle:
    db_obj = Vehicle(**obj_in.model_dump())
    db.add(db_obj)
    db.commit()
    db.refresh(db_obj)
    return db_obj


def get_vehicle(db: Session, vehicle_id: UUID) -> Vehicle | None:
    stmt = select(Vehicle).where(
        Vehicle.id == vehicle_id,
        Vehicle.fecha_eliminacion.is_(None),
    )
    return db.scalar(stmt)


def get_vehicle_by_placa(db: Session, placa: str) -> Vehicle | None:
    stmt = select(Vehicle).where(
        Vehicle.placa == placa.strip().upper(),
        Vehicle.fecha_eliminacion.is_(None),
    )
    return db.scalar(stmt)


def get_vehicle_by_tag(db: Session, tag_garita: str) -> Vehicle | None:
    stmt = select(Vehicle).where(
        Vehicle.tag_garita == tag_garita.strip(),
        Vehicle.fecha_eliminacion.is_(None),
    )
    return db.scalar(stmt)


def get_vehicles_by_unit(
    db: Session,
    unit_id: UUID,
    solo_activos: bool = True,
) -> list[Vehicle]:
    stmt = select(Vehicle).where(
        Vehicle.unit_id == unit_id,
        Vehicle.fecha_eliminacion.is_(None),
    )
    if solo_activos:
        stmt = stmt.where(Vehicle.activo.is_(True))
    stmt = stmt.order_by(Vehicle.placa.asc())
    return list(db.scalars(stmt).all())


def get_vehicles(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    solo_activos: bool = True,
) -> list[Vehicle]:
    stmt = select(Vehicle).where(Vehicle.fecha_eliminacion.is_(None))
    if solo_activos:
        stmt = stmt.where(Vehicle.activo.is_(True))
    stmt = stmt.offset(skip).limit(limit).order_by(Vehicle.placa.asc())
    return list(db.scalars(stmt).all())


def update_vehicle(
    db: Session,
    db_obj: Vehicle,
    obj_in: VehicleUpdate,
) -> Vehicle:
    update_data = obj_in.model_dump(exclude_unset=True)
    if "placa" in update_data and update_data["placa"]:
        update_data["placa"] = update_data["placa"].strip().upper()
    for field, value in update_data.items():
        setattr(db_obj, field, value)

    db.commit()
    db.refresh(db_obj)
    return db_obj


def delete_vehicle(db: Session, db_obj: Vehicle) -> Vehicle:
    db_obj.activo = False
    db_obj.fecha_eliminacion = datetime.now(timezone.utc)
    db.commit()
    db.refresh(db_obj)
    return db_obj

