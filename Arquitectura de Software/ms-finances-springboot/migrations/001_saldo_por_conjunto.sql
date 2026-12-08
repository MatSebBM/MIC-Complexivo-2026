-- No se infiere el conjunto ni la vivienda de obligaciones heredadas.
ALTER TABLE alicuota_obligations ADD COLUMN IF NOT EXISTS conjunto_id integer;
ALTER TABLE alicuota_obligations ADD COLUMN IF NOT EXISTS vivienda_id uuid;
CREATE INDEX IF NOT EXISTS ix_alicuota_conjunto_vivienda
  ON alicuota_obligations (conjunto_id, vivienda_id);
