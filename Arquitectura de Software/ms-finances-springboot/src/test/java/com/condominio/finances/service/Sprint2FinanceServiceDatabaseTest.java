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
    private static final JsonNode ZERO_RESERVE = new ObjectMapper().valueToTree(List.of(Map.of("vigente_desde", "2000-01-01", "datos", Map.of("cobro", Map.of("fondo_reserva_pct", 0)))));
    @Autowired Sprint2FinanceService sprint2;
    @Autowired FinancesService finances;
    @Autowired JdbcTemplate jdbc;
    @MockBean ConjuntoAuthorization authorization;
    @MockBean MaintenanceBackupClient maintenance;

    @Test
    void anticipoAprobadoCubrePeriodosFuturosSinDuplicarCredito() {
        int conjunto = 935; UUID vivienda = UUID.randomUUID();
        var config = new ObjectMapper().valueToTree(List.of(Map.of("vigente_desde", "2000-01-01", "datos", Map.of("numero_inicial_recibo", 1, "cobro", Map.of("fondo_reserva_pct", 0)))));
        var body = new LinkedHashMap<String, Object>(Map.of("viviendaId", vivienda, "monto", 150, "referencia", "ANT-935", "formaPago", "TRANSFERENCIA", "banco", "Banco"));
        long advance = ((Number) sprint2.createAdvance(conjunto, body).get("id")).longValue();
        assertEquals(404, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.reviewAdvance(936, advance, true, "admin", null, config)).getStatusCode().value());
        sprint2.reviewAdvance(conjunto, advance, true, "admin", null, config);
        var period = java.time.YearMonth.now();
        sprint2.closeMonth(conjunto, period.toString(), "admin", config);
        var home = new LinkedHashMap<String, Object>(Map.of("id", vivienda, "codigo", "CASA-935", "alicuota_pct", "100"));
        sprint2.generateExpensas(conjunto, new LinkedHashMap<>(Map.of("periodo", period.plusMonths(1).toString(), "valorBase", 100)), List.of(home), "admin");
        assertEquals("PAGADO", jdbc.queryForObject("SELECT status FROM alicuota_obligations WHERE conjunto_id=? AND vivienda_id=? AND period=?", String.class, conjunto, vivienda, period.plusMonths(1).toString()));
        assertEquals(0, new BigDecimal("50.00").compareTo((BigDecimal) sprint2.advances(conjunto, vivienda).get(0).get("disponible")));
        sprint2.closeMonth(conjunto, period.plusMonths(1).toString(), "admin", config);
        sprint2.generateExpensas(conjunto, new LinkedHashMap<>(Map.of("periodo", period.plusMonths(2).toString(), "valorBase", 100)), List.of(home), "admin");
        assertEquals("PENDIENTE", jdbc.queryForObject("SELECT status FROM alicuota_obligations WHERE conjunto_id=? AND vivienda_id=? AND period=?", String.class, conjunto, vivienda, period.plusMonths(2).toString()));
        assertEquals(0, BigDecimal.ZERO.compareTo((BigDecimal) sprint2.advances(conjunto, vivienda).get(0).get("disponible")));
        assertEquals(0, new BigDecimal("150.00").compareTo(jdbc.queryForObject("SELECT SUM(amount) FROM payment_proofs WHERE anticipo_id=?", BigDecimal.class, advance)));
        var report = sprint2.periodicReport(conjunto, period.atDay(1), period.plusMonths(2).atEndOfMonth());
        assertEquals(0, new BigDecimal("150.00").compareTo((BigDecimal) report.get("pagosExpensas")));
        assertEquals(1, sprint2.journal(conjunto, period.atDay(1), period.plusMonths(2).atEndOfMonth()).stream().filter(row -> "ANTICIPO".equals(row.get("tipo"))).count());
        assertEquals(1, sprint2.journal(conjunto, period.atDay(1), period.plusMonths(2).atEndOfMonth()).size());
    }

    @Test
    void cuotaVencidaReactivaRestriccionSinAlterarOtroConjunto() {
        int conjunto = 931;
        UUID vivienda = UUID.randomUUID();
        long agreement = jdbc.queryForObject("INSERT INTO acuerdos_pago(conjunto_id,vivienda_id,firmado_por,firmado_at) VALUES (?,?, 'admin', CURRENT_TIMESTAMP - INTERVAL '60 days') RETURNING id", Long.class, conjunto, vivienda);
        jdbc.update("INSERT INTO acuerdo_cuotas(acuerdo_id,monto,fecha_limite) VALUES (?,100,CURRENT_DATE - 10)", agreement);
        jdbc.update("INSERT INTO restricciones_mora(conjunto_id,vivienda_id,tipo,motivo,activa,acuerdo_id) VALUES (?,?,'SERVICIOS','Mora',false,?)", conjunto, vivienda, agreement);
        jdbc.update("INSERT INTO restricciones_mora(conjunto_id,vivienda_id,tipo,motivo,activa) VALUES (932,?,'SERVICIOS','Otro',false)", vivienda);
        sprint2.reconcileAgreements(conjunto, LocalDate.now());
        assertEquals("INCUMPLIDO", jdbc.queryForObject("SELECT estado FROM acuerdos_pago WHERE id=?", String.class, agreement));
        assertEquals("VENCIDA", jdbc.queryForObject("SELECT estado FROM acuerdo_cuotas WHERE acuerdo_id=?", String.class, agreement));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM restricciones_mora WHERE conjunto_id=? AND vivienda_id=? AND activa", Integer.class, conjunto, vivienda));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM restricciones_mora WHERE conjunto_id=932 AND activa", Integer.class));
    }

    @Test
    void anularAbonoReabreAcuerdoCumplidoAntesDelVencimiento() {
        int conjunto = 933;
        UUID vivienda = UUID.randomUUID();
        long agreement = jdbc.queryForObject("INSERT INTO acuerdos_pago(conjunto_id,vivienda_id,firmado_por,firmado_at) VALUES (?,?, 'admin', CURRENT_TIMESTAMP - INTERVAL '5 days') RETURNING id", Long.class, conjunto, vivienda);
        jdbc.update("INSERT INTO acuerdo_cuotas(acuerdo_id,monto,fecha_limite) VALUES (?,100,CURRENT_DATE + 10)", agreement);
        long obligation = jdbc.queryForObject("INSERT INTO alicuota_obligations(unit_id,unit_code,period,type,issue_date,due_date,base_amount,late_fee,total_amount,status,created_at,conjunto_id,vivienda_id) VALUES (0,'CASA-933','2026-11','ORDINARIA',CURRENT_DATE,CURRENT_DATE,100,0,100,'PAGADO',CURRENT_TIMESTAMP,?,?) RETURNING id", Long.class, conjunto, vivienda);
        long payment = jdbc.queryForObject("INSERT INTO payment_proofs(alicuota_id,amount,bank_name,created_at,payment_date,reference_number,status,reviewed_at) VALUES (?,100,'Banco',CURRENT_TIMESTAMP,CURRENT_DATE,'ACUERDO-933','APROBADO',CURRENT_TIMESTAMP) RETURNING id", Long.class, obligation);
        sprint2.reconcileAgreements(conjunto, LocalDate.now());
        assertEquals("CUMPLIDO", jdbc.queryForObject("SELECT estado FROM acuerdos_pago WHERE id=?", String.class, agreement));
        sprint2.voidPayment(conjunto, payment, "Corrección", "admin");
        assertEquals("VIGENTE", jdbc.queryForObject("SELECT estado FROM acuerdos_pago WHERE id=?", String.class, agreement));
        assertEquals("PENDIENTE", jdbc.queryForObject("SELECT estado FROM acuerdo_cuotas WHERE acuerdo_id=?", String.class, agreement));
    }

    @Test
    void noAnulaPagoDeAcuerdoCumplidoCuandoHayUnoPosterior() {
        int conjunto = 934; UUID vivienda = UUID.randomUUID();
        jdbc.update("INSERT INTO acuerdos_pago(conjunto_id,vivienda_id,firmado_por,firmado_at,estado) VALUES (?,?,'admin',CURRENT_TIMESTAMP - INTERVAL '10 days','CUMPLIDO'),(?,?,'admin',CURRENT_TIMESTAMP - INTERVAL '1 day','VIGENTE')", conjunto, vivienda, conjunto, vivienda);
        long obligation = jdbc.queryForObject("INSERT INTO alicuota_obligations(unit_id,unit_code,period,type,issue_date,due_date,base_amount,late_fee,total_amount,status,created_at,conjunto_id,vivienda_id) VALUES (0,'CASA-934','2026-11','ORDINARIA',CURRENT_DATE,CURRENT_DATE,100,0,100,'PAGADO',CURRENT_TIMESTAMP,?,?) RETURNING id", Long.class, conjunto, vivienda);
        long payment = jdbc.queryForObject("INSERT INTO payment_proofs(alicuota_id,amount,bank_name,created_at,payment_date,reference_number,status,reviewed_at) VALUES (?,100,'Banco',CURRENT_TIMESTAMP,CURRENT_DATE - 5,'ACUERDO-934','APROBADO',CURRENT_TIMESTAMP - INTERVAL '5 days') RETURNING id", Long.class, obligation);
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.voidPayment(conjunto, payment, "Corrección", "admin")).getStatusCode().value());
        assertFalse(jdbc.queryForObject("SELECT anulada FROM payment_proofs WHERE id=?", Boolean.class, payment));
    }

    @Test
    void acuerdoRegistraCuotasYLigaRestriccionesSinAfectarOtrosConjuntos() {
        int conjunto = 929;
        UUID vivienda = UUID.randomUUID();
        var home = new LinkedHashMap<String, Object>(Map.of("id", vivienda, "codigo", "CASA-929", "alicuota_pct", "100"));
        sprint2.generateExpensas(conjunto, new LinkedHashMap<>(Map.of("periodo", "2026-11", "valorBase", 100)), List.of(home), "admin");
        sprint2.createRestriction(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "tipo", "SERVICIOS")));
        sprint2.createRestriction(930, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "tipo", "SERVICIOS")));
        var body = new LinkedHashMap<String, Object>();
        body.put("viviendaId", vivienda);
        body.put("cuotas", List.of(Map.of("monto", 40, "fechaLimite", LocalDate.now().plusDays(10)), Map.of("monto", 60, "fechaLimite", LocalDate.now().plusDays(40))));
        var agreement = sprint2.createAgreement(conjunto, body, "admin");
        long id = ((Number) agreement.get("id")).longValue();
        assertEquals(2, ((List<?>) agreement.get("cuotas")).size());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM restricciones_mora WHERE conjunto_id=? AND acuerdo_id=? AND NOT activa", Integer.class, conjunto, id));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM restricciones_mora WHERE conjunto_id=930 AND activa", Integer.class));
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.createAgreement(conjunto, body, "admin")).getStatusCode().value());
    }

    @Test
    void reservaMensualUsaSoloCapitalCobradoYPorcentajeVigente() {
        int conjunto = 922;
        UUID vivienda = UUID.randomUUID();
        var home = new LinkedHashMap<String, Object>(Map.of("id", vivienda, "codigo", "CASA-922", "alicuota_pct", "100"));
        sprint2.generateExpensas(conjunto, new LinkedHashMap<>(Map.of("periodo", "2026-03", "valorBase", 100)), List.of(home), "admin");
        jdbc.update("UPDATE alicuota_obligations SET late_fee=15,total_amount=115 WHERE conjunto_id=? AND vivienda_id=?", conjunto, vivienda);
        var config = new ObjectMapper().valueToTree(List.of(
            Map.of("vigente_desde", "2026-03-01", "datos", Map.of("cobro", Map.of("fondo_reserva_pct", 5))),
            Map.of("vigente_desde", "2026-04-01", "datos", Map.of("cobro", Map.of("fondo_reserva_pct", 10)))));
        var first = sprint2.registerPayment(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 40, "referencia", "RES-1", "formaPago", "TRANSFERENCIA", "banco", "Banco", "fechaPago", "2026-03-05")));
        long firstId = ((Number) ((Map<?, ?>) ((List<?>) first.get("comprobantes")).get(0)).get("id")).longValue();
        jdbc.update("UPDATE payment_proofs SET status='APROBADO' WHERE id=?", firstId);
        var march = sprint2.closeMonth(conjunto, "2026-03", "admin", config);
        assertEquals(0, new BigDecimal("40.00").compareTo((BigDecimal) march.get("reserva_base")));
        assertEquals(0, new BigDecimal("2.00").compareTo((BigDecimal) march.get("reserva_monto")));
        var second = sprint2.registerPayment(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 75, "referencia", "RES-2", "formaPago", "TRANSFERENCIA", "banco", "Banco", "fechaPago", "2026-04-05")));
        long secondId = ((Number) ((Map<?, ?>) ((List<?>) second.get("comprobantes")).get(0)).get("id")).longValue();
        jdbc.update("UPDATE payment_proofs SET status='APROBADO' WHERE id=?", secondId);
        var april = sprint2.closeMonth(conjunto, "2026-04", "admin", config);
        assertEquals(0, new BigDecimal("60.00").compareTo((BigDecimal) april.get("reserva_base")));
        assertEquals(0, new BigDecimal("6.00").compareTo((BigDecimal) april.get("reserva_monto")));
        assertEquals(0, new BigDecimal("8.00").compareTo(jdbc.queryForObject("SELECT SUM(monto) FROM fondo_reserva_movimientos WHERE conjunto_id=?", BigDecimal.class, conjunto)));
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM fondo_reserva_movimientos WHERE conjunto_id=? AND cierre_id IS NOT NULL", Integer.class, conjunto));
        long rubro = ((Number) sprint2.createRubro(conjunto, new LinkedHashMap<>(Map.of("codigo", "RESERVA-922", "nombre", "Reserva", "tipo", "FONDO_RESERVA"))).get("id")).longValue();
        long expense = jdbc.queryForObject("INSERT INTO expenses(conjunto_id,amount,category,created_at,description,expense_date,supplier,approval_status,payment_method,required_approval_role,rubro_id) VALUES (?,3,'OTROS',CURRENT_TIMESTAMP,'Emergencia','2026-05-01','Prueba','PENDIENTE','EFECTIVO','ADMIN',?) RETURNING id", Long.class, conjunto, rubro);
        finances.signExpense(expense, conjunto, "PRESIDENTE", "presidente");
        finances.signExpense(expense, conjunto, "TESORERO", "tesorero");
        assertEquals(com.condominio.finances.domain.enums.ExpenseApprovalStatus.APROBADO, finances.approveExpense(expense, conjunto, "ADMIN", "admin", "Aprobado", config).getApprovalStatus());
        assertEquals(0, new BigDecimal("5.00").compareTo(ReserveFund.balance(jdbc, conjunto)));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM fondo_reserva_movimientos WHERE conjunto_id=? AND expense_id=? AND tipo='EGRESO'", Integer.class, conjunto, expense));
        long excessive = jdbc.queryForObject("INSERT INTO expenses(conjunto_id,amount,category,created_at,description,expense_date,supplier,approval_status,payment_method,required_approval_role,rubro_id) VALUES (?,6,'OTROS',CURRENT_TIMESTAMP,'Exceso','2026-05-01','Prueba','PENDIENTE','EFECTIVO','ADMIN',?) RETURNING id", Long.class, conjunto, rubro);
        finances.signExpense(excessive, conjunto, "PRESIDENTE", "presidente");
        finances.signExpense(excessive, conjunto, "TESORERO", "tesorero");
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> finances.approveExpense(excessive, conjunto, "ADMIN", "admin", "Excede", config)).getStatusCode().value());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM fondo_reserva_movimientos WHERE expense_id=?", Integer.class, excessive));
    }

    @Test
    void ingresoDirectoAlFondoYAnulacionConservanMovimientos() {
        int conjunto = 923;
        var config = new ObjectMapper().valueToTree(List.of(Map.of("vigente_desde", "2000-01-01", "datos", Map.of("numero_inicial_recibo", 1))));
        long rubro = ((Number) sprint2.createRubro(conjunto, new LinkedHashMap<>(Map.of("codigo", "RES-923", "nombre", "Reserva", "tipo", "FONDO_RESERVA"))).get("id")).longValue();
        var income = sprint2.createIncome(conjunto, new LinkedHashMap<>(Map.of("rubroId", rubro, "monto", 20, "concepto", "Donación", "fecha", "2026-05-01")), "admin", config);
        long id = ((Number) income.get("id")).longValue();
        assertEquals(0, new BigDecimal("20.00").compareTo(ReserveFund.balance(jdbc, conjunto)));
        sprint2.voidIncome(conjunto, id, "Corrección", "admin");
        assertEquals(0, BigDecimal.ZERO.compareTo(ReserveFund.balance(jdbc, conjunto)));
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM fondo_reserva_movimientos WHERE ingreso_id=? AND conjunto_id=?", Integer.class, id, conjunto));
    }

    @Test
    void cierreHistoricoSinReservaNoDeclaraSaldoCero() {
        jdbc.update("INSERT INTO cierres_mensuales(conjunto_id,periodo,cerrado_por) VALUES (924,'2026-01-01','anterior')");
        assertNull(ReserveFund.balance(jdbc, 924));
    }

    @Test
    void cobroHeredadoSinConjuntoImpideCertificarFondo() {
        long obligation = jdbc.queryForObject("INSERT INTO alicuota_obligations(unit_id,unit_code,period,type,issue_date,due_date,base_amount,late_fee,total_amount,status,created_at) VALUES (0,'LEGADO','2026-01','ORDINARIA','2026-01-01','2026-01-10',10,0,10,'PAGADO',CURRENT_TIMESTAMP) RETURNING id", Long.class);
        jdbc.update("INSERT INTO payment_proofs(alicuota_id,amount,bank_name,created_at,payment_date,reference_number,status) VALUES (?,10,'Banco',CURRENT_TIMESTAMP,'2026-01-02','LEGADO','APROBADO')", obligation);
        assertNull(ReserveFund.balance(jdbc, 928));
    }

    @Test
    void retiroNoUsaAportesFuturosNiDeOtroConjunto() {
        jdbc.update("INSERT INTO fondo_reserva_movimientos(conjunto_id,tipo,monto,concepto,fecha) VALUES (925,'INGRESO',10,'Actual','2026-01-01'),(925,'EGRESO',8,'Comprometido','2026-03-01'),(925,'INGRESO',100,'Posterior','2026-04-01'),(926,'INGRESO',1000,'Otro conjunto','2026-01-01')");
        assertFalse(ReserveFund.canWithdraw(jdbc, 925, new BigDecimal("3"), LocalDate.parse("2026-02-01")));
        assertTrue(ReserveFund.canWithdraw(jdbc, 925, new BigDecimal("2"), LocalDate.parse("2026-02-01")));
        assertTrue(ReserveFund.canWithdraw(jdbc, 925, new BigDecimal("100"), LocalDate.parse("2026-04-01")));
    }

    @Test
    void cierreSinPorcentajeVerificableNoCreaMovimientos() {
        var incomplete = new ObjectMapper().valueToTree(List.of(Map.of("vigente_desde", "2026-01-01", "datos", Map.of("cobro", Map.of()))));
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.closeMonth(927, "2026-02", "admin", incomplete)).getStatusCode().value());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM cierres_mensuales WHERE conjunto_id=927", Integer.class));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM fondo_reserva_movimientos WHERE conjunto_id=927", Integer.class));
    }

    @Test
    void cierreImpideRegistrarYAnularMovimientosDelMesSinModificarLosDatos() {
        int conjunto = 921;
        UUID vivienda = UUID.randomUUID();
        var home = new LinkedHashMap<String, Object>(Map.of("id", vivienda, "codigo", "CASA-921", "alicuota_pct", "100"));
        sprint2.generateExpensas(conjunto, new LinkedHashMap<>(Map.of("periodo", "2026-03", "valorBase", 100)), List.of(home), "admin");
        var pago = sprint2.registerPayment(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 30, "referencia", "PAGO-921", "formaPago", "TRANSFERENCIA", "banco", "Banco", "fechaPago", "2026-03-15")));
        long pagoId = ((Number) ((Map<?, ?>) ((List<?>) pago.get("comprobantes")).get(0)).get("id")).longValue();
        long rubro = ((Number) sprint2.createRubro(conjunto, new LinkedHashMap<>(Map.of("codigo", "I921", "nombre", "Ingreso", "tipo", "INGRESO"))).get("id")).longValue();
        long ingreso = jdbc.queryForObject("INSERT INTO ingresos(conjunto_id,rubro_id,monto,concepto,fecha_ingreso,forma_pago,numero_recibo) VALUES (?,?,10,'Prueba','2026-03-12','EFECTIVO','I921') RETURNING id", Long.class, conjunto, rubro);
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.closeMonth(conjunto, "2026-03", "admin", ZERO_RESERVE)).getStatusCode().value());
        jdbc.update("UPDATE payment_proofs SET status='APROBADO' WHERE id=?", pagoId);
        long pendiente = jdbc.queryForObject("INSERT INTO expenses(conjunto_id,amount,category,created_at,description,expense_date,supplier,approval_status,payment_method) VALUES (?,20,'OTROS',CURRENT_TIMESTAMP,'Pendiente','2026-03-01','Prueba','PENDIENTE','EFECTIVO') RETURNING id", Long.class, conjunto);
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.closeMonth(conjunto, "2026-03", "admin", ZERO_RESERVE)).getStatusCode().value());
        jdbc.update("UPDATE expenses SET approval_status='APROBADO' WHERE id=?", pendiente);
        sprint2.closeMonth(conjunto, "2026-03", "admin", ZERO_RESERVE);

        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.voidPayment(conjunto, pagoId, "Motivo", "admin")).getStatusCode().value());
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.voidIncome(conjunto, ingreso, "Motivo", "admin")).getStatusCode().value());
        assertEquals(409, assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> sprint2.registerPayment(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 10, "referencia", "OTRO", "formaPago", "TRANSFERENCIA", "banco", "Banco", "fechaPago", "2026-03-20")))).getStatusCode().value());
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
        sprint2.closeMonth(conjunto, "2026-06", "admin", ZERO_RESERVE);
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
        var pago = sprint2.registerPayment(conjunto, new LinkedHashMap<>(Map.of("viviendaId", vivienda, "monto", 80, "referencia", "PAGO-903", "formaPago", "TRANSFERENCIA", "banco", "Banco")));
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
        sprint2.closeMonth(conjunto, "2026-03", actor, ZERO_RESERVE);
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
        sprint2.closeMonth(conjunto, "2026-04", actor, ZERO_RESERVE);
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> sprint2.generateExpensas(conjunto, second, List.of(home), actor));
    }
}
