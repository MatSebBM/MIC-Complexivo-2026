package com.condominio.finances.dto;

import com.condominio.finances.domain.enums.ExpenseCategory;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

public record CreateExpenseDTO(
    @NotBlank(message = "La descripción del gasto es obligatoria")
    String description,

    @NotNull(message = "La categoría es obligatoria")
    ExpenseCategory category,

    @NotNull(message = "El monto es obligatorio")
    @DecimalMin(value = "0.01", message = "El monto debe ser mayor a cero")
    BigDecimal amount,

    @NotBlank(message = "El proveedor es obligatorio")
    String supplier,

    String invoiceNumber,

    LocalDate expenseDate,

    String receiptUrl,

    String authorizedBy,

    String paymentMethod,

    Long rubroId
) {
    /** Compatibilidad con clientes del sprint 1 que aún no enviaban rubro. */
    public CreateExpenseDTO(String description, ExpenseCategory category, BigDecimal amount, String supplier,
                            String invoiceNumber, LocalDate expenseDate, String receiptUrl, String authorizedBy,
                            String paymentMethod) {
        this(description, category, amount, supplier, invoiceNumber, expenseDate, receiptUrl, authorizedBy, paymentMethod, null);
    }
}

