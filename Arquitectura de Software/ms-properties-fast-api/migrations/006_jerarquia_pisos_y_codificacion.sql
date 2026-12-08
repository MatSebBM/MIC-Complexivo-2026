-- Amplía la jerarquía de sectores para soportar PISO (1:N desde BLOQUE),
-- número de nivel y observaciones/descripción conforme a las reglas de negocio.
ALTER TABLE sector_sprint1 DROP CONSTRAINT IF EXISTS sector_sprint1_tipo_check;
ALTER TABLE sector_sprint1 ADD CONSTRAINT sector_sprint1_tipo_check
    CHECK (tipo IN ('ETAPA', 'MANZANA', 'BLOQUE', 'PISO'));

ALTER TABLE sector_sprint1 ADD COLUMN IF NOT EXISTS descripcion TEXT;
ALTER TABLE sector_sprint1 ADD COLUMN IF NOT EXISTS numero_nivel INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS uq_sector_bloque_nivel
    ON sector_sprint1 (proyecto_id, padre_id, numero_nivel)
    WHERE tipo = 'PISO' AND numero_nivel IS NOT NULL;
