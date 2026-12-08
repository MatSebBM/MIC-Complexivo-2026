package com.condominio.finances.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** Calcula el cumplimiento acumulado sin contar dos veces un abono parcial. */
public final class AgreementSchedule {
    public record Installment(long id, LocalDate due, BigDecimal amount) {}
    public record Payment(LocalDate date, BigDecimal amount) {}
    public record Evaluation(long id, String status) {}

    private AgreementSchedule() {}

    public static List<Evaluation> evaluate(List<Installment> installments, List<Payment> payments, LocalDate today) {
        BigDecimal scheduled = BigDecimal.ZERO;
        List<Evaluation> result = new ArrayList<>();
        for (Installment installment : installments) {
            scheduled = scheduled.add(installment.amount());
            LocalDate cutoff = installment.due().isBefore(today) ? installment.due() : today;
            BigDecimal paid = payments.stream().filter(p -> !p.date().isAfter(cutoff))
                    .map(Payment::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            String status = paid.compareTo(scheduled) >= 0 ? "PAGADA"
                    : installment.due().isBefore(today) ? "VENCIDA" : "PENDIENTE";
            result.add(new Evaluation(installment.id(), status));
        }
        return result;
    }
}
