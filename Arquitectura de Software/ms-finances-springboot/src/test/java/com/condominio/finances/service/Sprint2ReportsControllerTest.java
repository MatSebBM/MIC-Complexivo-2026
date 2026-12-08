package com.condominio.finances.service;

import com.condominio.finances.controller.Sprint2FinanceController;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class Sprint2ReportsControllerTest {
    @Test
    void reporteEnPantallaYCsvUsanMismosTotales() {
        var service = mock(Sprint2FinanceService.class);
        var auth = mock(ConjuntoAuthorization.class);
        when(auth.verifyActiveUser(eq("Bearer test"), any(String[].class)))
                .thenReturn(new ConjuntoAuthorization.ActiveUser(3, Set.of("TESORERO"), "tesorero"));
        var row = Map.<String,Object>of("codigo", "R01", "nombre", "Cobros", "tipo", "INGRESO", "ingresos", new BigDecimal("150.00"), "egresos", BigDecimal.ZERO);
        when(service.byRubro(3, LocalDate.parse("2026-01-01"), LocalDate.parse("2026-12-31"))).thenReturn(List.of(row));
        var controller = new Sprint2FinanceController(service, auth, new ObjectMapper(), mock(ViviendaWriteLock.class));
        assertEquals(row, controller.rubroSummary("2026-01-01", "2026-12-31", "Bearer test").get(0));
        assertTrue(controller.rubroReport("2026-01-01", "2026-12-31", "Bearer test").getBody().contains("R01,Cobros,INGRESO,150.00,0"));
    }
}
