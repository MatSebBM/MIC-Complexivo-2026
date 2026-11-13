-- HU-01: información del proyecto y versiones de sus parámetros.
ALTER TABLE proyecto_habitacional ADD COLUMN IF NOT EXISTS direccion TEXT;
ALTER TABLE proyecto_habitacional ADD COLUMN IF NOT EXISTS representante_legal VARCHAR(150);
ALTER TABLE proyecto_habitacional ADD COLUMN IF NOT EXISTS reglamento TEXT;
CREATE TABLE IF NOT EXISTS configuracion_conjunto (
    id BIGSERIAL PRIMARY KEY,
    proyecto_id INTEGER NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    vigente_desde DATE NOT NULL,
    datos JSONB NOT NULL,
    creado_por UUID NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (proyecto_id, vigente_desde)
);
