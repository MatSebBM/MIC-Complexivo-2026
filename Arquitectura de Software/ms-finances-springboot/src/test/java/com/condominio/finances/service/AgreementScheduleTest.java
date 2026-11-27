package com.condominio.finances.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AgreementScheduleTest {
    @Test
    void pagosParcialesNoSeCuentanDosVecesYLosTardiosNoCubrenUnaCuotaVencida() {
        var installments = List.of(new AgreementSchedule.Installment(1, LocalDate.parse("2026-01-10"), new BigDecimal("40")),
                new AgreementSchedule.Installment(2, LocalDate.parse("2026-02-10"), new BigDecimal("60")));
        var partial = List.of(new AgreementSchedule.Payment(LocalDate.parse("2026-01-05"), new BigDecimal("30")),
                new AgreementSchedule.Payment(LocalDate.parse("2026-01-20"), new BigDecimal("70")));
        var result = AgreementSchedule.evaluate(installments, partial, LocalDate.parse("2026-02-11"));
        assertEquals("VENCIDA", result.get(0).status());
        assertEquals("PAGADA", result.get(1).status());
    }

    @Test
    void pagoAFechaLimiteCuentaYUnaCuotaFuturaNoVence() {
        var installments = List.of(new AgreementSchedule.Installment(1, LocalDate.parse("2026-01-10"), new BigDecimal("40")),
                new AgreementSchedule.Installment(2, LocalDate.parse("2026-02-10"), new BigDecimal("60")));
        var payments = List.of(new AgreementSchedule.Payment(LocalDate.parse("2026-01-10"), new BigDecimal("40")));
        var result = AgreementSchedule.evaluate(installments, payments, LocalDate.parse("2026-01-10"));
        assertEquals("PAGADA", result.get(0).status());
        assertEquals("PENDIENTE", result.get(1).status());
    }
}
