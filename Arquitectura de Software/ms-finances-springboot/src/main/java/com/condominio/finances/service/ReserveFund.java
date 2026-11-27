package com.condominio.finances.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.jdbc.core.JdbcTemplate;

/** Devuelve null cuando los movimientos históricos no permiten certificar el fondo. */
public final class ReserveFund {
    private ReserveFund() {}

    public static BigDecimal balance(JdbcTemplate jdbc, int conjunto) {
        Boolean incomplete = jdbc.queryForObject("""
            SELECT EXISTS(SELECT 1 FROM cierres_mensuales WHERE conjunto_id=? AND reserva_monto IS NULL)
              OR EXISTS(SELECT 1 FROM expenses e LEFT JOIN rubros r ON r.id=e.rubro_id AND r.conjunto_id=e.conjunto_id
                WHERE e.conjunto_id=? AND e.approval_status='APROBADO' AND (e.category='FONDO_RESERVA' OR r.tipo='FONDO_RESERVA')
                  AND NOT EXISTS(SELECT 1 FROM fondo_reserva_movimientos f WHERE f.expense_id=e.id AND f.conjunto_id=e.conjunto_id))
              OR EXISTS(SELECT 1 FROM ingresos i JOIN rubros r ON r.id=i.rubro_id AND r.conjunto_id=i.conjunto_id
                WHERE i.conjunto_id=? AND r.tipo='FONDO_RESERVA' AND NOT i.anulada
                  AND NOT EXISTS(SELECT 1 FROM fondo_reserva_movimientos f WHERE f.ingreso_id=i.id AND f.conjunto_id=i.conjunto_id AND f.tipo='INGRESO'))
              OR EXISTS(SELECT 1 FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id
                WHERE (a.conjunto_id IS NULL OR a.vivienda_id IS NULL) AND a.type='ORDINARIA' AND p.status='APROBADO' AND NOT p.anulada)
            """, Boolean.class, conjunto, conjunto, conjunto);
        if (Boolean.TRUE.equals(incomplete)) return null;
        return jdbc.queryForObject("SELECT COALESCE(SUM(CASE WHEN tipo='INGRESO' THEN monto ELSE -monto END),0) FROM fondo_reserva_movimientos WHERE conjunto_id=? AND fecha<=CURRENT_DATE", BigDecimal.class, conjunto);
    }

    /** Comprueba el saldo por fecha, incluidos movimientos posteriores ya registrados. */
    public static boolean canWithdraw(JdbcTemplate jdbc, int conjunto, BigDecimal amount, LocalDate date) {
        BigDecimal minimum = jdbc.queryForObject("""
            SELECT MIN(saldo) FROM (
              SELECT SUM(total) OVER (ORDER BY fecha) saldo FROM (
                SELECT fecha,SUM(importe) total FROM (
                  SELECT fecha,CASE WHEN tipo='INGRESO' THEN monto ELSE -monto END importe
                    FROM fondo_reserva_movimientos WHERE conjunto_id=?
                  UNION ALL SELECT ?::date, -?::numeric
                ) movimientos GROUP BY fecha
              ) dias
            ) saldos
            """, BigDecimal.class, conjunto, java.sql.Date.valueOf(date), amount);
        return minimum != null && minimum.signum() >= 0;
    }
}
