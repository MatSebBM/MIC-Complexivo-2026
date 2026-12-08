package com.condominio.finances.service;

import com.condominio.finances.controller.AlicuotaController;
import com.condominio.finances.controller.FinancesSummaryController;
import com.condominio.finances.controller.PaymentController;
import com.condominio.finances.dto.ReviewPaymentDTO;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class LegacyFinancialRolesTest {
    @Test
    void revisionUsaUsuarioAutenticadoYRolFinanciero() {
        var auth = mock(ConjuntoAuthorization.class);
        var service = mock(FinancesService.class);
        when(auth.verifyActiveUser(eq("Bearer test"), any(String[].class)))
                .thenReturn(new ConjuntoAuthorization.ActiveUser(1, java.util.Set.of("TESORERO"), "tesorero-real"));
        var controller = new PaymentController(service, auth);
        controller.reviewPayment(12L, new ReviewPaymentDTO(true, null, "nombre-falso"), "Bearer test");
        verify(service).reviewPayment(eq(12L), argThat(dto -> dto.reviewerName().equals("tesorero-real")), eq(1), any());
    }
    @Test
    void secretarioNoConsultaCarteraPorRutasAntiguas() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/auth/me", exchange -> {
            var body = "{\"activeConjunto\":{\"id\":1},\"roles\":[\"SECRETARIO\"]}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length); exchange.getResponseBody().write(body); exchange.close();
        });
        server.start();
        try {
            var url = "http://127.0.0.1:" + server.getAddress().getPort();
            var auth = new ConjuntoAuthorization(url, url);
            var service = mock(FinancesService.class);
            var units = new AlicuotaController(service, auth, mock(ViviendaWriteLock.class));
            var payments = new PaymentController(service, auth);
            var summary = new FinancesSummaryController(service, auth);
            assertEquals(403, assertThrows(ResponseStatusException.class, () -> units.getAllAlicuotas("Bearer test")).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class, () -> units.getAlicuotaById(1L, "Bearer test")).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class, () -> units.getByUnit(1L, "Bearer test")).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class, () -> units.getByResident(1L, "Bearer test")).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class, () -> payments.getAllPayments("Bearer test")).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class, () -> payments.getPendingPayments("Bearer test")).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class, () -> payments.getPaymentsByResident(1L, "Bearer test")).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class, () -> summary.getSummary("Bearer test")).getStatusCode().value());
            verifyNoInteractions(service);
        } finally { server.stop(0); }
    }
}
