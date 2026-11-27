package com.condominio.finances.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record CreateAlicuotaDTO(
    @NotNull(message = "La vivienda del catastro es obligatoria")
    UUID viviendaId,
    @NotNull(message = "El unitId es obligatorio")
    Long unitId,

    @NotBlank(message = "El código de unidad es obligatorio")
    String unitCode,

    Long residentId,
    String residentName,

    @NotBlank(message = "El periodo es obligatorio (ej. 2026-11)")
    String period,

    String type, // ORDINARIA, EXTRAORDINARIA

    LocalDate issueDate,

    @NotNull(message = "La fecha de vencimiento es obligatoria")
    LocalDate dueDate,

    @NotNull(message = "El monto base es obligatorio")
    @DecimalMin(value = "0.01", message = "El monto debe ser mayor a cero")
    BigDecimal baseAmount
) {}

