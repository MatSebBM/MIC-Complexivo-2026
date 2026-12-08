-- ========================================================
-- Migración 002: Modelo MER Sprint 1 (10 Tablas) + Mapeo de Datos
-- Sistema de Gestión de Conjuntos (SGC) - ms-properties-fast-api
-- ========================================================

-- 1. Tablas de resguardo histórico para datos de ocupación y vehículos existentes
CREATE TABLE IF NOT EXISTS legacy_occupancies AS SELECT * FROM occupancies;
CREATE TABLE IF NOT EXISTS legacy_vehicles AS SELECT * FROM vehicles;

-- ========================================================
-- CREACIÓN DE LAS 10 TABLAS DEL MER SPRINT 1
-- ========================================================

-- 1. PROYECTO HABITACIONAL (Conjunto)
CREATE TABLE IF NOT EXISTS proyecto_habitacional (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    tipo_proyecto VARCHAR(50) NOT NULL,
    tipo_desarrollo VARCHAR(50) NOT NULL,
    regimen_propiedad VARCHAR(50) NOT NULL,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. ETAPA
CREATE TABLE IF NOT EXISTS etapa (
    id SERIAL,
    codigo VARCHAR(50) NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    proyecto_habitacional_id INT NOT NULL,
    PRIMARY KEY (id, proyecto_habitacional_id),
    CONSTRAINT fk_etapa_proyecto_habitacional
        FOREIGN KEY (proyecto_habitacional_id)
        REFERENCES proyecto_habitacional(id)
        ON DELETE CASCADE
);

-- 3. MANZANA
CREATE TABLE IF NOT EXISTS manzana (
    id SERIAL,
    proyecto_id INT NOT NULL,
    codigo VARCHAR(50) NOT NULL,
    etapa_id INT NOT NULL,
    etapa_proyecto_habitacional_id INT NOT NULL,
    PRIMARY KEY (id, etapa_id, etapa_proyecto_habitacional_id),
    CONSTRAINT fk_manzana_etapa
        FOREIGN KEY (etapa_id, etapa_proyecto_habitacional_id)
        REFERENCES etapa(id, proyecto_habitacional_id)
        ON DELETE CASCADE
);

-- 4. BLOQUE / TORRE
CREATE TABLE IF NOT EXISTS bloque_torre (
    id SERIAL,
    proyecto_id INT NOT NULL,
    etapa_id INT NOT NULL,
    codigo VARCHAR(50) NOT NULL,
    manzana_id INT NOT NULL,
    manzana_etapa_id INT NOT NULL,
    manzana_etapa_proyecto_habitacional_id INT NOT NULL,
    PRIMARY KEY (id, manzana_id, manzana_etapa_id, manzana_etapa_proyecto_habitacional_id),
    CONSTRAINT fk_bloque_torre_manzana
        FOREIGN KEY (manzana_id, manzana_etapa_id, manzana_etapa_proyecto_habitacional_id)
        REFERENCES manzana(id, etapa_id, etapa_proyecto_habitacional_id)
        ON DELETE CASCADE
);

-- 5. PISO / NIVEL
CREATE TABLE IF NOT EXISTS piso_nivel (
    id SERIAL,
    numero_nivel INT NOT NULL,
    bloque_torre_id INT NOT NULL,
    bloque_torre_manzana_id INT NOT NULL,
    bloque_torre_manzana_etapa_id INT NOT NULL,
    bloque_torre_manzana_etapa_proyecto_habitacional_id INT NOT NULL,
    PRIMARY KEY (id, bloque_torre_id, bloque_torre_manzana_id, bloque_torre_manzana_etapa_id, bloque_torre_manzana_etapa_proyecto_habitacional_id),
    CONSTRAINT fk_piso_nivel_bloque_torre
        FOREIGN KEY (bloque_torre_id, bloque_torre_manzana_id, bloque_torre_manzana_etapa_id, bloque_torre_manzana_etapa_proyecto_habitacional_id)
        REFERENCES bloque_torre(id, manzana_id, manzana_etapa_id, manzana_etapa_proyecto_habitacional_id)
        ON DELETE CASCADE
);

-- 6. UNIDAD INMOBILIARIA (Vivienda / Casa / Departamento)
CREATE TABLE IF NOT EXISTS unidad_inmobiliaria (
    id SERIAL,
    etapa_id INT NOT NULL,
    codigo VARCHAR(50) NOT NULL,
    tipo_unidad VARCHAR(50) NOT NULL,
    area_m2 NUMERIC(10,2) NOT NULL,
    alicuota_pct NUMERIC(8,4) NOT NULL,
    manzana_id INT NOT NULL,
    manzana_etapa_id INT NOT NULL,
    manzana_etapa_proyecto_habitacional_id INT NOT NULL,
    piso_nivel_id INT NOT NULL,
    piso_nivel_bloque_torre_id INT NOT NULL,
    piso_nivel_bloque_torre_manzana_id INT NOT NULL,
    piso_nivel_bloque_torre_manzana_etapa_id INT NOT NULL,
    piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id INT NOT NULL,
    PRIMARY KEY (
        id,
        manzana_id,
        manzana_etapa_id,
        manzana_etapa_proyecto_habitacional_id,
        piso_nivel_id,
        piso_nivel_bloque_torre_id,
        piso_nivel_bloque_torre_manzana_id,
        piso_nivel_bloque_torre_manzana_etapa_id,
        piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id
    ),
    CONSTRAINT fk_unidad_inmobiliaria_manzana
        FOREIGN KEY (manzana_id, manzana_etapa_id, manzana_etapa_proyecto_habitacional_id)
        REFERENCES manzana(id, etapa_id, etapa_proyecto_habitacional_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_unidad_inmobiliaria_piso_nivel
        FOREIGN KEY (
            piso_nivel_id,
            piso_nivel_bloque_torre_id,
            piso_nivel_bloque_torre_manzana_id,
            piso_nivel_bloque_torre_manzana_etapa_id,
            piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id
        )
        REFERENCES piso_nivel(
            id,
            bloque_torre_id,
            bloque_torre_manzana_id,
            bloque_torre_manzana_etapa_id,
            bloque_torre_manzana_etapa_proyecto_habitacional_id
        )
        ON DELETE CASCADE
);

-- 7. PERSONA
CREATE TABLE IF NOT EXISTS persona (
    id SERIAL PRIMARY KEY,
    identificacion VARCHAR(20) NOT NULL UNIQUE,
    nombres VARCHAR(150) NOT NULL,
    correo VARCHAR(150) NOT NULL
);

-- 8. TITULARIDAD (Copropietarios)
CREATE TABLE IF NOT EXISTS titularidad (
    id SERIAL,
    porcentaje NUMERIC(5,2) NOT NULL DEFAULT 100.00,
    fecha_inicio DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_fin DATE NULL,
    unidad_inmobiliaria_id INT NOT NULL,
    unidad_inmobiliaria_manzana_id INT NOT NULL,
    unidad_inmobiliaria_manzana_etapa_id INT NOT NULL,
    unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id INT NOT NULL,
    unidad_inmobiliaria_piso_nivel_id INT NOT NULL,
    unidad_inmobiliaria_piso_nivel_bloque_torre_id INT NOT NULL,
    unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_id INT NOT NULL,
    unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_id INT NOT NULL,
    unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id INT NOT NULL,
    persona_id INT NOT NULL,
    PRIMARY KEY (
        id,
        unidad_inmobiliaria_id,
        unidad_inmobiliaria_manzana_id,
        unidad_inmobiliaria_manzana_etapa_id,
        unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id,
        unidad_inmobiliaria_piso_nivel_id,
        unidad_inmobiliaria_piso_nivel_bloque_torre_id,
        unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_id,
        unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_id,
        unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id,
        persona_id
    ),
    CONSTRAINT fk_titularidad_unidad_inmobiliaria
        FOREIGN KEY (
            unidad_inmobiliaria_id,
            unidad_inmobiliaria_manzana_id,
            unidad_inmobiliaria_manzana_etapa_id,
            unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id,
            unidad_inmobiliaria_piso_nivel_id,
            unidad_inmobiliaria_piso_nivel_bloque_torre_id,
            unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_id,
            unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_id,
            unidad_inmobiliaria_piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id
        )
        REFERENCES unidad_inmobiliaria(
            id,
            manzana_id,
            manzana_etapa_id,
            manzana_etapa_proyecto_habitacional_id,
            piso_nivel_id,
            piso_nivel_bloque_torre_id,
            piso_nivel_bloque_torre_manzana_id,
            piso_nivel_bloque_torre_manzana_etapa_id,
            piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id
        )
        ON DELETE CASCADE,
    CONSTRAINT fk_titularidad_persona
        FOREIGN KEY (persona_id)
        REFERENCES persona(id)
        ON DELETE RESTRICT
);

-- 9. ANEXO (Parqueaderos y Bodegas)
CREATE TABLE IF NOT EXISTS anexo (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(50) NOT NULL,
    tipo VARCHAR(50) NOT NULL,
    proyecto_habitacional_id INT NOT NULL,
    CONSTRAINT fk_anexo_proyecto_habitacional
        FOREIGN KEY (proyecto_habitacional_id)
        REFERENCES proyecto_habitacional(id)
        ON DELETE CASCADE
);

-- 10. AREA COMUN
CREATE TABLE IF NOT EXISTS area_comun (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    tipo VARCHAR(50) NOT NULL,
    proyecto_habitacional_id INT NOT NULL,
    CONSTRAINT fk_area_comun_proyecto_habitacional
        FOREIGN KEY (proyecto_habitacional_id)
        REFERENCES proyecto_habitacional(id)
        ON DELETE CASCADE
);

-- Los datos heredados permanecen intactos; su mapeo requiere revisión.
