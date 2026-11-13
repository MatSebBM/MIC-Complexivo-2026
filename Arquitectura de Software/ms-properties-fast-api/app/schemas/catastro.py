from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field, model_validator


class ViviendaNueva(BaseModel):
    codigo: str = Field(min_length=1, max_length=50)
    tipo: Literal['CASA', 'DEPARTAMENTO']
    ubicacion: str = Field(min_length=1, max_length=200)
    area_m2: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    alicuota_pct: Decimal = Field(ge=0, le=100, max_digits=7, decimal_places=4)


class PersonaNueva(BaseModel):
    identificacion: str = Field(min_length=1, max_length=20)
    nombres: str = Field(min_length=1, max_length=150)
    telefono: str = Field(min_length=1, max_length=20)
    correo: str = Field(min_length=3, max_length=150)


class Titular(BaseModel):
    persona_id: UUID
    porcentaje: Decimal = Field(gt=0, le=100, max_digits=5, decimal_places=2)
    mandatario: bool = False


class TitularidadesIniciales(BaseModel):
    fecha_inicio: date
    titulares: list[Titular] = Field(min_length=1)

    @model_validator(mode='after')
    def validar_copropiedad(self):
        if len({t.persona_id for t in self.titulares}) != len(self.titulares):
            raise ValueError('Una persona no puede aparecer dos veces')
        if sum(t.porcentaje for t in self.titulares) != Decimal('100'):
            raise ValueError('Los porcentajes deben sumar 100 %')
        if len(self.titulares) > 1 and sum(t.mandatario for t in self.titulares) != 1:
            raise ValueError('Debe existir exactamente un mandatario')
        return self
