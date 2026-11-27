package com.condominio.finances.service;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.PaymentStatus;
import com.condominio.finances.domain.enums.ObligationStatus;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.ExpenseRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import com.condominio.finances.service.impl.FinancesServiceImpl;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class LateFeeTest {
    @Test
    void utilizaVersionDelPeriodoYLimitaAlConjunto() throws Exception {
        var repo = mock(AlicuotaObligationRepository.class);
        var service = new FinancesServiceImpl(repo, mock(PaymentProofRepository.class), mock(ExpenseRepository.class), mock(ReceiptNumbers.class));
        var debt = new AlicuotaObligation();
        debt.setId(4L); debt.setConjuntoId(7); debt.setPeriod(YearMonth.now().minusMonths(1).toString());
        debt.setDueDate(LocalDate.now().minusDays(1)); debt.setBaseAmount(new BigDecimal("50.00")); debt.setStatus(ObligationStatus.PENDIENTE);
        when(repo.findByConjuntoIdAndDueDateBeforeAndStatus(eq(7), any(), eq(ObligationStatus.PENDIENTE))).thenReturn(List.of(debt));
        when(repo.findForUpdate(4L)).thenReturn(Optional.of(debt));
        var versions = new ObjectMapper().readTree("[{\"vigente_desde\":\"2100-01-01\",\"datos\":{\"cobro\":{\"tipo_mora\":\"PORCENTAJE\",\"valor_mora\":\"80\"}}},{\"vigente_desde\":\"2000-01-01\",\"datos\":{\"cobro\":{\"tipo_mora\":\"PORCENTAJE\",\"valor_mora\":\"30\"}}}]");
        assertEquals(1, service.applyLateFees(7, versions));
        assertEquals(0, debt.getLateFee().compareTo(new BigDecimal("15.00")));
        assertEquals(0, debt.getTotalAmount().compareTo(new BigDecimal("65.00")));
        assertEquals(ObligationStatus.VENCIDO, debt.getStatus());
        verify(repo).findByConjuntoIdAndDueDateBeforeAndStatus(eq(7), any(), eq(ObligationStatus.PENDIENTE));
    }

    @Test
    void interesSimpleAnualUsaDiasVencidosYSoloSaldoPendiente() throws Exception {
        var repo = mock(AlicuotaObligationRepository.class);
        var payments = mock(PaymentProofRepository.class);
        var service = new FinancesServiceImpl(repo, payments, mock(ExpenseRepository.class), mock(ReceiptNumbers.class));
        var debt = new AlicuotaObligation();
        debt.setId(5L); debt.setPeriod(YearMonth.now().minusMonths(1).toString());
        debt.setDueDate(LocalDate.now().minusDays(30)); debt.setStatus(ObligationStatus.PENDIENTE);
        debt.setBaseAmount(new BigDecimal("1000.00"));
        var paid = new PaymentProof(); paid.setAmount(new BigDecimal("200.00")); paid.setStatus(PaymentStatus.APROBADO);
        paid.setReviewedAt(LocalDate.now().minusDays(30).atStartOfDay());
        when(payments.findByAlicuotaIdOrderByCreatedAtDesc(5L)).thenReturn(List.of(paid));
        when(repo.findByConjuntoIdAndDueDateBeforeAndStatus(eq(7), any(), eq(ObligationStatus.PENDIENTE))).thenReturn(List.of(debt));
        when(repo.findForUpdate(5L)).thenReturn(Optional.of(debt));
        var versions = new ObjectMapper().readTree("[{\"vigente_desde\":\"2000-01-01\",\"datos\":{\"cobro\":{\"tipo_mora\":\"INTERES\",\"valor_mora\":\"36.5\"}}}]");
        assertEquals(1, service.applyLateFees(7, versions));
        assertEquals(0, debt.getLateFee().compareTo(new BigDecimal("24.00")));
        debt.setDueDate(LocalDate.now().minusDays(40));
        assertEquals(1, service.applyLateFees(7, versions));
        assertEquals(0, debt.getLateFee().compareTo(new BigDecimal("34.00")));
    }
}
