package com.condominio.finances.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "SGC_FINANCE_DATABASE_TEST", matches = "true")
@SpringBootTest(properties = {"app.seed-enabled=false", "spring.jpa.hibernate.ddl-auto=validate"})
class FinancialPeriodConcurrencyTest {
    @Autowired Sprint2FinanceService service;
    @Autowired PlatformTransactionManager manager;
    @MockBean ConjuntoAuthorization authorization;
    @MockBean MaintenanceBackupClient maintenance;

    @Test
    void cierreEsperaGeneracionYNoPermiteNuevaEscritura() throws Exception {
        int conjunto = java.util.concurrent.ThreadLocalRandom.current().nextInt(1_000_000, 1_000_000_000);
        var home = Map.<String,Object>of("id", UUID.randomUUID(), "codigo", "PRUEBA", "alicuota_pct", 100);
        var body = Map.<String,Object>of("periodo", "2026-01", "valorBase", 100);
        var generada = new CountDownLatch(1);
        var liberar = new CountDownLatch(1);
        var first = CompletableFuture.runAsync(() -> new TransactionTemplate(manager).executeWithoutResult(status -> {
            service.generateExpensas(conjunto, body, List.of(home), "prueba");
            generada.countDown();
            try { if (!liberar.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Espera agotada"); }
            catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
        }));
        try {
            assertTrue(generada.await(10, TimeUnit.SECONDS));
            var config = new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(java.util.List.of(java.util.Map.of("vigente_desde", "2000-01-01", "datos", java.util.Map.of("cobro", java.util.Map.of("fondo_reserva_pct", 0)))));
            var closing = CompletableFuture.supplyAsync(() -> service.closeMonth(conjunto, "2026-01", "prueba", config));
            assertThrows(TimeoutException.class, () -> closing.get(300, TimeUnit.MILLISECONDS));
            liberar.countDown();
            first.get(10, TimeUnit.SECONDS);
            assertNotNull(closing.get(10, TimeUnit.SECONDS).get("id"));
            assertEquals(409, assertThrows(ResponseStatusException.class, () -> service.generateExpensas(conjunto, body, List.of(home), "prueba")).getStatusCode().value());
        } finally { liberar.countDown(); }
    }
}
