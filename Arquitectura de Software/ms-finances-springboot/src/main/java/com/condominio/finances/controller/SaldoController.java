package com.condominio.finances.controller;

import com.condominio.finances.domain.enums.PaymentStatus;
import com.condominio.finances.domain.enums.ObligationStatus;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import com.condominio.finances.service.ConjuntoAuthorization;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/deudas/viviendas")
public class SaldoController {
    private final ConjuntoAuthorization authorization;
    private final AlicuotaObligationRepository obligations;
    private final PaymentProofRepository payments;

    public SaldoController(ConjuntoAuthorization authorization, AlicuotaObligationRepository obligations,
                           PaymentProofRepository payments) {
        this.authorization = authorization;
        this.obligations = obligations;
        this.payments = payments;
    }

    @GetMapping("/{viviendaId}/saldo")
    @Transactional(readOnly = true)
    public Map<String, Boolean> saldo(@PathVariable UUID viviendaId,
                                      @RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = authorization.verify(token, viviendaId);
        // Un registro heredado sin ámbito podría corresponder a esta vivienda.
        if (obligations.existsByConjuntoIdIsNullOrViviendaIdIsNull()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Existen obligaciones sin conjunto o vivienda verificados");
        }
        boolean pendiente = obligations.findByConjuntoIdAndViviendaId(conjuntoId, viviendaId).stream().anyMatch(obligation -> {
            if (obligation.getStatus() == ObligationStatus.ANULADO) {
                return false;
            }
            // La mora puede incrementar obligaciones pendientes. Exigir además un estado
            // liquidado evita que la deuda aumente tras una comprobación de saldo cero.
            if (obligation.getStatus() != ObligationStatus.PAGADO) {
                return true;
            }
            BigDecimal pagado = payments.findByAlicuotaIdOrderByCreatedAtDesc(obligation.getId()).stream()
                    .filter(payment -> payment.getStatus() == PaymentStatus.APROBADO)
                    .map(payment -> payment.getAmount()).reduce(BigDecimal.ZERO, BigDecimal::add);
            return pagado.compareTo(obligation.getTotalAmount()) < 0;
        });
        return Map.of("saldo_pendiente", pendiente);
    }
}
