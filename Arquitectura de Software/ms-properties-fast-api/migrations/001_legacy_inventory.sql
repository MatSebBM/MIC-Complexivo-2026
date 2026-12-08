-- ========================================================
-- Migración 001: Inventario y Esquema Previo
-- Sistema de Gestión de Conjuntos (SGC) - ms-properties-fast-api
-- ========================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Tablas previas (Sprint 0 / Base)
CREATE TABLE IF NOT EXISTS blocks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nombre VARCHAR(150) NOT NULL,
    codigo VARCHAR(50) NOT NULL UNIQUE,
    descripcion TEXT NULL,
    tipo VARCHAR(20) NOT NULL DEFAULT 'MANZANA',
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_eliminacion TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS housing_units (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    block_id UUID NOT NULL REFERENCES blocks(id) ON DELETE RESTRICT,
    numero_unidad VARCHAR(50) NOT NULL,
    codigo_catastral VARCHAR(50) NOT NULL UNIQUE,
    tipo_lote VARCHAR(50) NOT NULL,
    area_m2 NUMERIC(10,2) NOT NULL,
    alicuota_coeficiente NUMERIC(8,4) NOT NULL,
    parqueaderos INT NOT NULL DEFAULT 0,
    bodegas INT NOT NULL DEFAULT 0,
    owner_id UUID NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_eliminacion TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS occupancies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    unit_id UUID NOT NULL REFERENCES housing_units(id) ON DELETE CASCADE,
    estado_vivienda VARCHAR(50) NOT NULL,
    inquilino_nombre VARCHAR(150) NULL,
    inquilino_identificacion VARCHAR(50) NULL,
    inquilino_telefono VARCHAR(20) NULL,
    inquilino_email VARCHAR(100) NULL,
    contrato_inicio DATE NULL,
    contrato_fin DATE NULL,
    monto_garantia NUMERIC(10,2) NULL,
    monto_alquiler NUMERIC(10,2) NULL,
    observaciones TEXT NULL,
    vigente BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_eliminacion TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS vehicles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    unit_id UUID NOT NULL REFERENCES housing_units(id) ON DELETE CASCADE,
    placa VARCHAR(20) NOT NULL UNIQUE,
    marca VARCHAR(50) NOT NULL,
    modelo VARCHAR(50) NOT NULL,
    color VARCHAR(30) NOT NULL,
    tag_garita VARCHAR(50) NULL,
    es_residente_principal BOOLEAN NOT NULL DEFAULT TRUE,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_eliminacion TIMESTAMPTZ NULL
);

