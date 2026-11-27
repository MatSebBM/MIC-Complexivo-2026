package com.condominio.finances.service;

import com.condominio.finances.controller.Sprint2FinanceController;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class Sprint2HomeAccessTest {
    @Test
    void generacionUsaDiaLimiteConfiguradoYLoAjustaAlMes() throws Exception {
        var auth = mock(ConjuntoAuthorization.class);
        var service = mock(Sprint2FinanceService.class);
        var lock = mock(ViviendaWriteLock.class);
        UUID vivienda = UUID.randomUUID();
        var mapper = new ObjectMapper();
        when(auth.verifyActiveUser(eq("Bearer test"), any(String[].class)))
                .thenReturn(new ConjuntoAuthorization.ActiveUser(1, Set.of("TESORERO"), "tesorero"));
        when(auth.viviendas("Bearer test")).thenReturn(mapper.readTree("[{\"id\":\"" + vivienda + "\",\"activa\":true}]"));
        when(auth.configuracion("Bearer test")).thenReturn(mapper.readTree("[{\"vigente_desde\":\"2026-01-01\",\"datos\":{\"cobro\":{\"dia_limite\":31}}}]"));
        when(lock.executeAll(eq(1), anyCollection(), any())).thenAnswer(invocation -> ((java.util.function.Supplier<?>) invocation.getArgument(2)).get());
        when(service.generateExpensas(eq(1), anyMap(), anyList(), eq("tesorero"))).thenReturn(Map.of("ok", true));
        var controller = new Sprint2FinanceController(service, auth, mapper, lock);
        controller.generateExpensas(Map.of("periodo", "2026-02"), "Bearer test");
        verify(service).generateExpensas(eq(1), argThat(body -> "2026-02-28".equals(body.get("fechaVencimiento"))), anyList(), eq("tesorero"));
    }

    @Test
    void generacionMasivaSeEjecutaDentroDelBloqueoDeTodasLasViviendas() throws Exception {
        var auth = mock(ConjuntoAuthorization.class);
        var service = mock(Sprint2FinanceService.class);
        var lock = mock(ViviendaWriteLock.class);
        UUID primera = UUID.randomUUID(), segunda = UUID.randomUUID();
        when(auth.verifyActiveUser(eq("Bearer test"), any(String[].class)))
                .thenReturn(new ConjuntoAuthorization.ActiveUser(1, Set.of("ADMIN"), "admin"));
        when(auth.viviendas("Bearer test")).thenReturn(new ObjectMapper().readTree("[{\"id\":\"" + primera + "\",\"activa\":true},{\"id\":\"" + segunda + "\",\"activa\":true}]"));
        when(lock.executeAll(eq(1), anyCollection(), any())).thenAnswer(invocation -> {
            java.util.Collection<?> ids = invocation.getArgument(1);
            assertEquals(Set.of(primera, segunda), Set.copyOf(ids));
            java.util.function.Supplier<?> operation = invocation.getArgument(2);
            return operation.get();
        });
        when(service.generateExpensas(eq(1), anyMap(), anyList(), eq("admin"))).thenReturn(Map.of("generadas", 2));
        var controller = new Sprint2FinanceController(service, auth, new ObjectMapper(), lock);
        assertEquals(2, controller.generateExpensas(Map.of("periodo", "2026-11", "fechaVencimiento", "2026-11-10"), "Bearer test").get("generadas"));
        verify(lock).executeAll(eq(1), anyCollection(), any());
    }

    @Test
    void impideAcuerdoORestriccionSobreViviendaAjena() {
        var auth = mock(ConjuntoAuthorization.class);
        var service = mock(Sprint2FinanceService.class);
        var vivienda = UUID.randomUUID();
        when(auth.verifyActiveUser(eq("Bearer test"), any(String[].class)))
                .thenReturn(new ConjuntoAuthorization.ActiveUser(1, Set.of("ADMIN"), "admin"));
        when(auth.verifyFinancialHome("Bearer test", vivienda))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND));
        var controller = new Sprint2FinanceController(service, auth, new ObjectMapper(), mock(ViviendaWriteLock.class));
        var body = Map.<String, Object>of("viviendaId", vivienda.toString());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> controller.restriction(body, "Bearer test")).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> controller.agreement(body, "Bearer test")).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> controller.agreements(vivienda, "Bearer test")).getStatusCode().value());
        verifyNoInteractions(service);
    }
}
