-- Las columnas son nulas para cierres anteriores: no se inventa un saldo histórico.
ALTER TABLE cierres_mensuales ADD COLUMN IF NOT EXISTS reserva_base numeric(14,2);
ALTER TABLE cierres_mensuales ADD COLUMN IF NOT EXISTS reserva_porcentaje numeric(7,4);
ALTER TABLE cierres_mensuales ADD COLUMN IF NOT EXISTS reserva_monto numeric(14,2);

ALTER TABLE fondo_reserva_movimientos ADD COLUMN IF NOT EXISTS cierre_id bigint REFERENCES cierres_mensuales(id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_reserva_movimiento_cierre
    ON fondo_reserva_movimientos(cierre_id) WHERE cierre_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_reserva_movimiento_egreso
    ON fondo_reserva_movimientos(expense_id) WHERE expense_id IS NOT NULL;
