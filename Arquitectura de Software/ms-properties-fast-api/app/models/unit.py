from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    func,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base

if TYPE_CHECKING:
    from app.models.block import BlockSector
    from app.models.occupancy import Occupancy
    from app.models.vehicle import Vehicle


class HousingUnit(Base):
    """
    Representa una unidad habitacional, predio o lote de terreno en el condominio.
    RF-36: Catálogo de Inmuebles por vivienda (m2, alícuota, parqueaderos, bodegas).
    """
    __tablename__ = "housing_units"

    __table_args__ = (
        CheckConstraint(
            "area_m2 > 0",
            name="chk_housing_unit_area_m2",
        ),
        CheckConstraint(
            "alicuota_coeficiente >= 0",
            name="chk_housing_unit_alicuota",
        ),
        CheckConstraint(
            "parqueaderos >= 0",
            name="chk_housing_unit_parqueaderos",
        ),
        CheckConstraint(
            "bodegas >= 0",
            name="chk_housing_unit_bodegas",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )

    block_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("blocks.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    numero_unidad: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        index=True,
    )

    codigo_catastral: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False,
        index=True,
    )

    tipo_lote: Mapped[str] = mapped_column(
        String(50),
        default="TERRENO_VACIO",  # 'TERRENO_VACIO', 'CASA_CONSTRUIDA', 'EN_CONSTRUCCION', 'DEPARTAMENTO', 'COMERCIAL'
        nullable=False,
    )

    area_m2: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
    )

    alicuota_coeficiente: Mapped[Decimal] = mapped_column(
        Numeric(8, 4),
        default=Decimal("0.0000"),
        nullable=False,
    )

    parqueaderos: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    bodegas: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    # Enlace opcional con el propietario en ms-users (RF-01)
    owner_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        nullable=True,
        index=True,
    )

    estado: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    fecha_creacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    fecha_actualizacion: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    fecha_eliminacion: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    block: Mapped["BlockSector"] = relationship(
        "BlockSector",
        back_populates="units",
    )

    occupancies: Mapped[list["Occupancy"]] = relationship(
        "Occupancy",
        back_populates="unit",
        cascade="all, delete-orphan",
    )

    vehicles: Mapped[list["Vehicle"]] = relationship(
        "Vehicle",
        back_populates="unit",
        cascade="all, delete-orphan",
    )

