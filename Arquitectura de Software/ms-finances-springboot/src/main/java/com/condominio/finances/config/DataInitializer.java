package com.condominio.finances.config;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.ExpenseCategory;
import com.condominio.finances.domain.enums.ObligationStatus;
import com.condominio.finances.domain.enums.PaymentStatus;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.ExpenseRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;

@Component
public class DataInitializer implements CommandLineRunner {

    private final AlicuotaObligationRepository alicuotaRepo;
    private final PaymentProofRepository paymentRepo;
    private final ExpenseRepository expenseRepo;

    @Value("${app.seed-enabled:true}")
    private boolean seedEnabled;

    public DataInitializer(AlicuotaObligationRepository alicuotaRepo,
                           PaymentProofRepository paymentRepo,
                           ExpenseRepository expenseRepo) {
        this.alicuotaRepo = alicuotaRepo;
        this.paymentRepo = paymentRepo;
        this.expenseRepo = expenseRepo;
    }

    @Override
    public void run(String... args) {
        if (!seedEnabled || alicuotaRepo.count() > 0) {
            return;
        }

        // 1. Alícuota Pagada - Casa 01
        AlicuotaObligation ali1 = new AlicuotaObligation(
                1L, "MZ1-V01", 3L, "Carlos Residente (Dueño)",
                "2026-10", "ORDINARIA", LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 15),
                BigDecimal.valueOf(50.00)
        );
        ali1.setStatus(ObligationStatus.PAGADO);
        alicuotaRepo.save(ali1);

        PaymentProof proof1 = new PaymentProof(
                ali1, 3L, "Carlos Residente (Dueño)",
                BigDecimal.valueOf(50.00), "TX-109283", "Banco Pichincha",
                "/proofs/recibo_octubre_mz1v01.pdf", LocalDate.of(2026, 10, 5)
        );
        proof1.setStatus(PaymentStatus.APROBADO);
        proof1.setOfficialReceiptNumber("REC-2026-00001");
        proof1.setReviewedBy("Administración General");
        paymentRepo.save(proof1);

        // 2. Alícuota Pendiente con Pago Subido en Revisión - Casa 02
        AlicuotaObligation ali2 = new AlicuotaObligation(
                2L, "MZ1-V02", 4L, "Ana Inquilina",
                "2026-11", "ORDINARIA", LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 15),
                BigDecimal.valueOf(55.00)
        );
        alicuotaRepo.save(ali2);

        PaymentProof proof2 = new PaymentProof(
                ali2, 4L, "Ana Inquilina",
                BigDecimal.valueOf(55.00), "TRANSF-884920", "Banco Guayaquil",
                "/proofs/transferencia_nov_mz1v02.pdf", LocalDate.of(2026, 11, 4)
        );
        proof2.setStatus(PaymentStatus.PENDIENTE_VALIDACION);
        paymentRepo.save(proof2);

        // 3. Alícuota Vencida con Mora del 20% aplicada - Casa 03
        AlicuotaObligation ali3 = new AlicuotaObligation(
                3L, "MZ2-V01", 5L, "Roberto Dueño",
                "2026-09", "ORDINARIA", LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 15),
                BigDecimal.valueOf(50.00)
        );
        ali3.setLateFee(BigDecimal.valueOf(10.00)); // 20% de 50.00
        ali3.setTotalAmount(BigDecimal.valueOf(60.00));
        ali3.setStatus(ObligationStatus.VENCIDO);
        alicuotaRepo.save(ali3);

        // 4. Alícuota Corriente Pendiente - Casa 04
        AlicuotaObligation ali4 = new AlicuotaObligation(
                4L, "MZ2-V02", 3L, "Carlos Residente (Dueño)",
                "2026-11", "ORDINARIA", LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 15),
                BigDecimal.valueOf(50.00)
        );
        alicuotaRepo.save(ali4);

        // 5. Egresos del Condominio
        expenseRepo.save(new Expense(
                "Servicio de Vigilancia y Garita 24/7 (Octubre)", ExpenseCategory.SEGURIDAD,
                BigDecimal.valueOf(1200.00), "Seguritas Cía. Ltda.", "FAC-001-9281",
                LocalDate.of(2026, 10, 31), "/invoices/fac_seguridad_oct.pdf", "Administración"
        ));

        expenseRepo.save(new Expense(
                "Mantenimiento y Cloración de Cisterna de Agua Potable", ExpenseCategory.MANTENIMIENTO,
                BigDecimal.valueOf(280.00), "HidroServicios del Valle", "FAC-002-3341",
                LocalDate.of(2026, 11, 2), "/invoices/fac_cisterna_nov.pdf", "Administración"
        ));

        expenseRepo.save(new Expense(
                "Mantenimiento de Áreas Verdes y Jardinería", ExpenseCategory.LIMPIEZA,
                BigDecimal.valueOf(150.00), "Jardines & Paisajismo S.A.", "FAC-001-1120",
                LocalDate.of(2026, 11, 3), "/invoices/fac_jardineria_nov.pdf", "Administración"
        ));
    }
}

