package com.condominio.finances.dto;

import jakarta.validation.constraints.NotBlank;

public record ExpenseSignatureDTO(@NotBlank(message = "El firmante es obligatorio") String signer) {}
