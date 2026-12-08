package com.condominio.finances.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

public record SubmitPaymentDTO(
    @NotNull(message = "El alicuotaId es obligatorio")
    Long alicuotaId,

    Long residentId,
    String residentName,

    @NotNull(message = "El monto es obligatorio")
    @DecimalMin(value = "0.01", message = "El monto debe ser mayor a cero")
    BigDecimal amount,

    @NotBlank(message = "El número de comprobante o referencia es obligatorio")
    String referenceNumber,

    @NotBlank(message = "El nombre del banco es obligatorio")
    String bankName,

    String proofFileUrl,

    LocalDate paymentDate,

    String paymentMethod,
    String concept
) {
    public SubmitPaymentDTO(Long alicuotaId, Long residentId, String residentName, BigDecimal amount,
                            String referenceNumber, String bankName, String proofFileUrl, LocalDate paymentDate) {
        this(alicuotaId, residentId, residentName, amount, referenceNumber, bankName, proofFileUrl, paymentDate, "TRANSFERENCIA", null);
    }
}

