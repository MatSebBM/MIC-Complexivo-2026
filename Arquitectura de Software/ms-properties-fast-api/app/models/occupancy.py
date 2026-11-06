from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base_class import Base

if TYPE_CHECKING:
    from app.models.unit import HousingUnit


class Occupancy(Base):
    """
    Control de ocupación y contratos de alquiler de la vivienda / lote.
    RF-37: Control de Ocupación e Inquilinos (propietario, arrendatario, desocupado, en construcción).
    """
    __tablename__ = "occupancies"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )

    unit_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("housing_units.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    estado_vivienda: Mapped[str] = mapped_column(
        String(30),
        default="DESOCUPADO",  # 'PROPIETARIO', 'ARRENDATARIO', 'DESOCUPADO', 'EN_CONSTRUCCION'
        nullable=False,
    )

    # Datos del arrendatario si aplica
    inquilino_nombre: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True,
    )

    inquilino_identificacion: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    inquilino_telefono: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
    )

    inquilino_email: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    # Fechas de contrato de alquiler
    contrato_inicio: Mapped[date | None] = mapped_column(
        Date,
        nullable=True,
    )

    contrato_fin: Mapped[date | None] = mapped_column(
        Date,
        nullable=True,
    )

    monto_garantia: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 2),
        nullable=True,
    )

    monto_alquiler: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 2),
        nullable=True,
    )

    observaciones: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    vigente: Mapped[bool] = mapped_column(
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

    unit: Mapped["HousingUnit"] = relationship(
        "HousingUnit",
        back_populates="occupancies",
    )

