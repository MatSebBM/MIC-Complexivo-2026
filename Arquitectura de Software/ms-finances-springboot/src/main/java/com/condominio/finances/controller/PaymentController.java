package com.condominio.finances.controller;

import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.dto.ReviewPaymentDTO;
import com.condominio.finances.dto.SubmitPaymentDTO;
import com.condominio.finances.service.FinancesService;
import com.condominio.finances.service.ConjuntoAuthorization;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/payments")
@CrossOrigin(origins = "*")
public class PaymentController {

    private final FinancesService financesService;
    private final ConjuntoAuthorization authorization;

    public PaymentController(FinancesService financesService, ConjuntoAuthorization authorization) {
        this.financesService = financesService;
        this.authorization = authorization;
    }

    @GetMapping
    public ResponseEntity<List<PaymentProof>> getAllPayments(@RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId();
        return ResponseEntity.ok(financesService.getAllPayments(conjuntoId));
    }

    @GetMapping("/pending")
    public ResponseEntity<List<PaymentProof>> getPendingPayments(@RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId();
        return ResponseEntity.ok(financesService.getPendingPayments(conjuntoId));
    }

    @GetMapping("/resident/{residentId}")
    public ResponseEntity<List<PaymentProof>> getPaymentsByResident(@PathVariable Long residentId, @RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId();
        return ResponseEntity.ok(financesService.getPaymentsByResident(residentId, conjuntoId));
    }

    @PostMapping
    public ResponseEntity<PaymentProof> submitPayment(@Valid @RequestBody SubmitPaymentDTO dto,
            @RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId();
        PaymentProof submitted = financesService.submitPayment(dto, conjuntoId);
        return ResponseEntity.status(HttpStatus.CREATED).body(submitted);
    }

    @PostMapping("/{id}/review")
    public ResponseEntity<PaymentProof> reviewPayment(@PathVariable Long id, @Valid @RequestBody ReviewPaymentDTO dto,
            @RequestHeader(value = "Authorization", required = false) String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO");
        var verifiedDto = new ReviewPaymentDTO(dto.approved(), dto.rejectionReason(), actor.username());
        PaymentProof reviewed = financesService.reviewPayment(id, verifiedDto, actor.conjuntoId(), authorization.configuracion(token));
        return ResponseEntity.ok(reviewed);
    }
}

