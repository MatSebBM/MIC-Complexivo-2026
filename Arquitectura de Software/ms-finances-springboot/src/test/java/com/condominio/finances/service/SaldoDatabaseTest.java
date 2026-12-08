package com.condominio.finances.service;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.PaymentStatus;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;
import javax.sql.DataSource;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.HashSet;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Requiere una base PostgreSQL desechable indicada mediante configuración Spring. */
@EnabledIfEnvironmentVariable(named = "SGC_FINANCE_DATABASE_TEST", matches = "true")
@SpringBootTest(properties = {"app.seed-enabled=false", "spring.jpa.hibernate.ddl-auto=validate"})
@AutoConfigureMockMvc
class SaldoDatabaseTest {
    @Autowired MockMvc api;
    @Autowired AlicuotaObligationRepository obligations;
    @Autowired PaymentProofRepository payments;
    @Autowired DataSource dataSource;
    @Autowired ReceiptNumbers receiptNumbers;
    @MockBean ConjuntoAuthorization authorization;
    @MockBean MaintenanceBackupClient maintenance;

    @Test
    void consultaSaldosRealesYBloqueaLegados() throws Exception {
        UUID vivienda = UUID.randomUUID();
        when(authorization.verify(anyString(), eq(vivienda))).thenReturn(7);
        when(authorization.verifyActiveAdmin(anyString())).thenReturn(7);
        when(authorization.verifyActiveUser(anyString(), any(String[].class)))
                .thenReturn(new ConjuntoAuthorization.ActiveUser(7, java.util.Set.of("ADMIN"), "admin"));
        when(maintenance.export(anyString(), eq(7))).thenReturn(new ObjectMapper().readTree("{\"amenities\":[],\"daily_logs\":[],\"incidents\":[],\"incident_comments\":[],\"reservations\":[],\"work_orders\":[]}"));
        AlicuotaObligation obligation = new AlicuotaObligation(1L, "CASA-1", null, null, "2026-01", "ORDINARIA",
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 10), new BigDecimal("100.00"));
        obligation.setConjuntoId(7);
        obligation.setViviendaId(vivienda);
        obligations.saveAndFlush(obligation);
        PaymentProof payment = new PaymentProof(obligation, null, null, new BigDecimal("40.00"), "REF-1", "Banco", null, LocalDate.of(2026, 1, 2));
        payment.setStatus(PaymentStatus.APROBADO);
        payments.saveAndFlush(payment);
        String path = "/api/v1/deudas/viviendas/" + vivienda + "/saldo";
        api.perform(get(path).header("Authorization", "Bearer valido"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.saldo_pendiente").value(true));
        payment.setAmount(new BigDecimal("100.00"));
        payments.saveAndFlush(payment);
        obligation.setStatus(com.condominio.finances.domain.enums.ObligationStatus.PAGADO);
        obligations.saveAndFlush(obligation);
        api.perform(get(path).header("Authorization", "Bearer valido"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.saldo_pendiente").value(false));
        api.perform(post("/api/v1/interno/exportar-respaldo").header("Authorization", "Bearer valido"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.conjunto_id").value(7))
                .andExpect(jsonPath("$.tablas.alicuota_obligations.length()").value(1))
                .andExpect(jsonPath("$.tablas.payment_proofs.length()").value(1));
        try (var connection = dataSource.getConnection(); var statement = connection.createStatement()) {
            statement.execute("SELECT pg_advisory_lock(hashtext('sgc_backup_write_gate'))");
            try {
                api.perform(post("/api/v1/payments").contentType("application/json").content("{}"))
                        .andExpect(status().isServiceUnavailable());
            } finally { statement.execute("SELECT pg_advisory_unlock(hashtext('sgc_backup_write_gate'))"); }
        }
        AlicuotaObligation interestDebt = new AlicuotaObligation(3L, "CASA-INTERES", null, null,
                YearMonth.now().minusMonths(1).toString(), "ORDINARIA", LocalDate.now().minusDays(40),
                LocalDate.now().minusDays(30), new BigDecimal("100.00"));
        interestDebt.setConjuntoId(7); interestDebt.setViviendaId(vivienda);
        obligations.saveAndFlush(interestDebt);
        PaymentProof interestPayment = new PaymentProof(interestDebt, null, null, new BigDecimal("103.00"), "REF-INTERES", "Banco", null, LocalDate.now());
        payments.saveAndFlush(interestPayment);
        when(authorization.configuracion(anyString())).thenReturn(new ObjectMapper().readTree(
                "[{\"vigente_desde\":\"2000-01-01\",\"datos\":{\"numero_inicial_recibo\":15,\"cobro\":{\"tipo_mora\":\"INTERES\",\"valor_mora\":\"36.5\"}}}]"));
        api.perform(post("/api/v1/payments/" + interestPayment.getId() + "/review").header("Authorization", "Bearer valido")
                        .contentType("application/json").content("{\"approved\":true,\"reviewerName\":\"admin\"}"))
                .andExpect(status().isOk());
        var actual = obligations.findById(interestDebt.getId()).orElseThrow();
        org.junit.jupiter.api.Assertions.assertEquals(0, actual.getLateFee().compareTo(new BigDecimal("3.00")));
        org.junit.jupiter.api.Assertions.assertEquals(com.condominio.finances.domain.enums.ObligationStatus.PAGADO, actual.getStatus());
        org.junit.jupiter.api.Assertions.assertEquals("REC-0000000015", payments.findById(interestPayment.getId()).orElseThrow().getOfficialReceiptNumber());
        var receiptVersions = new ObjectMapper().readTree("[{\"vigente_desde\":\"2000-01-01\",\"datos\":{\"numero_inicial_recibo\":15}}]");
        var executor = Executors.newFixedThreadPool(4);
        try {
            var futures = new java.util.ArrayList<java.util.concurrent.Future<String>>();
            for (int i = 0; i < 8; i++) futures.add(executor.submit(() -> receiptNumbers.next(7, receiptVersions, LocalDate.now())));
            var numbers = new HashSet<String>();
            for (var future : futures) numbers.add(future.get(10, TimeUnit.SECONDS));
            org.junit.jupiter.api.Assertions.assertEquals(8, numbers.size());
            org.junit.jupiter.api.Assertions.assertTrue(numbers.contains("REC-0000000016"));
            org.junit.jupiter.api.Assertions.assertTrue(numbers.contains("REC-0000000023"));
            org.junit.jupiter.api.Assertions.assertEquals("REC-0000000015", receiptNumbers.next(8, receiptVersions, LocalDate.now()));
            var higher = new ObjectMapper().readTree("[{\"vigente_desde\":\"2000-01-01\",\"datos\":{\"numero_inicial_recibo\":100}}]");
            org.junit.jupiter.api.Assertions.assertEquals("REC-0000000100", receiptNumbers.next(7, higher, LocalDate.now()));
            org.junit.jupiter.api.Assertions.assertEquals("REC-0000000101", receiptNumbers.next(7, receiptVersions, LocalDate.now()));
        } finally { executor.shutdownNow(); }
        var legacy = obligations.saveAndFlush(new AlicuotaObligation(2L, "LEGACY", null, null, "2026-01", "ORDINARIA",
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 10), new BigDecimal("10.00")));
        try {
            api.perform(get(path).header("Authorization", "Bearer valido"))
                    .andExpect(status().isServiceUnavailable());
            api.perform(post("/api/v1/interno/exportar-respaldo").header("Authorization", "Bearer valido"))
                    .andExpect(status().isConflict());
        } finally {
            obligations.delete(legacy);
        }
    }
}
