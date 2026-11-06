package com.condominio.finances.controller;

import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.dto.ReviewPaymentDTO;
import com.condominio.finances.dto.SubmitPaymentDTO;
import com.condominio.finances.service.FinancesService;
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

    public PaymentController(FinancesService financesService) {
        this.financesService = financesService;
    }

    @GetMapping
    public ResponseEntity<List<PaymentProof>> getAllPayments() {
        return ResponseEntity.ok(financesService.getAllPayments());
    }

    @GetMapping("/pending")
    public ResponseEntity<List<PaymentProof>> getPendingPayments() {
        return ResponseEntity.ok(financesService.getPendingPayments());
    }

    @GetMapping("/resident/{residentId}")
    public ResponseEntity<List<PaymentProof>> getPaymentsByResident(@PathVariable Long residentId) {
        return ResponseEntity.ok(financesService.getPaymentsByResident(residentId));
    }

    @PostMapping
    public ResponseEntity<PaymentProof> submitPayment(@Valid @RequestBody SubmitPaymentDTO dto) {
        PaymentProof submitted = financesService.submitPayment(dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(submitted);
    }

    @PostMapping("/{id}/review")
    public ResponseEntity<PaymentProof> reviewPayment(@PathVariable Long id, @Valid @RequestBody ReviewPaymentDTO dto) {
        PaymentProof reviewed = financesService.reviewPayment(id, dto);
        return ResponseEntity.ok(reviewed);
    }
}

