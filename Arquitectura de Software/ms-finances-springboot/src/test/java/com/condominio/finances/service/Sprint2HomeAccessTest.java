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
    void impideAcuerdoORestriccionSobreViviendaAjena() {
        var auth = mock(ConjuntoAuthorization.class);
        var service = mock(Sprint2FinanceService.class);
        var vivienda = UUID.randomUUID();
        when(auth.verifyActiveUser(eq("Bearer test"), any(String[].class)))
                .thenReturn(new ConjuntoAuthorization.ActiveUser(1, Set.of("ADMIN"), "admin"));
        when(auth.verifyFinancialHome("Bearer test", vivienda))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND));
        var controller = new Sprint2FinanceController(service, auth, new ObjectMapper());
        var body = Map.<String, Object>of("viviendaId", vivienda.toString());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> controller.restriction(body, "Bearer test")).getStatusCode().value());
        assertEquals(404, assertThrows(ResponseStatusException.class, () -> controller.agreement(body, "Bearer test")).getStatusCode().value());
        verifyNoInteractions(service);
    }
}
