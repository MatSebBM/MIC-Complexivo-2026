from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class VehicleBase(BaseModel):
    unit_id: UUID
    placa: str = Field(..., min_length=5, max_length=20, examples=["PBA-1234", "GSB-8932"])
    marca: str = Field(..., min_length=2, max_length=50, examples=["Toyota", "Chevrolet"])
    modelo: str = Field(..., min_length=1, max_length=50, examples=["Hilux", "D-Max"])
    color: str = Field(..., min_length=2, max_length=30, examples=["Blanco", "Negro"])
    tag_garita: str | None = Field(None, max_length=50, examples=["TAG-00123", "RFID-GARITA-A"])
    es_residente_principal: bool = True
    activo: bool = True


class VehicleCreate(VehicleBase):
    pass


class VehicleUpdate(BaseModel):
    unit_id: UUID | None = None
    placa: str | None = Field(None, min_length=5, max_length=20)
    marca: str | None = Field(None, min_length=2, max_length=50)
    modelo: str | None = Field(None, min_length=1, max_length=50)
    color: str | None = Field(None, min_length=2, max_length=30)
    tag_garita: str | None = Field(None, max_length=50)
    es_residente_principal: bool | None = None
    activo: bool | None = None


class VehicleRead(VehicleBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    fecha_creacion: datetime
    fecha_actualizacion: datetime

