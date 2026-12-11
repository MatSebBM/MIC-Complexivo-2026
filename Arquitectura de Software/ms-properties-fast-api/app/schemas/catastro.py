from datetime import date
from decimal import Decimal
import re
from typing import Literal
from uuid import UUID
from pydantic import AwareDatetime, BaseModel, Field, model_validator

TipoEntidadCodigo = Literal['ETAPA', 'MANZANA', 'BLOQUE', 'PISO', 'CASA', 'DEPARTAMENTO']

PREFIJOS_CODIGO: dict[str, str] = {
    'ETAPA': 'ETP',
    'MANZANA': 'MZN',
    'BLOQUE': 'BLQ',
    'PISO': 'PIS',
    'CASA': 'CAS',
    'DEPARTAMENTO': 'DEP',
}

ETIQUETAS_ENTIDAD: dict[str, str] = {
    'ETAPA': 'Etapa',
    'MANZANA': 'Manzana',
    'BLOQUE': 'Bloque',
    'PISO': 'Piso',
    'CASA': 'Casa',
    'DEPARTAMENTO': 'Departamento',
}


def validar_formato_codigo(tipo: str, codigo: str) -> str:
    prefijo = PREFIJOS_CODIGO[tipo]
    limpio = codigo.strip().upper()
    if not re.fullmatch(rf'{prefijo}-\d{{3}}', limpio) or limpio == f'{prefijo}-000':
        raise ValueError(
            f'El código de {tipo} debe seguir la regla de negocio {prefijo}-000 (ej. {prefijo}-001)'
        )
    return limpio


class ViviendaNueva(BaseModel):
    codigo: str | None = Field(default=None, max_length=50)
    tipo: Literal['CASA', 'DEPARTAMENTO']
    ubicacion: str | None = Field(default=None, max_length=200)
    area_m2: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    alicuota_pct: Decimal = Field(ge=0, le=100, max_digits=7, decimal_places=4)
    sector_id: UUID | None = None

    @model_validator(mode='after')
    def normalizar(self):
        if self.codigo is not None:
            limpio = self.codigo.strip().upper()
            self.codigo = validar_formato_codigo(self.tipo, limpio) if limpio else None
        if self.ubicacion is not None:
            self.ubicacion = self.ubicacion.strip() or None
        return self


class ViviendasMasivasNueva(BaseModel):
    sector_id: UUID
    cantidad: int = Field(ge=1, le=200)
    area_m2: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    alicuota_pct: Decimal = Field(ge=0, le=100, max_digits=7, decimal_places=4)
    ubicacion_base: str | None = Field(default=None, max_length=150)

    @model_validator(mode='after')
    def normalizar(self):
        if self.ubicacion_base is not None:
            self.ubicacion_base = self.ubicacion_base.strip() or None
        return self


class SectorNuevo(BaseModel):
    tipo: Literal['ETAPA', 'MANZANA', 'BLOQUE', 'PISO']
    codigo: str | None = Field(default=None, max_length=50)
    nombre: str | None = Field(default=None, max_length=150)
    padre_id: UUID | None = None
    descripcion: str | None = Field(default=None, max_length=700)
    numero_nivel: int | None = Field(default=None, ge=-20, le=200)

    @model_validator(mode='after')
    def texto_no_vacio(self):
        if self.codigo is not None:
            limpio = self.codigo.strip().upper()
            self.codigo = validar_formato_codigo(self.tipo, limpio) if limpio else None
        if self.nombre is not None:
            self.nombre = self.nombre.strip() or None
        if self.descripcion is not None:
            self.descripcion = self.descripcion.strip() or None
        return self


class AsignacionSector(BaseModel):
    sector_id: UUID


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


class TransferenciaTitularidad(TitularidadesIniciales):
    """Nuevo cuadro de titulares que comienza al cerrar el anterior."""

    @model_validator(mode='after')
    def fecha_no_futura(self):
        if self.fecha_inicio > date.today():
            raise ValueError('La transferencia no puede comenzar en el futuro')
        return self


class BajaVivienda(BaseModel):
    fecha_baja: date
    motivo: str = Field(min_length=5, max_length=500)

    @model_validator(mode='after')
    def validar(self):
        if self.fecha_baja > date.today():
            raise ValueError('La baja no puede quedar fechada en el futuro')
        if not self.motivo.strip():
            raise ValueError('El motivo de la baja es obligatorio')
        return self


class OcupacionNueva(BaseModel):
    vivienda_id: UUID
    persona_id: UUID
    tipo: Literal['PROPIETARIO', 'ARRENDATARIO']
    contrato: str | None = Field(default=None, max_length=5000)
    responsable_expensas: Literal['PROPIETARIO', 'ARRENDATARIO'] | None = None
    fecha_inicio: date

    @model_validator(mode='after')
    def validar_contrato(self):
        if self.tipo == 'ARRENDATARIO' and (not self.contrato or not self.contrato.strip() or not self.responsable_expensas):
            raise ValueError('El arrendatario requiere contrato y responsable de expensas')
        if self.fecha_inicio > date.today():
            raise ValueError('El inicio de la ocupación no puede estar en el futuro')
        return self


class Finalizacion(BaseModel):
    fecha_fin: date
    motivo: str = Field(min_length=5, max_length=500)

    @model_validator(mode='after')
    def validar_fecha(self):
        if self.fecha_fin > date.today():
            raise ValueError('La fecha de finalización no puede estar en el futuro')
        if not self.motivo.strip():
            raise ValueError('El motivo es obligatorio')
        return self


class VehiculoNuevo(BaseModel):
    vivienda_id: UUID
    persona_id: UUID
    placa: str = Field(min_length=4, max_length=20, pattern=r'^[A-Za-z0-9-]+$')
    marca: str = Field(min_length=1, max_length=50)
    color: str = Field(min_length=1, max_length=30)
    tipo: str = Field(min_length=1, max_length=30)
    fecha_inicio: date

    @model_validator(mode='after')
    def validar_fecha(self):
        if self.fecha_inicio > date.today():
            raise ValueError('El inicio del registro no puede estar en el futuro')
        return self


class VinculoUsuario(BaseModel):
    usuario_id: UUID


class AnexoNuevo(BaseModel):
    codigo: str | None = Field(default=None, max_length=50)
    tipo: Literal['PARQUEADERO', 'BODEGA']


class AsignacionAnexoNueva(BaseModel):
    anexo_id: int = Field(gt=0)
    vivienda_id: UUID
    fecha_inicio: date

    @model_validator(mode='after')
    def fecha_no_futura(self):
        if self.fecha_inicio > date.today():
            raise ValueError('La fecha de inicio no puede estar en el futuro')
        return self


class VisitaNueva(BaseModel):
    vivienda_id: UUID
    placa: str = Field(min_length=4, max_length=20, pattern=r'^[A-Za-z0-9-]+$')
    inicio: AwareDatetime
    fin: AwareDatetime

    @model_validator(mode='after')
    def intervalo_valido(self):
        if self.fin <= self.inicio:
            raise ValueError('El fin debe ser posterior al inicio')
        return self


class Cancelacion(BaseModel):
    motivo: str = Field(min_length=5, max_length=500)

    @model_validator(mode='after')
    def motivo_no_vacio(self):
        if not self.motivo.strip():
            raise ValueError('El motivo es obligatorio')
        return self


class PersonaActualizada(BaseModel):
    nombres: str = Field(min_length=1, max_length=150)
    telefono: str = Field(min_length=1, max_length=20)
    correo: str = Field(min_length=3, max_length=150)
