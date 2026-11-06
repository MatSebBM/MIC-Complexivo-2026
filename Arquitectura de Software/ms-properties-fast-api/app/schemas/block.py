from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class BlockBase(BaseModel):
    codigo: str = Field(..., min_length=2, max_length=50, examples=["MZN-A", "TORRE-1"])
    nombre: str = Field(..., min_length=2, max_length=150, examples=["Manzana A - Los Ceibos"])
    tipo: str = Field("MANZANA", pattern="^(MANZANA|TORRE)$", examples=["MANZANA", "TORRE"])
    descripcion: str | None = None
    estado: bool = True


class BlockCreate(BlockBase):
    pass


class BlockUpdate(BaseModel):
    codigo: str | None = Field(None, min_length=2, max_length=50)
    nombre: str | None = Field(None, min_length=2, max_length=150)
    tipo: str | None = Field(None, pattern="^(MANZANA|TORRE)$")
    descripcion: str | None = None
    estado: bool | None = None


class BlockRead(BlockBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    fecha_creacion: datetime
    fecha_actualizacion: datetime

