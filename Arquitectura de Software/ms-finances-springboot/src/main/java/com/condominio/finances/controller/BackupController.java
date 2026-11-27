package com.condominio.finances.controller;

import com.condominio.finances.service.ConjuntoAuthorization;
import com.condominio.finances.service.MaintenanceBackupClient;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/interno")
public class BackupController {
    private final ConjuntoAuthorization authorization;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final MaintenanceBackupClient maintenance;
    public BackupController(ConjuntoAuthorization authorization, JdbcTemplate jdbc, ObjectMapper json, MaintenanceBackupClient maintenance) {
        this.authorization = authorization; this.jdbc = jdbc; this.json = json; this.maintenance = maintenance;
    }

    @PostMapping("/exportar-respaldo")
    @Transactional
    public Map<String, Object> export(@RequestHeader(value = "Authorization", required = false) String token) {
        int conjunto = authorization.verifyActiveAdmin(token);
        jdbc.execute("SET LOCAL lock_timeout = '10s'");
        jdbc.execute("SET LOCAL TIME ZONE 'UTC'");
        jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtext('sgc_backup_write_gate'))", Object.class);
        Boolean legacy = jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM alicuota_obligations WHERE conjunto_id IS NULL OR vivienda_id IS NULL) OR EXISTS (SELECT 1 FROM expenses WHERE conjunto_id IS NULL)", Boolean.class);
        if (Boolean.TRUE.equals(legacy)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Hay registros financieros sin ámbito verificado");
        var tables = Map.of(
                "alicuota_obligations", rows("SELECT to_jsonb(a)::text FROM alicuota_obligations a WHERE conjunto_id=?", conjunto),
                "payment_proofs", rows("SELECT to_jsonb(p)::text FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id WHERE a.conjunto_id=?", conjunto),
                "expenses", rows("SELECT to_jsonb(e)::text FROM expenses e WHERE conjunto_id=?", conjunto),
                "comprobante_secuencias", rows("SELECT to_jsonb(s)::text FROM comprobante_secuencias s WHERE conjunto_id=?", conjunto));
        JsonNode maintenanceTables = maintenance.export(token, conjunto);
        return Map.of("version", 3, "conjunto_id", conjunto, "tablas", tables, "mantenimiento", maintenanceTables);
    }

    private List<JsonNode> rows(String sql, int conjunto) {
        return jdbc.query(sql, (result, n) -> {
            try { return json.readTree(result.getString(1)); }
            catch (JsonProcessingException ex) { throw new IllegalStateException("Registro financiero inválido", ex); }
        }, conjunto);
    }
}
