-- ========================================================
-- Migración 002: Conjuntos y Asignación de Roles por Conjunto (SGC-HU-13 / RF-82 / RN-17)
-- ms-users-nestjs en PostgreSQL
-- ========================================================

-- 1. Tabla de Conjuntos Habitacionales
CREATE TABLE IF NOT EXISTS conjuntos (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    codigo VARCHAR(50) NOT NULL UNIQUE,
    direccion TEXT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT NOW(),
    fecha_actualizacion TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 3. Incorporar los 5 perfiles obligatorios del Sprint 1 (RF-82)
INSERT INTO roles (id, rol, estado, version)
VALUES
    (uuid_generate_v4(), 'ADMIN', TRUE, 1),
    (uuid_generate_v4(), 'PRESIDENTE', TRUE, 1),
    (uuid_generate_v4(), 'SECRETARIO', TRUE, 1),
    (uuid_generate_v4(), 'TESORERO', TRUE, 1),
    (uuid_generate_v4(), 'RESIDENTE', TRUE, 1)
ON CONFLICT (rol) DO UPDATE SET estado = TRUE;

-- 4. Tabla de Asignación de Roles por Conjunto (Multitenancy con historial y trazabilidad RN-17)
CREATE TABLE IF NOT EXISTS user_conjunto_roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    conjunto_id INT NOT NULL REFERENCES conjuntos(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_asignacion TIMESTAMP NOT NULL DEFAULT NOW(),
    asignado_por UUID NULL REFERENCES users(id),
    fecha_baja TIMESTAMP NULL,
    motivo_baja TEXT NULL,
    baja_por UUID NULL REFERENCES users(id),
    CONSTRAINT "UQ_user_conjunto_role_active" UNIQUE (user_id, conjunto_id, role_id)
);

CREATE INDEX IF NOT EXISTS "IDX_ucr_user_conjunto" ON user_conjunto_roles (user_id, conjunto_id, estado);

-- Las pertenencias se crean solo a partir de un mapeo revisado.
