from sqlalchemy import Column, Integer, String, Numeric, Date, ForeignKey, ForeignKeyConstraint, PrimaryKeyConstraint
from sqlalchemy.orm import relationship
from app.db.base_class import Base

class ProyectoHabitacional(Base):
    __tablename__ = "proyecto_habitacional"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(150), nullable=False)
    tipo_proyecto = Column(String(50), nullable=False)
    tipo_desarrollo = Column(String(50), nullable=False)
    regimen_propiedad = Column(String(50), nullable=False)

    etapas = relationship("Etapa", back_populates="proyecto")
    anexos = relationship("Anexo", back_populates="proyecto")
    areas_comunes = relationship("AreaComun", back_populates="proyecto")


class Etapa(Base):
    __tablename__ = "etapa"

    id = Column(Integer, nullable=False)
    codigo = Column(String(50), nullable=False)
    nombre = Column(String(100), nullable=False)
    proyecto_habitacional_id = Column(Integer, ForeignKey("proyecto_habitacional.id", ondelete="CASCADE"), nullable=False)

    __table_args__ = (
        PrimaryKeyConstraint("id", "proyecto_habitacional_id"),
    )

    proyecto = relationship("ProyectoHabitacional", back_populates="etapas")
    manzanas = relationship("Manzana", back_populates="etapa")


class Manzana(Base):
    __tablename__ = "manzana"

    id = Column(Integer, nullable=False)
    proyecto_id = Column(Integer, nullable=False)
    codigo = Column(String(50), nullable=False)
    etapa_id = Column(Integer, nullable=False)
    etapa_proyecto_habitacional_id = Column(Integer, nullable=False)

    __table_args__ = (
        PrimaryKeyConstraint("id", "etapa_id", "etapa_proyecto_habitacional_id"),
        ForeignKeyConstraint(
            ["etapa_id", "etapa_proyecto_habitacional_id"],
            ["etapa.id", "etapa.proyecto_habitacional_id"],
            ondelete="CASCADE",
        ),
    )

    etapa = relationship("Etapa", back_populates="manzanas")
    bloques = relationship("BloqueTorre", back_populates="manzana")


class BloqueTorre(Base):
    __tablename__ = "bloque_torre"

    id = Column(Integer, nullable=False)
    proyecto_id = Column(Integer, nullable=False)
    etapa_id = Column(Integer, nullable=False)
    codigo = Column(String(50), nullable=False)
    manzana_id = Column(Integer, nullable=False)
    manzana_etapa_id = Column(Integer, nullable=False)
    manzana_etapa_proyecto_habitacional_id = Column(Integer, nullable=False)

    __table_args__ = (
        PrimaryKeyConstraint("id", "manzana_id", "manzana_etapa_id", "manzana_etapa_proyecto_habitacional_id"),
        ForeignKeyConstraint(
            ["manzana_id", "manzana_etapa_id", "manzana_etapa_proyecto_habitacional_id"],
            ["manzana.id", "manzana.etapa_id", "manzana.etapa_proyecto_habitacional_id"],
            ondelete="CASCADE",
        ),
    )

    manzana = relationship("Manzana", back_populates="bloques")
    pisos = relationship("PisoNivel", back_populates="bloque")


class PisoNivel(Base):
    __tablename__ = "piso_nivel"

    id = Column(Integer, nullable=False)
    numero_nivel = Column(Integer, nullable=False)
    bloque_torre_id = Column(Integer, nullable=False)
    bloque_torre_manzana_id = Column(Integer, nullable=False)
    bloque_torre_manzana_etapa_id = Column(Integer, nullable=False)
    bloque_torre_manzana_etapa_proyecto_habitacional_id = Column(Integer, nullable=False)

    __table_args__ = (
        PrimaryKeyConstraint(
            "id", "bloque_torre_id", "bloque_torre_manzana_id",
            "bloque_torre_manzana_etapa_id", "bloque_torre_manzana_etapa_proyecto_habitacional_id"
        ),
        ForeignKeyConstraint(
            ["bloque_torre_id", "bloque_torre_manzana_id", "bloque_torre_manzana_etapa_id", "bloque_torre_manzana_etapa_proyecto_habitacional_id"],
            ["bloque_torre.id", "bloque_torre.manzana_id", "bloque_torre.manzana_etapa_id", "bloque_torre.manzana_etapa_proyecto_habitacional_id"],
            ondelete="CASCADE",
        ),
    )

    bloque = relationship("BloqueTorre", back_populates="pisos")


class UnidadInmobiliaria(Base):
    __tablename__ = "unidad_inmobiliaria"

    id = Column(Integer, nullable=False)
    etapa_id = Column(Integer, nullable=False)
    codigo = Column(String(50), nullable=False)
    tipo_unidad = Column(String(50), nullable=False)
    area_m2 = Column(Numeric(10, 2), nullable=False)
    alicuota_pct = Column(Numeric(8, 4), nullable=False)

    manzana_id = Column(Integer, nullable=False)
    manzana_etapa_id = Column(Integer, nullable=False)
    manzana_etapa_proyecto_habitacional_id = Column(Integer, nullable=False)

    piso_nivel_id = Column(Integer, nullable=False)
    piso_nivel_bloque_torre_id = Column(Integer, nullable=False)
    piso_nivel_bloque_torre_manzana_id = Column(Integer, nullable=False)
    piso_nivel_bloque_torre_manzana_etapa_id = Column(Integer, nullable=False)
    piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id = Column(Integer, nullable=False)

    __table_args__ = (
        PrimaryKeyConstraint(
            "id", "manzana_id", "manzana_etapa_id", "manzana_etapa_proyecto_habitacional_id",
            "piso_nivel_id", "piso_nivel_bloque_torre_id", "piso_nivel_bloque_torre_manzana_id",
            "piso_nivel_bloque_torre_manzana_etapa_id", "piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id"
        ),
        ForeignKeyConstraint(
            ["manzana_id", "manzana_etapa_id", "manzana_etapa_proyecto_habitacional_id"],
            ["manzana.id", "manzana.etapa_id", "manzana.etapa_proyecto_habitacional_id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            [
                "piso_nivel_id", "piso_nivel_bloque_torre_id", "piso_nivel_bloque_torre_manzana_id",
                "piso_nivel_bloque_torre_manzana_etapa_id", "piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id"
            ],
            [
                "piso_nivel.id", "piso_nivel.bloque_torre_id", "piso_nivel.bloque_torre_manzana_id",
                "piso_nivel.bloque_torre_manzana_etapa_id", "piso_nivel.bloque_torre_manzana_etapa_proyecto_habitacional_id"
            ],
            ondelete="CASCADE",
        ),
    )


class Persona(Base):
    __tablename__ = "persona"

    id = Column(Integer, primary_key=True, index=True)
    identificacion = Column(String(20), unique=True, nullable=False)
    nombres = Column(String(150), nullable=False)
    correo = Column(String(150), nullable=False)

    titularidades = relationship("Titularidad", back_populates="persona")


class Titularidad(Base):
    __tablename__ = "titularidad"

    id = Column(Integer, nullable=False)
    porcentaje = Column(Numeric(5, 2), nullable=False, default=100.00)
    fecha_inicio = Column(Date, nullable=False)
    fecha_fin = Column(Date, nullable=True)

    unidad_inmobiliaria_id = Column(Integer, nullable=False)
    unidad_inmobiliaria_manzana_id = Column(Integer, nullable=False)
    unidad_inmobiliaria_manzana_etapa_id = Column(Integer, nullable=False)
    unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id = Column(Integer, nullable=False)
    unidad_inmobiliaria_piso_nivel_id = Column(Integer, nullable=False)
    unidad_inmobiliaria_piso_nivel_bloque_torre_id = Column(Integer, nullable=False)
    unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_id = Column(Integer, nullable=False)
    unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_id = Column(Integer, nullable=False)
    unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id = Column(Integer, nullable=False)

    persona_id = Column(Integer, ForeignKey("persona.id", ondelete="RESTRICT"), nullable=False)

    __table_args__ = (
        PrimaryKeyConstraint(
            "id", "unidad_inmobiliaria_id", "unidad_inmobiliaria_manzana_id",
            "unidad_inmobiliaria_manzana_etapa_id", "unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id",
            "unidad_inmobiliaria_piso_nivel_id", "unidad_inmobiliaria_piso_nivel_bloque_torre_id",
            "unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_id", "unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_id",
            "unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id", "persona_id"
        ),
    )

    persona = relationship("Persona", back_populates="titularidades")


class Anexo(Base):
    __tablename__ = "anexo"

    id = Column(Integer, primary_key=True, index=True)
    codigo = Column(String(50), nullable=False)
    tipo = Column(String(50), nullable=False)
    proyecto_habitacional_id = Column(Integer, ForeignKey("proyecto_habitacional.id", ondelete="CASCADE"), nullable=False)

    proyecto = relationship("ProyectoHabitacional", back_populates="anexos")


class AreaComun(Base):
    __tablename__ = "area_comun"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String(100), nullable=False)
    tipo = Column(String(50), nullable=False)
    proyecto_habitacional_id = Column(Integer, ForeignKey("proyecto_habitacional.id", ondelete="CASCADE"), nullable=False)

    proyecto = relationship("ProyectoHabitacional", back_populates="areas_comunes")

