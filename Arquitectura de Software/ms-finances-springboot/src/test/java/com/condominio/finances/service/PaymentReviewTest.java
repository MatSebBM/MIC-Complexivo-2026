package com.condominio.finances.service;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.ObligationStatus;
import com.condominio.finances.domain.enums.PaymentStatus;
import com.condominio.finances.dto.ReviewPaymentDTO;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.ExpenseRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import com.condominio.finances.service.impl.FinancesServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.time.LocalDate;
import java.time.YearMonth;
import com.fasterxml.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PaymentReviewTest {
    private final AlicuotaObligationRepository obligations = mock(AlicuotaObligationRepository.class);
    private final PaymentProofRepository payments = mock(PaymentProofRepository.class);
    private final ReceiptNumbers receiptNumbers = mock(ReceiptNumbers.class);
    private final FinancesServiceImpl service = new FinancesServiceImpl(obligations, payments, mock(ExpenseRepository.class), receiptNumbers);
    private final AlicuotaObligation obligation = new AlicuotaObligation();
    private final PaymentProof proof = new PaymentProof();
    private final ReviewPaymentDTO approve = new ReviewPaymentDTO(true, null, "admin");
    private final com.fasterxml.jackson.databind.JsonNode versions = new ObjectMapper().createArrayNode();

    @BeforeEach
    void setup() {
        obligation.setId(1L);
        obligation.setConjuntoId(7);
        obligation.setDueDate(LocalDate.now().plusDays(1));
        obligation.setTotalAmount(new BigDecimal("100.00"));
        obligation.setStatus(ObligationStatus.PENDIENTE);
        proof.setId(2L);
        proof.setAlicuota(obligation);
        proof.setAmount(new BigDecimal("40.00"));
        proof.setStatus(PaymentStatus.PENDIENTE_VALIDACION);
        when(payments.findForUpdate(2L)).thenReturn(Optional.of(proof));
        when(obligations.findForUpdate(1L)).thenReturn(Optional.of(obligation));
        when(payments.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(receiptNumbers.next(eq(7), any(), any())).thenReturn("REC-0000000001");
    }

    @Test
    void abonoParcialNoLiquidaObligacion() {
        when(payments.findByAlicuotaIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(proof));
        service.reviewPayment(2L, approve, 7, versions);
        assertEquals(PaymentStatus.APROBADO, proof.getStatus());
        assertEquals(ObligationStatus.PENDIENTE, obligation.getStatus());
    }

    @Test
    void totalDeAbonosLiquidaObligacion() {
        PaymentProof previous = new PaymentProof();
        previous.setStatus(PaymentStatus.APROBADO);
        previous.setAmount(new BigDecimal("60.00"));
        when(payments.findByAlicuotaIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(previous, proof));
        service.reviewPayment(2L, approve, 7, versions);
        assertEquals(ObligationStatus.PAGADO, obligation.getStatus());
    }

    @Test
    void rechazaSobrepagoYRevisionDuplicada() {
        PaymentProof previous = new PaymentProof();
        previous.setStatus(PaymentStatus.APROBADO);
        previous.setAmount(new BigDecimal("70.00"));
        when(payments.findByAlicuotaIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(previous, proof));
        assertThrows(IllegalArgumentException.class, () -> service.reviewPayment(2L, approve, 7, versions));
        assertEquals(PaymentStatus.PENDIENTE_VALIDACION, proof.getStatus());
        proof.setStatus(PaymentStatus.APROBADO);
        assertThrows(IllegalArgumentException.class, () -> service.reviewPayment(2L, approve, 7, versions));
    }

    @Test
    void resumenReflejaAbonoParcialYSaldo() {
        proof.setStatus(PaymentStatus.APROBADO);
        when(obligations.findAll()).thenReturn(List.of(obligation));
        when(payments.findByAlicuotaIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(proof));
        var summary = service.getFinancialSummary();
        assertEquals(0, summary.totalCollected().compareTo(new BigDecimal("40.00")));
        assertEquals(0, summary.totalPending().compareTo(new BigDecimal("60.00")));
    }

    @Test
    void recalculaInteresAntesDeAprobarPagoFinal() throws Exception {
        obligation.setBaseAmount(new BigDecimal("1000.00"));
        obligation.setTotalAmount(new BigDecimal("1000.00"));
        obligation.setDueDate(LocalDate.now().minusDays(30));
        obligation.setPeriod(YearMonth.now().minusMonths(1).toString());
        proof.setAmount(new BigDecimal("1030.00"));
        when(payments.findByAlicuotaIdOrderByCreatedAtDesc(1L)).thenReturn(List.of(proof));
        var interest = new ObjectMapper().readTree("[{\"vigente_desde\":\"2000-01-01\",\"datos\":{\"cobro\":{\"tipo_mora\":\"INTERES\",\"valor_mora\":\"36.5\"}}}]");
        service.reviewPayment(2L, approve, 7, interest);
        assertEquals(0, obligation.getLateFee().compareTo(new BigDecimal("30.00")));
        assertEquals(ObligationStatus.PAGADO, obligation.getStatus());
    }

    @Test
    void noPermiteRevisarComprobanteDeOtroConjunto() {
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.reviewPayment(2L, approve, 8, versions));
        assertEquals(PaymentStatus.PENDIENTE_VALIDACION, proof.getStatus());
    }
}
