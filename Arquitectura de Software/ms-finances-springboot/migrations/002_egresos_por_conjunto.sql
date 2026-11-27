-- Las filas antiguas permanecen sin asignar hasta una revisión explícita.
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS conjunto_id integer;
CREATE INDEX IF NOT EXISTS ix_expenses_conjunto ON expenses (conjunto_id);
