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

-- ========================================================
-- MIGRACIÓN DE DATOS INICIALES SEGÚN MAPEO REVISADO
-- ========================================================

-- 1. Proyecto habitacional base
INSERT INTO proyecto_habitacional (id, nombre, tipo_proyecto, tipo_desarrollo, regimen_propiedad)
VALUES (1, 'Conjunto Residencial Los Pinos', 'MIXTO', 'ETAPAS', 'PROPIEDAD_HORIZONTAL')
ON CONFLICT (id) DO NOTHING;

-- 2. Etapa 1
INSERT INTO etapa (id, codigo, nombre, proyecto_habitacional_id)
VALUES (1, 'ET-01', 'Etapa 1 - Los Pinos', 1)
ON CONFLICT (id, proyecto_habitacional_id) DO NOTHING;

-- 3. Manzanas (MZN-A y MZN-B)
INSERT INTO manzana (id, proyecto_id, codigo, etapa_id, etapa_proyecto_habitacional_id)
VALUES 
    (1, 1, 'MZN-A', 1, 1),
    (2, 1, 'MZN-B', 1, 1)
ON CONFLICT (id, etapa_id, etapa_proyecto_habitacional_id) DO NOTHING;

-- 4. Bloque Torre
INSERT INTO bloque_torre (id, proyecto_id, etapa_id, codigo, manzana_id, manzana_etapa_id, manzana_etapa_proyecto_habitacional_id)
VALUES (1, 1, 1, 'TORRE-01', 1, 1, 1)
ON CONFLICT (id, manzana_id, manzana_etapa_id, manzana_etapa_proyecto_habitacional_id) DO NOTHING;

-- 5. Piso Nivel (Nivel base 1)
INSERT INTO piso_nivel (id, numero_nivel, bloque_torre_id, bloque_torre_manzana_id, bloque_torre_manzana_etapa_id, bloque_torre_manzana_etapa_proyecto_habitacional_id)
VALUES (1, 1, 1, 1, 1, 1)
ON CONFLICT (id, bloque_torre_id, bloque_torre_manzana_id, bloque_torre_manzana_etapa_id, bloque_torre_manzana_etapa_proyecto_habitacional_id) DO NOTHING;

-- 6. Unidades Inmobiliarias (Migración de las 4 viviendas)
INSERT INTO unidad_inmobiliaria (
    id, etapa_id, codigo, tipo_unidad, area_m2, alicuota_pct,
    manzana_id, manzana_etapa_id, manzana_etapa_proyecto_habitacional_id,
    piso_nivel_id, piso_nivel_bloque_torre_id, piso_nivel_bloque_torre_manzana_id,
    piso_nivel_bloque_torre_manzana_etapa_id, piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id
)
VALUES
    (1, 1, 'LOTE-A01', 'CASA_O_LOTE', 250.00, 2.5000, 1, 1, 1, 1, 1, 1, 1, 1),
    (2, 1, 'LOTE-A02', 'CASA_O_LOTE', 350.00, 3.5000, 1, 1, 1, 1, 1, 1, 1, 1),
    (3, 1, 'LOTE-B01', 'CASA_O_LOTE', 500.00, 5.0000, 2, 1, 1, 1, 1, 1, 1, 1),
    (4, 1, 'DPTO-101', 'DEPARTAMENTO', 95.50, 1.2500, 1, 1, 1, 1, 1, 1, 1, 1)
ON CONFLICT (
    id, manzana_id, manzana_etapa_id, manzana_etapa_proyecto_habitacional_id,
    piso_nivel_id, piso_nivel_bloque_torre_id, piso_nivel_bloque_torre_manzana_id,
    piso_nivel_bloque_torre_manzana_etapa_id, piso_nivel_bloque_torre_manzana_etapa_proyecto_habitacional_id
) DO NOTHING;

-- 7. Personas
INSERT INTO persona (id, identificacion, nombres, correo)
VALUES
    (1, '1755998822', 'Jordan Guamán', 'jordanoguaman09@gmail.com'),
    (2, '1755998833', 'Miranda Creamer', 'mirandacreamer@gmail.com'),
    (3, '1755998844', 'Carlos Residente', 'msbm919@gmail.com'),
    (4, '1102345673', 'Carlos Andrés Mendoza Silva', 'amendoza@example.com'),
    (5, '0912345675', 'Luis Alberto Castro Molina', 'lcastro@example.com')
ON CONFLICT (identificacion) DO NOTHING;

-- 8. Titularidades (Copropietarios)
INSERT INTO titularidad (
    id, porcentaje, fecha_inicio, fecha_fin,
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
)
VALUES
    (1, 100.00, '2026-01-01', NULL, 2, 1, 1, 1, 1, 1, 1, 1, 1, 3),
    (2, 100.00, '2026-01-01', NULL, 4, 1, 1, 1, 1, 1, 1, 1, 1, 5)
ON CONFLICT DO NOTHING;

-- 9. Anexos
INSERT INTO anexo (id, codigo, tipo, proyecto_habitacional_id)
VALUES
    (1, 'PARQ-01', 'PARQUEADERO', 1),
    (2, 'PARQ-02', 'PARQUEADERO', 1),
    (3, 'BOD-01', 'BODEGA', 1)
ON CONFLICT (id) DO NOTHING;

-- 10. Áreas comunes
INSERT INTO area_comun (id, nombre, tipo, proyecto_habitacional_id)
VALUES
    (1, 'Piscina y Zona Húmeda', 'RECREATIVA', 1),
    (2, 'Salón Comunal de Eventos', 'SOCIAL', 1),
    (3, 'Cancha Polideportiva', 'DEPORTIVA', 1)
ON CONFLICT (id) DO NOTHING;

