package com.condominio.finances.dto;

import jakarta.validation.constraints.NotBlank;

public record ExpenseApprovalDTO(@NotBlank(message = "El comentario es obligatorio") String comment) {}
