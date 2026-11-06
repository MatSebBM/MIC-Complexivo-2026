package com.condominio.finances.dto;

import java.math.BigDecimal;

public record FinancialSummaryDTO(
    BigDecimal totalCollected,
    BigDecimal totalPending,
    BigDecimal totalOverdue,
    BigDecimal totalExpenses,
    BigDecimal reserveFundBalance,
    long pendingValidationCount
) {}

