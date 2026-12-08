package com.condominio.finances.service.impl;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.ObligationStatus;
import com.condominio.finances.domain.enums.PaymentStatus;
import com.condominio.finances.domain.enums.ExpenseApprovalStatus;
import com.condominio.finances.dto.*;
import com.condominio.finances.repository.AlicuotaObligationRepository;
import com.condominio.finances.repository.ExpenseRepository;
import com.condominio.finances.repository.PaymentProofRepository;
import com.condominio.finances.service.FinancesService;
import com.condominio.finances.service.ReceiptNumbers;
import com.condominio.finances.service.FinancialPeriodGuard;
import com.condominio.finances.service.ReserveFund;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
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
    @Autowired(required = false)
    private JdbcTemplate jdbc;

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
    public List<AlicuotaObligation> getAllAlicuotas(int conjuntoId) {
        return alicuotaRepo.findByConjuntoIdOrderByDueDateDesc(conjuntoId);
    }

    @Override
    @Transactional(readOnly = true)
    public AlicuotaObligation getAlicuotaById(Long id) {
        return alicuotaRepo.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Obligación de alícuota no encontrada con ID: " + id));
    }

    @Override
    @Transactional(readOnly = true)
    public AlicuotaObligation getAlicuotaById(Long id, int conjuntoId) {
        return alicuotaRepo.findByIdAndConjuntoId(id, conjuntoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Obligación no encontrada en el conjunto activo"));
    }

    @Override
    @Transactional(readOnly = true)
    public List<AlicuotaObligation> getAlicuotasByUnit(Long unitId) {
        return alicuotaRepo.findByUnitIdOrderByDueDateDesc(unitId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AlicuotaObligation> getAlicuotasByUnit(Long unitId, int conjuntoId) {
        return alicuotaRepo.findByConjuntoIdAndUnitIdOrderByDueDateDesc(conjuntoId, unitId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AlicuotaObligation> getAlicuotasByResident(Long residentId) {
        return alicuotaRepo.findByResidentIdOrderByDueDateDesc(residentId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AlicuotaObligation> getAlicuotasByResident(Long residentId, int conjuntoId) {
        return alicuotaRepo.findByConjuntoIdAndResidentIdOrderByDueDateDesc(conjuntoId, residentId);
    }

    @Override
    public AlicuotaObligation createAlicuota(CreateAlicuotaDTO dto, int conjuntoId) {
        YearMonth period = FinancialPeriodGuard.parse(dto.period());
        LocalDate issueDate = dto.issueDate() != null ? dto.issueDate() : period.atDay(1);
        FinancialPeriodGuard.requireIssueMonth(issueDate, period);
        if (jdbc == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se puede verificar el cierre mensual");
        FinancialPeriodGuard.lock(jdbc, conjuntoId);
        FinancialPeriodGuard.requireOpenAndPreviousClosed(jdbc, conjuntoId, period);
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
    public List<PaymentProof> getAllPayments(int conjuntoId) {
        return paymentRepo.findByConjuntoIdOrderByCreatedAtDesc(conjuntoId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentProof> getPendingPayments() {
        return paymentRepo.findByStatusOrderByCreatedAtDesc(PaymentStatus.PENDIENTE_VALIDACION);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentProof> getPendingPayments(int conjuntoId) {
        return paymentRepo.findByConjuntoIdAndStatusOrderByCreatedAtDesc(conjuntoId, PaymentStatus.PENDIENTE_VALIDACION);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentProof> getPaymentsByResident(Long residentId) {
        return paymentRepo.findByResidentIdOrderByPaymentDateDesc(residentId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentProof> getPaymentsByResident(Long residentId, int conjuntoId) {
        return paymentRepo.findByConjuntoIdAndResidentIdOrderByPaymentDateDesc(conjuntoId, residentId);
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
        proof.setPaymentMethod(dto.paymentMethod() == null || dto.paymentMethod().isBlank() ? "TRANSFERENCIA" : dto.paymentMethod().toUpperCase());
        proof.setConcept(dto.concept());

        return paymentRepo.save(proof);
    }

    @Override
    public PaymentProof submitPayment(SubmitPaymentDTO dto, int conjuntoId) {
        if (jdbc != null) {
            FinancialPeriodGuard.lock(jdbc, conjuntoId);
            FinancialPeriodGuard.requireOpen(jdbc, conjuntoId, dto.paymentDate() != null ? dto.paymentDate() : LocalDate.now());
        }
        AlicuotaObligation alicuota = getAlicuotaById(dto.alicuotaId());
        if (!Integer.valueOf(conjuntoId).equals(alicuota.getConjuntoId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "La obligación no pertenece al conjunto activo");
        }
        return submitPayment(dto);
    }

    @Override
    public PaymentProof reviewPayment(Long id, ReviewPaymentDTO dto, int conjuntoId, JsonNode versiones) {
        if (jdbc != null) FinancialPeriodGuard.lock(jdbc, conjuntoId);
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
        if (jdbc != null) FinancialPeriodGuard.requireOpen(jdbc, conjuntoId, proof.getPaymentDate());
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
    public List<Expense> getAllExpenses(int conjuntoId) {
        return expenseRepo.findByConjuntoIdOrderByExpenseDateDesc(conjuntoId);
    }

    @Override
    public Expense createExpense(CreateExpenseDTO dto, int conjuntoId, JsonNode versiones, String actorRole, String actorName) {
        LocalDate expenseDate = dto.expenseDate() != null ? dto.expenseDate() : LocalDate.now();
        if (jdbc != null) {
            FinancialPeriodGuard.lock(jdbc, conjuntoId);
            if (FinancialPeriodGuard.closed(jdbc, conjuntoId, YearMonth.from(expenseDate)))
                throw new ResponseStatusException(HttpStatus.CONFLICT, "El período está cerrado y no admite egresos");
        }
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
        expense.setPaymentMethod(dto.paymentMethod() == null || dto.paymentMethod().isBlank() ? "TRANSFERENCIA" : dto.paymentMethod().toUpperCase());
        expense.setAuthorizedBy(actorName);
        expense.setRubroId(resolveExpenseRubro(dto.rubroId(), dto.category().name(), conjuntoId));
        expense.setRequiredApprovalRole(requiredApprovalRole(dto.amount(), versiones, expenseDate));
        expense.setExpenseNumber(receiptNumbers.next(conjuntoId, versiones, expenseDate, "EGRESO", "numero_inicial_egreso", "EGR-"));
        if ("CHEQUE".equals(expense.getPaymentMethod())) {
            expense.setCheckNumber(receiptNumbers.next(conjuntoId, versiones, expenseDate, "CHEQUE", "numero_inicial_cheque", "CHQ-"));
        }
        return expenseRepo.save(expense);
    }

    /** Los clientes antiguos no enviaban rubro: se les asigna uno heredado activo. */
    private Long resolveExpenseRubro(Long requested, String category, int conjuntoId) {
        if (jdbc == null) return requested;
        if (requested != null) {
            Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM rubros WHERE id=? AND conjunto_id=? AND activo AND tipo IN ('EGRESO','FONDO_RESERVA')", Integer.class, requested, conjuntoId);
            if (exists == null || exists == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "El rubro de egreso no existe o está inactivo");
            return requested;
        }
        String code = "LEGACY_" + category;
        jdbc.update("INSERT INTO rubros(conjunto_id,codigo,nombre,tipo,base_reglamentaria) VALUES (?,?,?,'EGRESO',?) ON CONFLICT (conjunto_id,codigo) DO NOTHING", conjuntoId, code, category, "Categoría heredada del sprint 1");
        return jdbc.queryForObject("SELECT id FROM rubros WHERE conjunto_id=? AND codigo=? AND activo", Long.class, conjuntoId, code);
    }

    @Override
    public Expense approveExpense(Long id, int conjuntoId, String actorRole, String actorName, String comment, JsonNode versiones) {
        if (jdbc != null) FinancialPeriodGuard.lock(jdbc, conjuntoId);
        Expense expense = expenseRepo.findForUpdate(id, conjuntoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Egreso no encontrado en el conjunto activo"));
        if (jdbc != null) FinancialPeriodGuard.requireOpen(jdbc, conjuntoId, expense.getExpenseDate());
        if (expense.getApprovalStatus() != ExpenseApprovalStatus.PENDIENTE) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El egreso ya fue finalizado");
        }
        if ("ASAMBLEA".equalsIgnoreCase(expense.getRequiredApprovalRole()) ||
                !roleMatches(expense.getRequiredApprovalRole(), actorRole)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "El egreso requiere aprobación del cargo siguiente o de la Asamblea");
        }
        expense.setApprovedBy(actorName);
        expense.setApprovedAt(LocalDateTime.now());
        actualizarEstadoEgreso(expense);
        return expenseRepo.save(expense);
    }

    @Override
    public Expense signExpense(Long id, int conjuntoId, String role, String signer) {
        if (jdbc != null) FinancialPeriodGuard.lock(jdbc, conjuntoId);
        Expense expense = expenseRepo.findForUpdate(id, conjuntoId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Egreso no encontrado en el conjunto activo"));
        if (jdbc != null) FinancialPeriodGuard.requireOpen(jdbc, conjuntoId, expense.getExpenseDate());
        if (expense.getApprovalStatus() != ExpenseApprovalStatus.PENDIENTE) throw new ResponseStatusException(HttpStatus.CONFLICT, "El egreso ya fue finalizado");
        if ("PRESIDENTE".equals(role)) expense.setPresidentSignedBy(signer);
        else if ("TESORERO".equals(role) || "ADMIN".equals(role)) expense.setTreasurerOrAdminSignedBy(signer);
        else throw new ResponseStatusException(HttpStatus.FORBIDDEN, "El rol no puede firmar egresos");
        actualizarEstadoEgreso(expense);
        return expenseRepo.save(expense);
    }

    private void actualizarEstadoEgreso(Expense expense) {
        if (expense.getApprovedBy() != null && expense.getPresidentSignedBy() != null && expense.getTreasurerOrAdminSignedBy() != null) {
            if (jdbc != null && isReserveExpense(expense)) {
                BigDecimal balance = ReserveFund.balance(jdbc, expense.getConjuntoId());
                if (balance == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "El fondo de reserva tiene movimientos históricos sin conciliar");
                if (!ReserveFund.canWithdraw(jdbc, expense.getConjuntoId(), expense.getAmount(), expense.getExpenseDate())) throw new ResponseStatusException(HttpStatus.CONFLICT, "El fondo de reserva no tiene saldo suficiente en la fecha del egreso");
                jdbc.update("""
                    INSERT INTO fondo_reserva_movimientos(conjunto_id,tipo,monto,concepto,fecha,expense_id)
                    VALUES (?,'EGRESO',?,?,?,?)
                    """, expense.getConjuntoId(), expense.getAmount(), expense.getDescription().substring(0, Math.min(250, expense.getDescription().length())),
                    java.sql.Date.valueOf(expense.getExpenseDate()), expense.getId());
            }
            expense.setApprovalStatus(ExpenseApprovalStatus.APROBADO);
        }
    }

    private boolean isReserveExpense(Expense expense) {
        if (expense.getCategory() == com.condominio.finances.domain.enums.ExpenseCategory.FONDO_RESERVA) return true;
        if (expense.getRubroId() == null) return false;
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM rubros WHERE id=? AND conjunto_id=? AND tipo='FONDO_RESERVA')", Boolean.class, expense.getRubroId(), expense.getConjuntoId()));
    }

    private String requiredApprovalRole(BigDecimal amount, JsonNode versiones, LocalDate date) {
        JsonNode cargos = selectedConfig(versiones, date).path("cargos");
        if (!cargos.isArray() || cargos.isEmpty()) return "ADMIN";
        String selected = null;
        BigDecimal selectedLimit = null;
        for (JsonNode cargo : cargos) {
            BigDecimal limit = decimal(cargo.path("limite_gasto"));
            if (limit != null && limit.compareTo(amount) >= 0 && (selectedLimit == null || limit.compareTo(selectedLimit) < 0)) {
                selected = cargo.path("nombre").asText();
                selectedLimit = limit;
            }
        }
        return selected != null ? selected : "ASAMBLEA";
    }

    private JsonNode selectedConfig(JsonNode versiones, LocalDate date) {
        JsonNode selected = null; LocalDate selectedDate = null;
        try {
            for (JsonNode version : versiones) {
                LocalDate start = LocalDate.parse(version.path("vigente_desde").asText());
                if (!start.isAfter(date) && (selectedDate == null || start.isAfter(selectedDate))) {
                    selected = version.path("datos"); selectedDate = start;
                }
            }
        } catch (RuntimeException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Configuración inválida", ex);
        }
        if (selected == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "Falta configuración para registrar el egreso");
        return selected;
    }

    private BigDecimal decimal(JsonNode node) {
        try { return node.isNumber() || node.isTextual() ? new BigDecimal(node.asText()) : null; }
        catch (RuntimeException ex) { return null; }
    }

    private boolean roleMatches(String configuredRole, String actorRole) {
        if (configuredRole == null || actorRole == null) return false;
        String configured = java.text.Normalizer.normalize(configuredRole, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").replaceAll("[^A-Za-z]", "").toUpperCase();
        String actor = actorRole.replaceAll("[^A-Za-z]", "").toUpperCase();
        return configured.equals(actor) || ("ADMINISTRADOR".equals(configured) && "ADMIN".equals(actor));
    }

    /** Compatibilidad de servicio para tareas administrativas internas; los HTTP usan la variante acotada. */
    @Override
    @Transactional(readOnly = true)
    public FinancialSummaryDTO getFinancialSummary() {
        return summarize(alicuotaRepo.findAll(), expenseRepo.findAll(),
                paymentRepo.findByStatusOrderByCreatedAtDesc(PaymentStatus.PENDIENTE_VALIDACION));
    }

    @Override
    @Transactional(readOnly = true)
    public FinancialSummaryDTO getFinancialSummary(int conjuntoId) {
        FinancialSummaryDTO summary = summarize(alicuotaRepo.findByConjuntoIdOrderByDueDateDesc(conjuntoId),
                expenseRepo.findByConjuntoIdOrderByExpenseDateDesc(conjuntoId),
                paymentRepo.findByConjuntoIdAndStatusOrderByCreatedAtDesc(conjuntoId, PaymentStatus.PENDIENTE_VALIDACION));
        BigDecimal collected = summary.totalCollected();
        if (jdbc != null) {
            BigDecimal applications = jdbc.queryForObject("SELECT COALESCE(SUM(p.amount),0) FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id WHERE a.conjunto_id=? AND p.status='APROBADO' AND NOT p.anulada AND p.anticipo_id IS NOT NULL", BigDecimal.class, conjuntoId);
            BigDecimal advances = jdbc.queryForObject("SELECT COALESCE(SUM(monto),0) FROM anticipos WHERE conjunto_id=? AND estado='APROBADO'", BigDecimal.class, conjuntoId);
            collected = collected.subtract(applications).add(advances);
        }
        return new FinancialSummaryDTO(collected, summary.totalPending(), summary.totalOverdue(), summary.totalExpenses(),
                jdbc == null ? null : ReserveFund.balance(jdbc, conjuntoId), summary.pendingValidationCount());
    }

    private FinancialSummaryDTO summarize(List<AlicuotaObligation> allAlicuotas, List<Expense> allExpenses,
                                          List<PaymentProof> pendingPayments) {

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
            if (e.getApprovalStatus() == ExpenseApprovalStatus.APROBADO) totalExpenses = totalExpenses.add(e.getAmount());
        }

        // El cálculo de reserva por movimientos aún no está completo; no confundirlo con caja.
        BigDecimal reserveFund = null;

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

