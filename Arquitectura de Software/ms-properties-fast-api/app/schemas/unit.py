from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.block import BlockRead


class HousingUnitBase(BaseModel):
    block_id: UUID
    numero_unidad: str = Field(..., min_length=1, max_length=50, examples=["LOTE-01", "DPTO-302"])
    codigo_catastral: str = Field(..., min_length=3, max_length=50, examples=["CAT-2026-0001"])
    tipo_lote: str = Field(
        "TERRENO_VACIO",
        pattern="^(TERRENO_VACIO|CASA_CONSTRUIDA|EN_CONSTRUCCION|DEPARTAMENTO|COMERCIAL)$",
        examples=["TERRENO_VACIO", "CASA_CONSTRUIDA"],
    )
    area_m2: Decimal = Field(..., gt=0, decimal_places=2, examples=[250.00, 350.50])
    alicuota_coeficiente: Decimal = Field(
        Decimal("0.0000"),
        ge=0,
        decimal_places=4,
        examples=[0.0250],
        description="Coeficiente de alícuota para cobro de expensas (RF-06/RF-36)",
    )
    parqueaderos: int = Field(0, ge=0, examples=[1, 2])
    bodegas: int = Field(0, ge=0, examples=[0, 1])
    owner_id: UUID | None = None
    estado: bool = True


class HousingUnitCreate(HousingUnitBase):
    pass


class HousingUnitUpdate(BaseModel):
    block_id: UUID | None = None
    numero_unidad: str | None = Field(None, min_length=1, max_length=50)
    codigo_catastral: str | None = Field(None, min_length=3, max_length=50)
    tipo_lote: str | None = Field(
        None,
        pattern="^(TERRENO_VACIO|CASA_CONSTRUIDA|EN_CONSTRUCCION|DEPARTAMENTO|COMERCIAL)$",
    )
    area_m2: Decimal | None = Field(None, gt=0, decimal_places=2)
    alicuota_coeficiente: Decimal | None = Field(None, ge=0, decimal_places=4)
    parqueaderos: int | None = Field(None, ge=0)
    bodegas: int | None = Field(None, ge=0)
    owner_id: UUID | None = None
    estado: bool | None = None


class HousingUnitRead(HousingUnitBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    fecha_creacion: datetime
    fecha_actualizacion: datetime


class HousingUnitDetailRead(HousingUnitRead):
    block: BlockRead | None = None

