package com.condominio.finances.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import java.sql.DriverManager;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "SGC_PROPERTIES_LOCK_TEST", matches = "true")
class ViviendaWriteLockTest {
    @Test
    void loteNoGeneraDeudaHastaQueTodasLasViviendasEstanBloqueadas() throws Exception {
        String url = System.getenv("SGC_PROPERTIES_JDBC_URL");
        String user = System.getenv("SGC_PROPERTIES_DB_USER");
        String password = System.getenv("SGC_PROPERTIES_DB_PASSWORD");
        UUID primero = UUID.randomUUID(), segundo = UUID.randomUUID();
        try (var setup = DriverManager.getConnection(url, user, password)) {
            try (var s = setup.prepareStatement("INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) VALUES (99992,'Prueba lote','CONJUNTO','HORIZONTAL','PH')")) { s.executeUpdate(); }
            try (var s = setup.prepareStatement("INSERT INTO vivienda_sprint1 (id,proyecto_id,codigo,tipo,ubicacion,area_m2,alicuota_pct) VALUES (?,99992,?,'CASA','A',100,50)")) {
                s.setObject(1, primero); s.setString(2, "A"); s.executeUpdate();
                s.setObject(1, segundo); s.setString(2, "B"); s.executeUpdate();
            }
        }
        var lock = new ViviendaWriteLock(url, user, password);
        var ejecutada = new java.util.concurrent.atomic.AtomicBoolean(false);
        try (var transaction = DriverManager.getConnection(url, user, password)) {
            transaction.setAutoCommit(false);
            try (var s = transaction.prepareStatement("SELECT id FROM vivienda_sprint1 WHERE id=? FOR UPDATE")) { s.setObject(1, segundo); s.executeQuery(); }
            var future = CompletableFuture.supplyAsync(() -> lock.executeAll(99992, java.util.List.of(primero, segundo), () -> { ejecutada.set(true); return "confirmado"; }));
            assertThrows(TimeoutException.class, () -> future.get(300, TimeUnit.MILLISECONDS));
            assertFalse(ejecutada.get());
            transaction.commit();
            assertEquals("confirmado", future.get(5, TimeUnit.SECONDS));
            assertTrue(ejecutada.get());
        }
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> lock.executeAll(99992, java.util.List.of(primero, UUID.randomUUID()), () -> "no debe ejecutarse"));
    }
    @Test
    void esperaHastaQueLaTransferenciaLibereLaVivienda() throws Exception {
        String url = System.getenv("SGC_PROPERTIES_JDBC_URL");
        String user = System.getenv("SGC_PROPERTIES_DB_USER");
        String password = System.getenv("SGC_PROPERTIES_DB_PASSWORD");
        UUID id = UUID.randomUUID();
        try (var setup = DriverManager.getConnection(url, user, password)) {
            try (var s = setup.prepareStatement("INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) VALUES (99991,'Prueba','CONJUNTO','HORIZONTAL','PH')")) { s.executeUpdate(); }
            try (var s = setup.prepareStatement("INSERT INTO vivienda_sprint1 (id,proyecto_id,codigo,tipo,ubicacion,area_m2,alicuota_pct) VALUES (?,99991,'A','CASA','A',100,100)")) { s.setObject(1,id); s.executeUpdate(); }
        }
        ViviendaWriteLock lock = new ViviendaWriteLock(url, user, password);
        CountDownLatch started = new CountDownLatch(1);
        try (var transaction = DriverManager.getConnection(url, user, password)) {
            transaction.setAutoCommit(false);
            try (var s = transaction.prepareStatement("SELECT id FROM vivienda_sprint1 WHERE id=? FOR UPDATE")) {
                s.setObject(1,id); s.executeQuery();
            }
            CompletableFuture<String> future = CompletableFuture.supplyAsync(() -> {
                started.countDown();
                return lock.execute(99991, id, () -> "confirmado");
            });
            assertTrue(started.await(2, TimeUnit.SECONDS));
            assertThrows(TimeoutException.class, () -> future.get(300, TimeUnit.MILLISECONDS));
            transaction.commit();
            assertEquals("confirmado", future.get(5, TimeUnit.SECONDS));
        }
    }
}
