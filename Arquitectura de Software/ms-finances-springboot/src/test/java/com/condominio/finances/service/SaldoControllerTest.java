package com.condominio.finances.service;

import com.condominio.finances.controller.SaldoController;
import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.PaymentStatus;
import com.condominio.finances.domain.enums.ObligationStatus;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.time.LocalDate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SaldoControllerTest {
    private final ConjuntoAuthorization authorization = mock(ConjuntoAuthorization.class);
    private final AlicuotaObligationRepository obligations = mock(AlicuotaObligationRepository.class);
    private final PaymentProofRepository payments = mock(PaymentProofRepository.class);
    private final SaldoController controller = new SaldoController(authorization, obligations, payments);
    private final UUID vivienda = UUID.randomUUID();

    @Test
    void rechazaSaldosSiExistenRegistrosHeredadosSinIdentificar() {
        when(authorization.verify("Bearer token", vivienda)).thenReturn(10);
        when(obligations.existsByConjuntoIdIsNullOrViviendaIdIsNull()).thenReturn(true);
        assertEquals(503, assertThrows(ResponseStatusException.class,
                () -> controller.saldo(vivienda, "Bearer token")).getStatusCode().value());
        verify(obligations, never()).findByConjuntoIdAndViviendaId(anyInt(), any());
    }

    @Test
    void calculaSaldoPorAbonosAprobadosYConjuntoAutenticado() {
        when(authorization.verify("Bearer token", vivienda)).thenReturn(10);
        AlicuotaObligation debt = new AlicuotaObligation();
        debt.setId(42L);
        debt.setTotalAmount(new BigDecimal("100.00"));
        debt.setDueDate(LocalDate.now().plusDays(1));
        when(obligations.findByConjuntoIdAndViviendaId(10, vivienda)).thenReturn(List.of(debt));
        PaymentProof payment = new PaymentProof();
        payment.setStatus(PaymentStatus.APROBADO);
        payment.setAmount(new BigDecimal("40.00"));
        when(payments.findByAlicuotaIdOrderByCreatedAtDesc(42L)).thenReturn(List.of(payment));
        assertTrue(controller.saldo(vivienda, "Bearer token").get("saldo_pendiente"));
        payment.setAmount(new BigDecimal("100.00"));
        debt.setStatus(ObligationStatus.PAGADO);
        assertFalse(controller.saldo(vivienda, "Bearer token").get("saldo_pendiente"));
        verify(obligations, times(2)).findByConjuntoIdAndViviendaId(10, vivienda);
    }

    @Test
    void rechazaConsultaSiNoPuedeVerificarseSesion() {
        when(authorization.verify(null, vivienda)).thenThrow(new ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED));
        assertThrows(ResponseStatusException.class, () -> controller.saldo(vivienda, null));
        verifyNoInteractions(obligations, payments);
    }
}
