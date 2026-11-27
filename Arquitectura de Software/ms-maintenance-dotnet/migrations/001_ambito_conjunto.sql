-- Los registros existentes no se asignan a ningún conjunto por inferencia.
ALTER TABLE amenities ADD COLUMN IF NOT EXISTS conjunto_id integer;
ALTER TABLE daily_logs ADD COLUMN IF NOT EXISTS conjunto_id integer;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS conjunto_id integer;
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS conjunto_id integer;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS conjunto_id integer;
CREATE INDEX IF NOT EXISTS ix_amenities_conjunto ON amenities(conjunto_id);
CREATE INDEX IF NOT EXISTS ix_daily_logs_conjunto ON daily_logs(conjunto_id);
CREATE INDEX IF NOT EXISTS ix_incidents_conjunto ON incidents(conjunto_id);
CREATE INDEX IF NOT EXISTS ix_reservations_conjunto ON reservations(conjunto_id);
CREATE INDEX IF NOT EXISTS ix_work_orders_conjunto ON work_orders(conjunto_id);
