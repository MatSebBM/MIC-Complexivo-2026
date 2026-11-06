package com.condominio.finances.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record ReviewPaymentDTO(
    @NotNull(message = "El campo approved es obligatorio")
    Boolean approved,

    String rejectionReason,

    @NotBlank(message = "El nombre o usuario del revisor es obligatorio")
    String reviewerName
) {}

