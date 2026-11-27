package com.condominio.finances.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import java.sql.Date;
import java.time.LocalDate;
import java.time.YearMonth;

/** Serializa generación y cierre por conjunto, y conserva el orden mensual. */
public final class FinancialPeriodGuard {
    private FinancialPeriodGuard() {}

    public static YearMonth parse(String value) {
        try { return YearMonth.parse(value); }
        catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El período debe tener formato AAAA-MM", ex); }
    }

    public static void lock(JdbcTemplate jdbc, int conjunto) {
        jdbc.queryForList("SELECT pg_advisory_xact_lock(?, ?)", 773420, conjunto);
    }

    public static boolean closed(JdbcTemplate jdbc, int conjunto, YearMonth period) {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM cierres_mensuales WHERE conjunto_id=? AND periodo=?)", Boolean.class, conjunto, Date.valueOf(period.atDay(1))));
    }

    public static void requireOpen(JdbcTemplate jdbc, int conjunto, LocalDate date) {
        if (closed(jdbc, conjunto, YearMonth.from(date)))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El período está cerrado y no admite cambios");
    }

    public static void requireOpenAndPreviousClosed(JdbcTemplate jdbc, int conjunto, YearMonth period) {
        if (closed(jdbc, conjunto, period)) throw new ResponseStatusException(HttpStatus.CONFLICT, "El período ya está cerrado");
        Boolean earlier = jdbc.queryForObject("""
            SELECT EXISTS (SELECT 1 FROM alicuota_obligations WHERE conjunto_id=? AND period ~ '^\\d{4}-\\d{2}$' AND period < ?)
                OR EXISTS (SELECT 1 FROM cierres_mensuales WHERE conjunto_id=? AND periodo < ?)
            """, Boolean.class, conjunto, period.toString(), conjunto, Date.valueOf(period.atDay(1)));
        if (Boolean.TRUE.equals(earlier) && !closed(jdbc, conjunto, period.minusMonths(1)))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Debe cerrar el mes anterior antes de continuar");
    }

    public static void requireIssueMonth(LocalDate date, YearMonth period) {
        if (!YearMonth.from(date).equals(period)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La fecha de emisión debe pertenecer al período");
    }
}
