-- Se permite conservar más de una restricción histórica del mismo tipo.
ALTER TABLE restricciones_mora DROP CONSTRAINT IF EXISTS restricciones_mora_conjunto_id_vivienda_id_tipo_activa_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_restriccion_activa
    ON restricciones_mora(conjunto_id, vivienda_id, tipo) WHERE activa;
