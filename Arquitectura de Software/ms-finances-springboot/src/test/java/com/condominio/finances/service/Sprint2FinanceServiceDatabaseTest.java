package com.condominio.finances.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** Recorrido de aceptación aislado de HU-03/HU-04/HU-06 contra PostgreSQL. */
@EnabledIfEnvironmentVariable(named = "SGC_FINANCE_DATABASE_TEST", matches = "true")
@SpringBootTest(properties = {"app.seed-enabled=false", "spring.jpa.hibernate.ddl-auto=validate"})
@Transactional
class Sprint2FinanceServiceDatabaseTest {
    @Autowired Sprint2FinanceService sprint2;
    @Autowired FinancesService finances;
    @Autowired JdbcTemplate jdbc;
    @MockBean ConjuntoAuthorization authorization;
    @MockBean MaintenanceBackupClient maintenance;

    @Test
    void cierreImpideRegistrarYAnularMovimientosDelMesSinModificarLosDatos() {
        int conjunto = 921;
        UUID vivienda = UUID.randomUUID();
        var home = new LinkedHashMap<String, Object>(Map.of("id", vivienda, "codigo", "CASA-921", "alicuota_pct", "100"));
        sprint2.generateExpensas(conjunto, new LinkedHashMap<>(Map.of("periodo", "2026-03", "valorBase", 100)), List.of(home), "admin");
        var pago = sprint2.registerPayment(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 30, "referencia", "PAGO-921", "fechaPago", "2026-03-15")));
        long pagoId = ((Number) ((Map<?, ?>) ((List<?>) pago.get("comprobantes")).get(0)).get("id")).longValue();
        long rubro = ((Number) sprint2.createRubro(conjunto, new LinkedHashMap<>(Map.of("codigo", "I921", "nombre", "Ingreso", "tipo", "INGRESO"))).get("id")).longValue();
        long ingreso = jdbc.queryForObject("INSERT INTO ingresos(conjunto_id,rubro_id,monto,concepto,fecha_ingreso,forma_pago,numero_recibo) VALUES (?,?,10,'Prueba','2026-03-12','EFECTIVO','I921') RETURNING id", Long.class, conjunto, rubro);
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.closeMonth(conjunto, "2026-03", "admin")).getStatusCode().value());
        jdbc.update("UPDATE payment_proofs SET status='APROBADO' WHERE id=?", pagoId);
        long pendiente = jdbc.queryForObject("INSERT INTO expenses(conjunto_id,amount,category,created_at,description,expense_date,supplier,approval_status,payment_method) VALUES (?,20,'OTROS',CURRENT_TIMESTAMP,'Pendiente','2026-03-01','Prueba','PENDIENTE','EFECTIVO') RETURNING id", Long.class, conjunto);
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.closeMonth(conjunto, "2026-03", "admin")).getStatusCode().value());
        jdbc.update("UPDATE expenses SET approval_status='APROBADO' WHERE id=?", pendiente);
        sprint2.closeMonth(conjunto, "2026-03", "admin");

        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.voidPayment(conjunto, pagoId, "Motivo", "admin")).getStatusCode().value());
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.voidIncome(conjunto, ingreso, "Motivo", "admin")).getStatusCode().value());
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.registerPayment(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 10, "referencia", "OTRO", "fechaPago", "2026-03-20")))).getStatusCode().value());
        assertFalse(jdbc.queryForObject("SELECT anulada FROM payment_proofs WHERE id=?", Boolean.class, pagoId));
        assertFalse(jdbc.queryForObject("SELECT anulada FROM ingresos WHERE id=?", Boolean.class, ingreso));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM payment_proofs WHERE alicuota_id=(SELECT id FROM alicuota_obligations WHERE conjunto_id=? AND vivienda_id=?)", Integer.class, conjunto, vivienda));

        // Simula registros anteriores a esta validación que ya quedaron pendientes en un mes cerrado.
        jdbc.update("UPDATE payment_proofs SET status='PENDIENTE_VALIDACION' WHERE id=?", pagoId);
        var review = new com.condominio.finances.dto.ReviewPaymentDTO(true, null, "admin");
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> finances.reviewPayment(pagoId, review, conjunto, null)).getStatusCode().value());
        long expense = jdbc.queryForObject("INSERT INTO expenses(conjunto_id,amount,category,created_at,description,expense_date,supplier,approval_status,payment_method,required_approval_role) VALUES (?,25,'OTROS',CURRENT_TIMESTAMP,'Egreso heredado','2026-03-01','Prueba','PENDIENTE','EFECTIVO','ADMIN') RETURNING id", Long.class, conjunto);
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> finances.approveExpense(expense, conjunto, "ADMIN", "admin", "Prueba", null)).getStatusCode().value());
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> finances.signExpense(expense, conjunto, "ADMIN", "admin")).getStatusCode().value());
        assertEquals("PENDIENTE", jdbc.queryForObject("SELECT approval_status FROM expenses WHERE id=?", String.class, expense));
    }

    @Test
    void obligacionesSinIdentificarImpidenDeclararSaldoCero() {
        jdbc.update("""
            INSERT INTO alicuota_obligations(unit_id,unit_code,period,type,issue_date,due_date,base_amount,late_fee,total_amount,status,created_at)
            VALUES (0,'LEGADO-PRUEBA','2026-01','ORDINARIA',CURRENT_DATE,CURRENT_DATE,10,0,10,'PENDIENTE',CURRENT_TIMESTAMP)
            """);
        assertTrue(sprint2.hasUnidentifiedObligations());
        var vivienda = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO alicuota_obligations(unit_id,unit_code,period,type,issue_date,due_date,base_amount,late_fee,total_amount,status,created_at,conjunto_id,vivienda_id)
            VALUES (0,'DEMO-PRUEBA','2026-01','ORDINARIA',CURRENT_DATE,CURRENT_DATE,50,0,50,'PENDIENTE',CURRENT_TIMESTAMP,904,?)
            """, vivienda);
        var partial = sprint2.dashboardBalance(904, vivienda);
        assertEquals(false, partial.get("saldoCompleto"));
        assertEquals(0, new BigDecimal("50.00").compareTo((BigDecimal) partial.get("saldoConocido")));
        assertEquals(false, sprint2.knownStatement(904, vivienda, null).get("saldoCompleto"));
        var error = assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.statement(904, UUID.randomUUID(), null));
        assertEquals(503, error.getStatusCode().value());
        assertEquals(503, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.goodStanding(904, UUID.randomUUID())).getStatusCode().value());
    }

    @Test
    void generaExpensaConLaAlicuotaDeCatastro() {
        UUID vivienda = UUID.randomUUID();
        Map<String, Object> home = new LinkedHashMap<>();
        home.put("id", vivienda); home.put("codigo", "CASA-25"); home.put("alicuota_pct", "25.0000");
        sprint2.generateExpensas(902, new LinkedHashMap<>(Map.of("periodo", "2026-08", "valorBase", 200)), List.of(home), "admin");
        Map<String, Object> row = jdbc.queryForMap("SELECT base_amount,unit_code FROM alicuota_obligations WHERE conjunto_id=? AND vivienda_id=?", 902, vivienda);
        assertEquals(0, new BigDecimal("50.00").compareTo((BigDecimal) row.get("base_amount")));
        assertEquals("CASA-25", row.get("unit_code"));
    }

    @Test
    void cierreNoSeEvadeConFechaDeEmisionODiferenteVencimiento() {
        int conjunto = 905;
        UUID vivienda = UUID.randomUUID();
        var home = new LinkedHashMap<String, Object>();
        home.put("id", vivienda); home.put("codigo", "CASA-905"); home.put("alicuota_pct", "100");
        sprint2.closeMonth(conjunto, "2026-06", "admin");
        var extr = new LinkedHashMap<String, Object>(Map.of("periodo", "2026-06", "actaAprobacion", "ACTA", "destino", "Reparación", "monto", 50, "viviendaId", vivienda, "fechaLimite", "2026-07-10"));
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.createExtraordinary(conjunto, extr, "admin"));
        var ordinary = new LinkedHashMap<String, Object>(Map.of("periodo", "2026-06", "fechaEmision", "2026-07-01", "valorBase", 50));
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.generateExpensas(conjunto, ordinary, List.of(home), "admin"));
        assertTrue(sprint2.generateExpensas(906, new LinkedHashMap<>(Map.of("periodo", "2026-06", "valorBase", 50)), List.of(home), "admin").containsKey("generadas"));
    }

    @Test
    void anularPagoAprobadoRestituyeCarteraDeLaVivienda() {
        int conjunto = 903;
        UUID vivienda = UUID.randomUUID();
        var home = new LinkedHashMap<String, Object>();
        home.put("id", vivienda); home.put("codigo", "CASA-903"); home.put("alicuota_pct", "100");
        sprint2.generateExpensas(conjunto, new LinkedHashMap<>(Map.of("periodo", "2026-08", "valorBase", 80)), List.of(home), "admin");
        var pago = sprint2.registerPayment(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 80, "referencia", "PAGO-903", "banco", "Banco")));
        long pagoId = ((Number) ((Map<?, ?>) ((List<?>) pago.get("comprobantes")).get(0)).get("id")).longValue();
        jdbc.update("UPDATE payment_proofs SET status='APROBADO' WHERE id=?", pagoId);
        jdbc.update("UPDATE alicuota_obligations SET status='PAGADO' WHERE conjunto_id=? AND vivienda_id=?", conjunto, vivienda);
        assertTrue(sprint2.receivables(conjunto).isEmpty());
        sprint2.voidPayment(conjunto, pagoId, "Reversión de prueba", "admin");
        assertEquals("PENDIENTE", jdbc.queryForObject("SELECT status FROM alicuota_obligations WHERE conjunto_id=? AND vivienda_id=?", String.class, conjunto, vivienda));
        assertEquals(0, new BigDecimal("80.00").compareTo((BigDecimal) sprint2.receivables(conjunto).get(0).get("saldo")));
        assertEquals(0, new BigDecimal("80.00").compareTo((BigDecimal) sprint2.statement(conjunto, vivienda, null).get("saldo")));
        assertEquals(true, sprint2.paymentHistory(conjunto, vivienda).get(0).get("anulada"));
    }

    @Test
    void presupuestoExpensasAnticipoCierreCarteraYReportes() {
        int conjunto = 901;
        String actor = "admin-sprint2";
        Map<String, Object> rubroBody = new LinkedHashMap<>(Map.of("codigo", "ORD-901", "nombre", "Expensas ordinarias", "tipo", "INGRESO"));
        Map<String, Object> rubro = sprint2.createRubro(conjunto, rubroBody);
        assertEquals("ORD-901", rubro.get("codigo"));

        Map<String, Object> budget = sprint2.createBudget(conjunto, new LinkedHashMap<>(Map.of(
                "anio", 2026, "montoAprobado", 12000, "actaAprobacion", "ACTA-901")), actor);
        sprint2.addBudgetLine(conjunto, ((Number) budget.get("id")).longValue(), new LinkedHashMap<>(Map.of(
                "rubroId", ((Number) rubro.get("id")).longValue(), "monto", 12000)));

        UUID vivienda = UUID.randomUUID();
        Map<String, Object> home = new LinkedHashMap<>();
        home.put("id", vivienda); home.put("unitId", 1); home.put("unitCode", "901-A"); home.put("alicuotaPct", 100); home.put("residentName", "Residente");
        Map<String, Object> first = new LinkedHashMap<>(Map.of("periodo", "2026-03", "valorBase", 100, "rubroId", rubro.get("id")));
        sprint2.generateExpensas(conjunto, first, List.of(home), actor);
        Map<String, Object> second = new LinkedHashMap<>(Map.of("periodo", "2026-04", "valorBase", 100, "rubroId", rubro.get("id")));
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.generateExpensas(conjunto, second, List.of(home), actor));
        sprint2.closeMonth(conjunto, "2026-03", actor);
        sprint2.generateExpensas(conjunto, second, List.of(home), actor);

        Map<String, Object> payment = new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 150, "referencia", "ADV-901", "banco", "Banco", "formaPago", "TRANSFERENCIA"));
        Map<String, Object> distributed = sprint2.registerPayment(conjunto, payment);
        assertEquals(2, ((List<?>) distributed.get("comprobantes")).size());
        jdbc.update("UPDATE payment_proofs SET status='APROBADO',reviewed_at=CURRENT_TIMESTAMP WHERE reference_number LIKE 'ADV-901%'");
        Map<String, Object> statement = sprint2.statement(conjunto, vivienda, null);
        assertEquals(0, new BigDecimal(statement.get("saldo").toString()).compareTo(new BigDecimal("50.00")));

        Map<String, Object> report = sprint2.periodicReport(conjunto, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31));
        assertEquals(0, new BigDecimal(report.get("cartera").toString()).compareTo(new BigDecimal("50.00")));
        assertEquals(2, sprint2.byHome(conjunto, null).size());
        var byRubro = sprint2.byRubro(conjunto, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31));
        assertEquals(0, new BigDecimal("150.00").compareTo((BigDecimal) byRubro.get(0).get("ingresos")));
        assertEquals(2, sprint2.journal(conjunto, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31)).size());
        assertEquals(0, new BigDecimal("100.00").compareTo((BigDecimal) sprint2.budgetVsExecuted(conjunto, 2026).get(0).get("variacion_pct")));
        sprint2.closeMonth(conjunto, "2026-04", actor);
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> sprint2.generateExpensas(conjunto, second, List.of(home), actor));
    }
}
