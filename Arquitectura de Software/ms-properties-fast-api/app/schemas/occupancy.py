from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class OccupancyBase(BaseModel):
    unit_id: UUID
    estado_vivienda: str = Field(
        "DESOCUPADO",
        pattern="^(PROPIETARIO|ARRENDATARIO|DESOCUPADO|EN_CONSTRUCCION)$",
        examples=["PROPIETARIO", "ARRENDATARIO", "DESOCUPADO", "EN_CONSTRUCCION"],
    )
    inquilino_nombre: str | None = Field(None, max_length=150)
    inquilino_identificacion: str | None = Field(None, max_length=20)
    inquilino_telefono: str | None = Field(None, max_length=50)
    inquilino_email: str | None = Field(None, max_length=100)
    contrato_inicio: date | None = None
    contrato_fin: date | None = None
    monto_garantia: Decimal | None = Field(None, ge=0, decimal_places=2)
    monto_alquiler: Decimal | None = Field(None, ge=0, decimal_places=2)
    observaciones: str | None = None
    vigente: bool = True


class OccupancyCreate(OccupancyBase):
    pass


class OccupancyUpdate(BaseModel):
    unit_id: UUID | None = None
    estado_vivienda: str | None = Field(
        None,
        pattern="^(PROPIETARIO|ARRENDATARIO|DESOCUPADO|EN_CONSTRUCCION)$",
    )
    inquilino_nombre: str | None = Field(None, max_length=150)
    inquilino_identificacion: str | None = Field(None, max_length=20)
    inquilino_telefono: str | None = Field(None, max_length=50)
    inquilino_email: str | None = Field(None, max_length=100)
    contrato_inicio: date | None = None
    contrato_fin: date | None = None
    monto_garantia: Decimal | None = Field(None, ge=0, decimal_places=2)
    monto_alquiler: Decimal | None = Field(None, ge=0, decimal_places=2)
    observaciones: str | None = None
    vigente: bool | None = None


class OccupancyRead(OccupancyBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    fecha_creacion: datetime
    fecha_actualizacion: datetime

