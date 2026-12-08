package com.condominio.finances.service;

import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.domain.enums.ExpenseApprovalStatus;
import com.condominio.finances.domain.enums.ExpenseCategory;
import com.condominio.finances.dto.CreateExpenseDTO;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.ExpenseRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import com.condominio.finances.service.impl.FinancesServiceImpl;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ExpenseApprovalTest {
    private final ExpenseRepository expenses = mock(ExpenseRepository.class);
    private final ReceiptNumbers numbers = mock(ReceiptNumbers.class);
    private final FinancesServiceImpl service = new FinancesServiceImpl(
            mock(AlicuotaObligationRepository.class), mock(PaymentProofRepository.class), expenses, numbers);
    private final com.fasterxml.jackson.databind.JsonNode config = read("""
        [{"vigente_desde":"2000-01-01","datos":{
          "cargos":[{"nombre":"Presidente","limite_gasto":100,"unidad_limite":"ALICUOTAS"},
                     {"nombre":"Tesorero","limite_gasto":500,"unidad_limite":"ALICUOTAS"}],
          "numero_inicial_egreso":10,"numero_inicial_cheque":20}}]
        """);

    @Test
    void registraNumeroYExigeCargoYFirmasConjuntas() {
        when(numbers.next(eq(7), any(), any(), eq("EGRESO"), eq("numero_inicial_egreso"), eq("EGR-")))
                .thenReturn("EGR-0000000010");
        when(numbers.next(eq(7), any(), any(), eq("CHEQUE"), eq("numero_inicial_cheque"), eq("CHQ-")))
                .thenReturn("CHQ-0000000020");
        when(expenses.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        var dto = new CreateExpenseDTO("Limpieza", ExpenseCategory.LIMPIEZA, new BigDecimal("80"), "Proveedor", "F-1", null, null, null, "CHEQUE");
        Expense expense = service.createExpense(dto, 7, config, "PRESIDENTE", "presidente");

        assertEquals("Presidente", expense.getRequiredApprovalRole());
        assertEquals("EGR-0000000010", expense.getExpenseNumber());
        assertEquals("CHQ-0000000020", expense.getCheckNumber());
        when(expenses.findForUpdate(1L, 7)).thenReturn(Optional.of(expense));
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> service.approveExpense(1L, 7, "TESORERO", "tesorero", "no corresponde", config));
        service.approveExpense(1L, 7, "PRESIDENTE", "presidente", "aprobado", config);
        service.signExpense(1L, 7, "PRESIDENTE", "presidente");
        assertEquals(ExpenseApprovalStatus.PENDIENTE, expense.getApprovalStatus());
        service.signExpense(1L, 7, "TESORERO", "tesorero");
        assertEquals(ExpenseApprovalStatus.APROBADO, expense.getApprovalStatus());
    }

    @Test
    void apruebaDespuesDeAmbasFirmasYExcluyePendientesDelResumen() {
        Expense expense = new Expense();
        expense.setAmount(new BigDecimal("50"));
        expense.setRequiredApprovalRole("Presidente");
        when(expenses.findForUpdate(2L, 7)).thenReturn(Optional.of(expense));
        when(expenses.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(expenses.findByConjuntoIdOrderByExpenseDateDesc(7)).thenReturn(java.util.List.of(expense));
        service.signExpense(2L, 7, "PRESIDENTE", "presidente");
        service.signExpense(2L, 7, "TESORERO", "tesorero");
        assertEquals(0, service.getFinancialSummary(7).totalExpenses().compareTo(BigDecimal.ZERO));
        service.approveExpense(2L, 7, "PRESIDENTE", "presidente", "aprobado", config);
        assertEquals(ExpenseApprovalStatus.APROBADO, expense.getApprovalStatus());
        assertEquals(0, service.getFinancialSummary(7).totalExpenses().compareTo(new BigDecimal("50")));
    }

    private static com.fasterxml.jackson.databind.JsonNode read(String value) {
        try { return new ObjectMapper().readTree(value); }
        catch (Exception ex) { throw new AssertionError(ex); }
    }
}
