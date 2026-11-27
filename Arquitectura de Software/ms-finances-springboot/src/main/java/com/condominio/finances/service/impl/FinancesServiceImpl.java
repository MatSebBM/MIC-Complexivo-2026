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
import com.condominio.finances.service.ReceiptNumbers;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

@Service
@Transactional
public class FinancesServiceImpl implements FinancesService {

    private final AlicuotaObligationRepository alicuotaRepo;
    private final PaymentProofRepository paymentRepo;
    private final ExpenseRepository expenseRepo;
    private final ReceiptNumbers receiptNumbers;

    public FinancesServiceImpl(AlicuotaObligationRepository alicuotaRepo,
                               PaymentProofRepository paymentRepo,
                               ExpenseRepository expenseRepo, ReceiptNumbers receiptNumbers) {
        this.alicuotaRepo = alicuotaRepo;
        this.paymentRepo = paymentRepo;
        this.expenseRepo = expenseRepo;
        this.receiptNumbers = receiptNumbers;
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
    public AlicuotaObligation createAlicuota(CreateAlicuotaDTO dto, int conjuntoId) {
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

        obligation.setConjuntoId(conjuntoId);
        obligation.setViviendaId(dto.viviendaId());
        return alicuotaRepo.save(obligation);
    }

    @Override
    public int applyLateFees(int conjuntoId, JsonNode versiones) {
        LocalDate today = LocalDate.now();
        List<AlicuotaObligation> overduePending = new ArrayList<>(alicuotaRepo.findByConjuntoIdAndDueDateBeforeAndStatus(conjuntoId, today, ObligationStatus.PENDIENTE));
        overduePending.addAll(alicuotaRepo.findByConjuntoIdAndDueDateBeforeAndStatus(conjuntoId, today, ObligationStatus.VENCIDO));
        overduePending.sort(java.util.Comparator.comparing(AlicuotaObligation::getId));
        int updated = 0;

        for (AlicuotaObligation candidate : overduePending) {
            AlicuotaObligation obligation = alicuotaRepo.findForUpdate(candidate.getId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "La obligación dejó de existir"));
            if (obligation.getStatus() == ObligationStatus.PAGADO || !obligation.getDueDate().isBefore(today)) continue;
            if (recalculateLateFee(obligation, versiones, today)) {
                alicuotaRepo.save(obligation);
                updated++;
            }
        }
        return updated;
    }

    /** Actualiza la mora usando la versión aplicable al período de la obligación. */
    private boolean recalculateLateFee(AlicuotaObligation obligation, JsonNode versiones, LocalDate today) {
            LocalDate periodo;
            try { periodo = YearMonth.parse(obligation.getPeriod()).atDay(1); }
            catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.CONFLICT, "La obligación tiene un período inválido", ex); }
            JsonNode selected = null;
            LocalDate selectedDate = null;
            try {
                for (JsonNode version : versiones) {
                    LocalDate start = LocalDate.parse(version.path("vigente_desde").asText());
                    if (!start.isAfter(periodo) && (selectedDate == null || start.isAfter(selectedDate))) {
                        selected = version.path("datos").path("cobro"); selectedDate = start;
                    }
                }
            } catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Versiones de configuración inválidas", ex); }
            if (selected == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "Falta configuración de mora para el período");
            String type = selected.path("tipo_mora").asText();
            if (!type.equals("PORCENTAJE") && !type.equals("INTERES")) throw new ResponseStatusException(HttpStatus.CONFLICT, "Tipo de mora no válido");
            if (type.equals("PORCENTAJE") && obligation.getStatus() == ObligationStatus.VENCIDO) return false;
            BigDecimal rate;
            try {
                rate = new BigDecimal(selected.path("valor_mora").asText()).divide(BigDecimal.valueOf(100), 8, RoundingMode.HALF_UP);
                if (rate.signum() < 0) throw new NumberFormatException();
            } catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Valor de mora inválido", ex); }
            BigDecimal principal = obligation.getBaseAmount();
            BigDecimal lateFee;
            if (type.equals("INTERES")) {
                var approved = paymentRepo.findByAlicuotaIdOrderByCreatedAtDesc(obligation.getId()).stream()
                        .filter(p -> p.getStatus() == PaymentStatus.APROBADO).toList();
                if (approved.stream().anyMatch(p -> p.getReviewedAt() == null || p.getReviewedAt().toLocalDate().isAfter(today))) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Hay pagos aprobados sin fecha verificable para calcular interés");
                }
                var ordered = approved.stream().sorted(java.util.Comparator.comparing(PaymentProof::getReviewedAt)).toList();
                LocalDate cursor = obligation.getDueDate();
                BigDecimal principalDays = BigDecimal.ZERO;
                for (PaymentProof payment : ordered) {
                    LocalDate paidOn = payment.getReviewedAt().toLocalDate();
                    if (paidOn.isAfter(cursor)) {
                        principalDays = principalDays.add(principal.multiply(BigDecimal.valueOf(ChronoUnit.DAYS.between(cursor, paidOn))));
                        cursor = paidOn;
                    }
                    // Se aplica cada abono primero al capital, sin capitalizar el interés.
                    principal = principal.subtract(payment.getAmount()).max(BigDecimal.ZERO);
                }
                principalDays = principalDays.add(principal.multiply(BigDecimal.valueOf(ChronoUnit.DAYS.between(cursor, today))));
                lateFee = principalDays.multiply(rate).divide(BigDecimal.valueOf(365), 2, RoundingMode.HALF_UP);
            } else {
                lateFee = principal.multiply(rate).setScale(2, RoundingMode.HALF_UP);
            }
            obligation.setLateFee(lateFee);
            obligation.setTotalAmount(obligation.getBaseAmount().add(lateFee));
            obligation.setStatus(ObligationStatus.VENCIDO);
            return true;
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
    public PaymentProof reviewPayment(Long id, ReviewPaymentDTO dto, int conjuntoId, JsonNode versiones) {
        PaymentProof proof = paymentRepo.findForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Comprobante no encontrado con ID: " + id));

        if (proof.getStatus() != PaymentStatus.PENDIENTE_VALIDACION) {
            throw new IllegalArgumentException("El comprobante ya fue revisado");
        }

        AlicuotaObligation alicuota = alicuotaRepo.findForUpdate(proof.getAlicuota().getId())
                .orElseThrow(() -> new IllegalArgumentException("Obligación no encontrada"));
        if (!Integer.valueOf(conjuntoId).equals(alicuota.getConjuntoId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Comprobante no encontrado en el conjunto activo");
        }
        if (Boolean.TRUE.equals(dto.approved()) && alicuota.getStatus() != ObligationStatus.PAGADO && alicuota.getDueDate().isBefore(LocalDate.now())) {
            recalculateLateFee(alicuota, versiones, LocalDate.now());
        }

        proof.setReviewedBy(dto.reviewerName());
        proof.setReviewedAt(LocalDateTime.now());

        if (Boolean.TRUE.equals(dto.approved())) {
            BigDecimal abonado = paymentRepo.findByAlicuotaIdOrderByCreatedAtDesc(alicuota.getId()).stream()
                    .filter(p -> p.getStatus() == PaymentStatus.APROBADO)
                    .map(PaymentProof::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal nuevoTotal = abonado.add(proof.getAmount());
            if (nuevoTotal.compareTo(alicuota.getTotalAmount()) > 0) {
                throw new IllegalArgumentException("El pago supera el saldo pendiente de la obligación");
            }
            proof.setStatus(PaymentStatus.APROBADO);
            proof.setRejectionReason(null);
            proof.setOfficialReceiptNumber(receiptNumbers.next(conjuntoId, versiones, LocalDate.now()));

            // Actualizar estado de la obligación asociada
            if (nuevoTotal.compareTo(alicuota.getTotalAmount()) == 0) {
                alicuota.setStatus(ObligationStatus.PAGADO);
            }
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
    public Expense createExpense(CreateExpenseDTO dto, int conjuntoId) {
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
        expense.setConjuntoId(conjuntoId);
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
            BigDecimal abonado = paymentRepo.findByAlicuotaIdOrderByCreatedAtDesc(a.getId()).stream()
                    .filter(p -> p.getStatus() == PaymentStatus.APROBADO)
                    .map(PaymentProof::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal saldo = a.getTotalAmount().subtract(abonado).max(BigDecimal.ZERO);
            totalCollected = totalCollected.add(abonado);
            if (a.getStatus() == ObligationStatus.VENCIDO) {
                totalOverdue = totalOverdue.add(saldo);
            } else {
                totalPending = totalPending.add(saldo);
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

