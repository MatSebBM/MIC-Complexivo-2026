package com.condominio.finances.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDate;

/** Se invoca dentro de la transacción que registra el comprobante. */
@Service
public class ReceiptNumbers {
    private final JdbcTemplate jdbc;
    public ReceiptNumbers(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public String next(int conjunto, JsonNode versiones, LocalDate fecha) {
        return next(conjunto, versiones, fecha, "RECIBO", "numero_inicial_recibo", "REC-");
    }

    public String next(int conjunto, JsonNode versiones, LocalDate fecha, String tipo, String configKey, String prefix) {
        JsonNode selected = null;
        LocalDate selectedDate = null;
        try {
            if (versiones == null || !versiones.isArray()) throw new IllegalArgumentException();
            for (JsonNode version : versiones) {
                LocalDate start = LocalDate.parse(version.path("vigente_desde").asText());
                if (!start.isAfter(fecha) && (selectedDate == null || start.isAfter(selectedDate))) {
                    selected = version.path("datos"); selectedDate = start;
                }
            }
            if (selected == null || !selected.path(configKey).canConvertToLong()) throw new IllegalArgumentException();
            long initial = selected.path(configKey).longValue();
            if (initial < 1 || initial == Long.MAX_VALUE) throw new IllegalArgumentException();
            Long number = jdbc.queryForObject("""
                INSERT INTO comprobante_secuencias (conjunto_id,tipo,siguiente) VALUES (?, ?, ?)
                ON CONFLICT (conjunto_id,tipo) DO UPDATE SET siguiente=GREATEST(comprobante_secuencias.siguiente, EXCLUDED.siguiente-1)+1
                RETURNING siguiente-1
                """, Long.class, conjunto, tipo, initial + 1);
            if (number == null) throw new IllegalStateException();
            return prefix + String.format("%010d", number);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No hay numeración válida para el conjunto", ex);
        }
    }
}
