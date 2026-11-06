package com.condominio.finances.service.impl;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.ObligationStatus;
import com.condominio.finances.domain.enums.PaymentStatus;
import com.condominio.finances.dto.*;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.ExpenseRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import com.condominio.finances.service.FinancesService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class FinancesServiceImpl implements FinancesService {

    private final AlicuotaObligationRepository alicuotaRepo;
    private final PaymentProofRepository paymentRepo;
    private final ExpenseRepository expenseRepo;

    @Value("${app.mora-rate-percentage:20.0}")
    private double moraRatePercentage;

    public FinancesServiceImpl(AlicuotaObligationRepository alicuotaRepo,
                               PaymentProofRepository paymentRepo,
                               ExpenseRepository expenseRepo) {
        this.alicuotaRepo = alicuotaRepo;
        this.paymentRepo = paymentRepo;
        this.expenseRepo = expenseRepo;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AlicuotaObligation> getAllAlicuotas() {
        return alicuotaRepo.findAll();
    }

    @Override
    @Transactional(readOnly = true)
    public AlicuotaObligation getAlicuotaById(Long id) {
        return alicuotaRepo.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Obligación de alícuota no encontrada con ID: " + id));
    }

    @Override
    @Transactional(readOnly = true)
    public List<AlicuotaObligation> getAlicuotasByUnit(Long unitId) {
        return alicuotaRepo.findByUnitIdOrderByDueDateDesc(unitId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AlicuotaObligation> getAlicuotasByResident(Long residentId) {
        return alicuotaRepo.findByResidentIdOrderByDueDateDesc(residentId);
    }

    @Override
    public AlicuotaObligation createAlicuota(CreateAlicuotaDTO dto) {
        LocalDate issueDate = dto.issueDate() != null ? dto.issueDate() : LocalDate.now();
        String type = dto.type() != null ? dto.type() : "ORDINARIA";

        AlicuotaObligation obligation = new AlicuotaObligation(
                dto.unitId(),
                dto.unitCode(),
                dto.residentId(),
                dto.residentName(),
                dto.period(),
                type,
                issueDate,
                dto.dueDate(),
                dto.baseAmount()
        );

        return alicuotaRepo.save(obligation);
    }

    @Override
    public int applyLateFees() {
        LocalDate today = LocalDate.now();
        List<AlicuotaObligation> overduePending = alicuotaRepo.findByDueDateBeforeAndStatus(today, ObligationStatus.PENDIENTE);
        BigDecimal rate = BigDecimal.valueOf(moraRatePercentage).divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);

        for (AlicuotaObligation obligation : overduePending) {
            BigDecimal lateFee = obligation.getBaseAmount().multiply(rate).setScale(2, RoundingMode.HALF_UP);
            obligation.setLateFee(lateFee);
            obligation.setTotalAmount(obligation.getBaseAmount().add(lateFee));
            obligation.setStatus(ObligationStatus.VENCIDO);
            alicuotaRepo.save(obligation);
        }
        return overduePending.size();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentProof> getAllPayments() {
        return paymentRepo.findAll();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentProof> getPendingPayments() {
        return paymentRepo.findByStatusOrderByCreatedAtDesc(PaymentStatus.PENDIENTE_VALIDACION);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentProof> getPaymentsByResident(Long residentId) {
        return paymentRepo.findByResidentIdOrderByPaymentDateDesc(residentId);
    }

    @Override
    public PaymentProof submitPayment(SubmitPaymentDTO dto) {
        AlicuotaObligation alicuota = getAlicuotaById(dto.alicuotaId());
        LocalDate paymentDate = dto.paymentDate() != null ? dto.paymentDate() : LocalDate.now();

        PaymentProof proof = new PaymentProof(
                alicuota,
                dto.residentId() != null ? dto.residentId() : alicuota.getResidentId(),
                dto.residentName() != null ? dto.residentName() : alicuota.getResidentName(),
                dto.amount(),
                dto.referenceNumber(),
                dto.bankName(),
                dto.proofFileUrl(),
                paymentDate
        );

        return paymentRepo.save(proof);
    }

    @Override
    public PaymentProof reviewPayment(Long id, ReviewPaymentDTO dto) {
        PaymentProof proof = paymentRepo.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Comprobante no encontrado con ID: " + id));

        proof.setReviewedBy(dto.reviewerName());
        proof.setReviewedAt(LocalDateTime.now());

        if (Boolean.TRUE.equals(dto.approved())) {
            proof.setStatus(PaymentStatus.APROBADO);
            proof.setRejectionReason(null);
            proof.setOfficialReceiptNumber("REC-" + LocalDate.now().getYear() + "-" + String.format("%05d", proof.getId()));

            // Actualizar estado de la obligación asociada
            AlicuotaObligation alicuota = proof.getAlicuota();
            alicuota.setStatus(ObligationStatus.PAGADO);
            alicuotaRepo.save(alicuota);
        } else {
            proof.setStatus(PaymentStatus.RECHAZADO);
            proof.setRejectionReason(dto.rejectionReason() != null ? dto.rejectionReason() : "Comprobante rechazado por administración");
        }

        return paymentRepo.save(proof);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Expense> getAllExpenses() {
        return expenseRepo.findAll();
    }

    @Override
    public Expense createExpense(CreateExpenseDTO dto) {
        LocalDate expenseDate = dto.expenseDate() != null ? dto.expenseDate() : LocalDate.now();
        Expense expense = new Expense(
                dto.description(),
                dto.category(),
                dto.amount(),
                dto.supplier(),
                dto.invoiceNumber(),
                expenseDate,
                dto.receiptUrl(),
                dto.authorizedBy()
        );
        return expenseRepo.save(expense);
    }

    @Override
    @Transactional(readOnly = true)
    public FinancialSummaryDTO getFinancialSummary() {
        List<AlicuotaObligation> allAlicuotas = alicuotaRepo.findAll();
        List<Expense> allExpenses = expenseRepo.findAll();
        List<PaymentProof> pendingPayments = paymentRepo.findByStatusOrderByCreatedAtDesc(PaymentStatus.PENDIENTE_VALIDACION);

        BigDecimal totalCollected = BigDecimal.ZERO;
        BigDecimal totalPending = BigDecimal.ZERO;
        BigDecimal totalOverdue = BigDecimal.ZERO;

        for (AlicuotaObligation a : allAlicuotas) {
            if (a.getStatus() == ObligationStatus.PAGADO) {
                totalCollected = totalCollected.add(a.getTotalAmount());
            } else if (a.getStatus() == ObligationStatus.PENDIENTE) {
                totalPending = totalPending.add(a.getTotalAmount());
            } else if (a.getStatus() == ObligationStatus.VENCIDO) {
                totalOverdue = totalOverdue.add(a.getTotalAmount());
            }
        }

        BigDecimal totalExpenses = BigDecimal.ZERO;
        for (Expense e : allExpenses) {
            totalExpenses = totalExpenses.add(e.getAmount());
        }

        // Fondo de reserva estimado: total cobrado menos egresos
        BigDecimal reserveFund = totalCollected.subtract(totalExpenses);

        return new FinancialSummaryDTO(
                totalCollected,
                totalPending,
                totalOverdue,
                totalExpenses,
                reserveFund,
                pendingPayments.size()
        );
    }
}

