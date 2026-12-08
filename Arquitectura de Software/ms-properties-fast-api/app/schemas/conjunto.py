from datetime import date
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field, model_validator


class DatosProyecto(BaseModel):
    nombre: str = Field(min_length=1, max_length=150)
    direccion: str = Field(min_length=1, max_length=500)
    representante_legal: str = Field(min_length=1, max_length=150)
    reglamento: str = Field(min_length=1)
    tipo_proyecto: Literal['CONJUNTO', 'CONDOMINIO']
    tipo_desarrollo: Literal['HORIZONTAL', 'VERTICAL', 'MIXTO']
    regimen_propiedad: str = Field(min_length=1, max_length=50)


class Cobro(BaseModel):
    dia_limite: int = Field(ge=1, le=31)
    tipo_mora: Literal['INTERES', 'PORCENTAJE']
    valor_mora: Decimal = Field(ge=0)
    fondo_reserva_pct: Decimal = Field(ge=0, le=100)


class Asamblea(BaseModel):
    periodicidad_meses: int = Field(ge=1)
    plazo_convocatoria_dias: int = Field(ge=0)
    quorum_pct: Decimal = Field(ge=0, le=100)
    segunda_convocatoria_minutos: int = Field(ge=0)
    voto: Literal['ALICUOTA', 'PERSONA']


class Cargo(BaseModel):
    nombre: str = Field(min_length=1, max_length=100)
    asignacion: Literal['ELECCION', 'TURNO']
    limite_gasto: Decimal = Field(ge=0)
    unidad_limite: Literal['ALICUOTAS', 'SALARIOS_BASICOS']


class Parametros(BaseModel):
    cobro: Cobro
    asamblea: Asamblea
    cargos: list[Cargo] = Field(min_length=1)
    numero_inicial_recibo: int = Field(ge=1)
    numero_inicial_egreso: int = Field(ge=1)
    numero_inicial_cheque: int = Field(ge=1)

    @model_validator(mode='after')
    def cargos_unicos(self):
        nombres = [cargo.nombre.strip().casefold() for cargo in self.cargos]
        if len(nombres) != len(set(nombres)):
            raise ValueError('Los nombres de cargos no deben repetirse')
        return self


class VersionParametros(BaseModel):
    vigente_desde: date
    parametros: Parametros
