package com.condominio.finances.service;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.dto.*;

import java.util.List;
import com.fasterxml.jackson.databind.JsonNode;

public interface FinancesService {
    // Alicuotas
    List<AlicuotaObligation> getAllAlicuotas();
    AlicuotaObligation getAlicuotaById(Long id);
    List<AlicuotaObligation> getAlicuotasByUnit(Long unitId);
    List<AlicuotaObligation> getAlicuotasByResident(Long residentId);
    AlicuotaObligation createAlicuota(CreateAlicuotaDTO dto, int conjuntoId);
    int applyLateFees(int conjuntoId, JsonNode versiones);

    // Pagos y Comprobantes
    List<PaymentProof> getAllPayments();
    List<PaymentProof> getPendingPayments();
    List<PaymentProof> getPaymentsByResident(Long residentId);
    PaymentProof submitPayment(SubmitPaymentDTO dto);
    PaymentProof reviewPayment(Long id, ReviewPaymentDTO dto, int conjuntoId, JsonNode versiones);

    // Egresos
    List<Expense> getAllExpenses();
    Expense createExpense(CreateExpenseDTO dto, int conjuntoId);

    // Resumen General
    FinancialSummaryDTO getFinancialSummary();
}

