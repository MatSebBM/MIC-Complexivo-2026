package com.condominio.finances.service;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PaymentMethodTest {
    @Test
    void rechazaEfectivoDesdeQuinientosYBancoVacioAntesDeEscribir() {
        var jdbc = mock(JdbcTemplate.class);
        var service = new Sprint2FinanceService(jdbc, mock(ReceiptNumbers.class));
        var vivienda = UUID.randomUUID();

        for (String monto : new String[]{"500.00", "500.01"}) {
            Map<String, Object> pago = Map.of("viviendaId", vivienda, "monto", monto, "formaPago", "EFECTIVO");
            assertEquals(400, assertThrows(ResponseStatusException.class,
                () -> service.registerPayment(1, pago)).getStatusCode().value());
            assertEquals(400, assertThrows(ResponseStatusException.class,
                () -> service.createAdvance(1, pago)).getStatusCode().value());
        }

        for (String tipo : new String[]{"TRANSFERENCIA", "DEPOSITO", "CHEQUE"}) {
            Map<String, Object> pago = Map.of("viviendaId", vivienda, "monto", "500.00", "formaPago", tipo, "banco", " ");
            assertEquals(400, assertThrows(ResponseStatusException.class,
                () -> service.registerPayment(1, pago)).getStatusCode().value());
            assertEquals(400, assertThrows(ResponseStatusException.class,
                () -> service.createAdvance(1, pago)).getStatusCode().value());
        }
        verifyNoInteractions(jdbc);
    }
}
