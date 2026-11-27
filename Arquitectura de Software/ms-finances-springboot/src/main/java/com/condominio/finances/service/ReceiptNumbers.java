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
            if (selected == null || !selected.path("numero_inicial_recibo").canConvertToLong()) throw new IllegalArgumentException();
            long initial = selected.path("numero_inicial_recibo").longValue();
            if (initial < 1 || initial == Long.MAX_VALUE) throw new IllegalArgumentException();
            Long number = jdbc.queryForObject("""
                INSERT INTO comprobante_secuencias (conjunto_id,tipo,siguiente) VALUES (?, 'RECIBO', ?)
                ON CONFLICT (conjunto_id,tipo) DO UPDATE SET siguiente=GREATEST(comprobante_secuencias.siguiente, EXCLUDED.siguiente-1)+1
                RETURNING siguiente-1
                """, Long.class, conjunto, initial + 1);
            if (number == null) throw new IllegalStateException();
            return "REC-" + String.format("%010d", number);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No hay numeración de recibos válida para el conjunto", ex);
        }
    }
}
