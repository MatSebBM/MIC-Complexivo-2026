package com.condominio.finances.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Casos de uso añadidos por HU-03 a HU-06. Usa SQL explícito para que la
 * migración sea compatible con instalaciones que ya contienen las entidades
 * JPA del sprint 1 y para que cada consulta mantenga el conjunto en el WHERE.
 */
@Service
@Transactional
public class Sprint2FinanceService {
    private final JdbcTemplate jdbc;
    private final ReceiptNumbers receiptNumbers;

    public Sprint2FinanceService(JdbcTemplate jdbc, ReceiptNumbers receiptNumbers) {
        this.jdbc = jdbc;
        this.receiptNumbers = receiptNumbers;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> budgets(int conjunto) {
        return jdbc.queryForList("""
            SELECT p.*, COALESCE(json_agg(json_build_object('id',l.id,'rubroId',l.rubro_id,'monto',l.monto))
                FILTER (WHERE l.id IS NOT NULL), '[]') AS lineas
            FROM presupuestos_anuales p LEFT JOIN presupuesto_lineas l ON l.presupuesto_id=p.id
            WHERE p.conjunto_id=? GROUP BY p.id ORDER BY p.anio DESC
            """, conjunto);
    }

    public Map<String, Object> createBudget(int conjunto, Map<String, Object> body, String actor) {
        int year = integer(body, "anio", LocalDate.now().getYear());
        BigDecimal amount = money(body, "montoAprobado");
        String acta = required(body, "actaAprobacion");
        try {
            Long id = jdbc.queryForObject("""
                INSERT INTO presupuestos_anuales(conjunto_id,anio,monto_aprobado,acta_aprobacion,creado_por)
                VALUES (?,?,?,?,?) RETURNING id
                """, Long.class, conjunto, year, amount, acta, actor);
            return one("SELECT * FROM presupuestos_anuales WHERE id=? AND conjunto_id=?", id, conjunto);
        } catch (DataAccessException ex) {
            throw conflict("Ya existe un presupuesto para el año del conjunto", ex);
        }
    }

    public Map<String, Object> addBudgetLine(int conjunto, long budgetId, Map<String, Object> body) {
        requireExists("SELECT 1 FROM presupuestos_anuales WHERE id=? AND conjunto_id=?", budgetId, conjunto, "Presupuesto no encontrado");
        long rubro = longValue(body, "rubroId");
        requireExists("SELECT 1 FROM rubros WHERE id=? AND conjunto_id=? AND activo", rubro, conjunto, "Rubro activo no encontrado");
        BigDecimal amount = money(body, "monto");
        jdbc.update("""
            INSERT INTO presupuesto_lineas(presupuesto_id,rubro_id,monto) VALUES (?,?,?)
            ON CONFLICT (presupuesto_id,rubro_id) DO UPDATE SET monto=EXCLUDED.monto
            """, budgetId, rubro, amount);
        return one("""
            SELECT l.*, r.codigo, r.nombre FROM presupuesto_lineas l JOIN rubros r ON r.id=l.rubro_id
            WHERE l.presupuesto_id=? AND r.conjunto_id=? AND l.rubro_id=?
            """, budgetId, conjunto, rubro);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> rubros(int conjunto) {
        return jdbc.queryForList("SELECT * FROM rubros WHERE conjunto_id=? ORDER BY activo DESC,codigo", conjunto);
    }

    public Map<String, Object> createRubro(int conjunto, Map<String, Object> body) {
        String code = required(body, "codigo");
        String name = required(body, "nombre");
        String type = body.getOrDefault("tipo", "EGRESO").toString().toUpperCase();
        if (!List.of("INGRESO", "EGRESO", "FONDO_RESERVA").contains(type)) throw conflict("Tipo de rubro inválido", null);
        try {
            Long id = jdbc.queryForObject("""
                INSERT INTO rubros(conjunto_id,codigo,nombre,tipo,base_reglamentaria)
                VALUES (?,?,?,?,?) RETURNING id
                """, Long.class, conjunto, code, name, type, body.get("baseReglamentaria"));
            return one("SELECT * FROM rubros WHERE id=? AND conjunto_id=?", id, conjunto);
        } catch (DataAccessException ex) {
            throw conflict("El código de rubro ya existe en el conjunto", ex);
        }
    }

    public Map<String, Object> setRubroActive(int conjunto, long id, boolean active) {
        if (jdbc.update("UPDATE rubros SET activo=? WHERE id=? AND conjunto_id=?", active, id, conjunto) == 0)
            throw notFound("Rubro no encontrado");
        return one("SELECT * FROM rubros WHERE id=? AND conjunto_id=?", id, conjunto);
    }

    public Map<String, Object> generateExpensas(int conjunto, Map<String, Object> body,
                                                List<Map<String, Object>> homes, String actor) {
        String period = required(body, "periodo");
        YearMonth billingPeriod = FinancialPeriodGuard.parse(period);
        LocalDate issue = date(body, "fechaEmision", billingPeriod.atDay(1));
        FinancialPeriodGuard.requireIssueMonth(issue, billingPeriod);
        FinancialPeriodGuard.lock(jdbc, conjunto);
        FinancialPeriodGuard.requireOpenAndPreviousClosed(jdbc, conjunto, billingPeriod);
        LocalDate due = date(body, "fechaVencimiento", billingPeriod.atDay(10));
        if (due.isBefore(issue)) throw badRequest("El vencimiento no puede ser anterior a la emisión");
        BigDecimal base = money(body, "valorBase");
        Long rubro = optionalLong(body, "rubroId");
        if (rubro != null) requireExists("SELECT 1 FROM rubros WHERE id=? AND conjunto_id=? AND activo AND tipo IN ('INGRESO','FONDO_RESERVA')", rubro, conjunto, "Rubro de cobro activo no encontrado");
        if (homes == null || homes.isEmpty()) {
            Map<String, Object> one = new LinkedHashMap<>();
            one.put("id", body.get("viviendaId")); one.put("unitId", body.getOrDefault("unitId", 0));
            one.put("unitCode", body.getOrDefault("unitCode", "VIVIENDA")); one.put("residentName", body.get("residentName"));
            one.put("alicuotaPct", body.getOrDefault("alicuotaPct", 100)); homes = List.of(one);
        }
        List<Map<String, Object>> generated = new ArrayList<>();
        for (Map<String, Object> home : homes) {
            if (home.get("id") == null && body.get("viviendaId") == null) continue;
            BigDecimal percent = decimal(home.getOrDefault("alicuota_pct", home.get("alicuotaPct")));
            if (percent == null || percent.signum() <= 0 || percent.compareTo(BigDecimal.valueOf(100)) > 0)
                throw conflict("La vivienda debe tener una alícuota válida mayor que cero", null);
            BigDecimal amount = base.multiply(percent).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            UUID vivienda = uuid(home.get("id"));
            try {
                Long id = jdbc.queryForObject("""
                    INSERT INTO alicuota_obligations(unit_id,conjunto_id,vivienda_id,unit_code,resident_id,resident_name,
                        period,type,issue_date,due_date,base_amount,late_fee,total_amount,status,created_at,updated_at,rubro_id)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDIENTE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,?) RETURNING id
                    """, Long.class, longValue(home, "unitId", 0), conjunto, vivienda,
                    home.getOrDefault("codigo", home.getOrDefault("unitCode", "VIVIENDA")).toString(), null, home.get("residentName"), period,
                    "ORDINARIA", Date.valueOf(issue), Date.valueOf(due), amount, BigDecimal.ZERO, amount, rubro);
                applyAdvance(conjunto, vivienda, id, issue);
                generated.add(one("SELECT * FROM alicuota_obligations WHERE id=? AND conjunto_id=?", id, conjunto));
            } catch (DataAccessException ex) {
                throw conflict("Ya existe una expensa para la vivienda y período indicados", ex);
            }
        }
        return result("periodo", period, "generadas", generated, "generadoPor", actor);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> extraordinaryList(int conjunto) {
        return jdbc.queryForList("""
            SELECT c.id, c.vivienda_id, c.periodo, c.monto, c.acta_aprobacion, c.destino, c.fecha_limite, c.created_by,
              a.unit_code, a.status
            FROM cuotas_extraordinarias c
            LEFT JOIN alicuota_obligations a ON a.id=c.alicuota_id AND a.conjunto_id=c.conjunto_id
            WHERE c.conjunto_id=?
            ORDER BY c.id DESC
            """, conjunto);
    }

    public Map<String, Object> createExtraordinary(int conjunto, Map<String, Object> body, String actor) {
        String period = required(body, "periodo");
        YearMonth billingPeriod = FinancialPeriodGuard.parse(period);
        String acta = required(body, "actaAprobacion");
        String destination = required(body, "destino");
        BigDecimal amount = money(body, "monto");
        LocalDate due = date(body, "fechaLimite", LocalDate.now().plusDays(10));
        UUID vivienda = uuid(body.get("viviendaId"));
        FinancialPeriodGuard.lock(jdbc, conjunto);
        if (FinancialPeriodGuard.closed(jdbc, conjunto, billingPeriod)) throw conflict("El período está cerrado", null);
        Long id = jdbc.queryForObject("""
            INSERT INTO cuotas_extraordinarias(conjunto_id,vivienda_id,periodo,monto,acta_aprobacion,destino,fecha_limite,created_by)
            VALUES (?,?,?,?,?,?,?,?) RETURNING id
            """, Long.class, conjunto, vivienda, period, amount, acta, destination, Date.valueOf(due), actor);
        if (vivienda != null) {
            Long obligation = jdbc.queryForObject("""
                INSERT INTO alicuota_obligations(unit_id,conjunto_id,vivienda_id,unit_code,period,type,issue_date,due_date,
                    base_amount,late_fee,total_amount,status,created_at,updated_at)
                VALUES (0,?,?,? ,?,'EXTRAORDINARIA',CURRENT_DATE,?,?,0,?,'PENDIENTE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id
                """, Long.class, conjunto, vivienda, body.getOrDefault("unitCode", "VIVIENDA"), period, Date.valueOf(due), amount, amount);
            jdbc.update("UPDATE cuotas_extraordinarias SET alicuota_id=? WHERE id=? AND conjunto_id=?", obligation, id, conjunto);
        }
        return one("SELECT * FROM cuotas_extraordinarias WHERE id=? AND conjunto_id=?", id, conjunto);
    }

    public Map<String, Object> closeMonth(int conjunto, String period, String actor, JsonNode versions) {
        YearMonth billingPeriod = FinancialPeriodGuard.parse(period);
        LocalDate month = billingPeriod.atDay(1);
        BigDecimal reserveRate = reservePercentage(versions, month);
        FinancialPeriodGuard.lock(jdbc, conjunto);
        FinancialPeriodGuard.requireOpenAndPreviousClosed(jdbc, conjunto, billingPeriod);
        Boolean pending = jdbc.queryForObject("""
            SELECT EXISTS (SELECT 1 FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id
                WHERE a.conjunto_id=? AND p.payment_date>=? AND p.payment_date<? AND p.status='PENDIENTE_VALIDACION' AND NOT p.anulada)
              OR EXISTS (SELECT 1 FROM expenses WHERE conjunto_id=? AND expense_date>=? AND expense_date<? AND approval_status='PENDIENTE')
              OR EXISTS (SELECT 1 FROM anticipos WHERE conjunto_id=? AND fecha_pago>=? AND fecha_pago<? AND estado='PENDIENTE')
            """, Boolean.class, conjunto, Date.valueOf(month), Date.valueOf(billingPeriod.plusMonths(1).atDay(1)),
            conjunto, Date.valueOf(month), Date.valueOf(billingPeriod.plusMonths(1).atDay(1)),
            conjunto, Date.valueOf(month), Date.valueOf(billingPeriod.plusMonths(1).atDay(1)));
        if (Boolean.TRUE.equals(pending)) throw conflict("Revise los pagos y egresos pendientes del mes antes de cerrarlo", null);
        BigDecimal reserveBase = jdbc.queryForObject("""
            SELECT COALESCE(SUM(LEAST(base_amount, acumulado) - LEAST(base_amount, anterior)),0)
            FROM (
              SELECT p.payment_date, a.base_amount,
                SUM(p.amount) OVER (PARTITION BY a.id ORDER BY p.payment_date,p.id) acumulado,
                COALESCE(SUM(p.amount) OVER (PARTITION BY a.id ORDER BY p.payment_date,p.id
                  ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0) anterior
              FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id
              WHERE a.conjunto_id=? AND a.type='ORDINARIA' AND p.status='APROBADO' AND NOT p.anulada AND p.payment_date<?
            ) cobros WHERE payment_date>=?
            """, BigDecimal.class, conjunto, Date.valueOf(billingPeriod.plusMonths(1).atDay(1)), Date.valueOf(month));
        BigDecimal reserveAmount = reserveBase.multiply(reserveRate).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        try {
            Long id = jdbc.queryForObject("""
                INSERT INTO cierres_mensuales(conjunto_id,periodo,cerrado_por,reserva_base,reserva_porcentaje,reserva_monto)
                VALUES (?,?,?,?,?,?) RETURNING id
                """, Long.class, conjunto, Date.valueOf(month), actor, reserveBase, reserveRate, reserveAmount);
            if (reserveAmount.signum() > 0) jdbc.update("""
                INSERT INTO fondo_reserva_movimientos(conjunto_id,tipo,monto,concepto,fecha,cierre_id)
                VALUES (?,'INGRESO',?,?,?,?)
                """, conjunto, reserveAmount, "Aporte de expensas cobradas del período " + period, Date.valueOf(billingPeriod.atEndOfMonth()), id);
            return one("SELECT * FROM cierres_mensuales WHERE id=? AND conjunto_id=?", id, conjunto);
        } catch (org.springframework.dao.DuplicateKeyException ex) { throw conflict("El mes ya está cerrado", ex); }
    }

    private BigDecimal reservePercentage(JsonNode versions, LocalDate month) {
        JsonNode selected = null; LocalDate selectedDate = null;
        if (versions == null || !versions.isArray()) throw conflict("No se pudo verificar la configuración del fondo de reserva", null);
        try {
            for (JsonNode version : versions) {
                LocalDate start = LocalDate.parse(version.path("vigente_desde").asText());
                if (!start.isAfter(month) && (selectedDate == null || start.isAfter(selectedDate))) {
                    selected = version.path("datos").path("cobro").path("fondo_reserva_pct"); selectedDate = start;
                }
            }
            if (selected == null || !(selected.isNumber() || selected.isTextual())) throw new IllegalArgumentException();
            BigDecimal rate = new BigDecimal(selected.asText());
            if (rate.signum() < 0 || rate.compareTo(BigDecimal.valueOf(100)) > 0 || rate.stripTrailingZeros().scale() > 4) throw new IllegalArgumentException();
            return rate;
        } catch (RuntimeException ex) { throw conflict("Configure un porcentaje válido para el fondo de reserva del período", ex); }
    }

    public Map<String, Object> registerPayment(int conjunto, Map<String, Object> body) {
        UUID vivienda = uuid(body.get("viviendaId"));
        if (vivienda == null) throw badRequest("viviendaId es obligatorio para distribuir un pago");
        BigDecimal amount = money(body, "monto");
        LocalDate paymentDate = date(body, "fechaPago", LocalDate.now());
        FinancialPeriodGuard.lock(jdbc, conjunto);
        FinancialPeriodGuard.requireOpen(jdbc, conjunto, paymentDate);
        List<Map<String, Object>> obligations = jdbc.queryForList("""
            SELECT a.*, a.total_amount - COALESCE((SELECT SUM(p.amount) FROM payment_proofs p
                WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0) saldo
            FROM alicuota_obligations a WHERE a.conjunto_id=? AND a.vivienda_id=? AND a.status <> 'PAGADO'
            ORDER BY a.due_date,a.id FOR UPDATE
            """, conjunto, vivienda);
        BigDecimal remaining = amount; List<Map<String, Object>> created = new ArrayList<>();
        String reference = required(body, "referencia");
        for (Map<String, Object> row : obligations) {
            BigDecimal balance = decimal(row.get("saldo"));
            if (balance == null || balance.signum() <= 0) continue;
            BigDecimal allocation = remaining.min(balance);
            Long paymentId = jdbc.queryForObject("""
                INSERT INTO payment_proofs(alicuota_id,resident_id,resident_name,amount,reference_number,bank_name,
                    proof_file_url,payment_date,status,payment_method,concepto,created_at,updated_at)
                VALUES (?,?,?,?,?,?,?,?,'PENDIENTE_VALIDACION',?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id
                """, Long.class, ((Number) row.get("id")).longValue(), body.get("residentId"), body.get("residentName"),
                allocation, reference + "-" + row.get("period"), body.getOrDefault("banco", "N/D"), body.get("comprobanteUrl"),
                Date.valueOf(paymentDate), body.getOrDefault("formaPago", "TRANSFERENCIA"), body.getOrDefault("concepto", "Pago anticipado"));
            jdbc.update("INSERT INTO payment_allocations(payment_id,alicuota_id,monto) VALUES (?,?,?)", paymentId, row.get("id"), allocation);
            created.add(one("SELECT * FROM payment_proofs WHERE id=?", paymentId));
            remaining = remaining.subtract(allocation);
            if (remaining.signum() == 0) break;
        }
        if (remaining.signum() > 0) throw conflict("El pago supera la cartera pendiente de la vivienda", null);
        return result("monto", amount, "comprobantes", created);
    }

    public Map<String, Object> createAdvance(int conjunto, Map<String, Object> body) {
        UUID vivienda = uuid(body.get("viviendaId"));
        if (vivienda == null) throw badRequest("viviendaId es obligatorio");
        BigDecimal amount = money(body, "monto");
        LocalDate date = date(body, "fechaPago", LocalDate.now());
        if (date.isAfter(LocalDate.now())) throw badRequest("La fecha de pago no puede ser futura");
        FinancialPeriodGuard.lock(jdbc, conjunto);
        FinancialPeriodGuard.requireOpen(jdbc, conjunto, date);
        try {
            Long id = jdbc.queryForObject("""
                INSERT INTO anticipos(conjunto_id,vivienda_id,monto,fecha_pago,referencia,banco,forma_pago)
                VALUES (?,?,?,?,?,?,?) RETURNING id
                """, Long.class, conjunto, vivienda, amount, Date.valueOf(date), required(body, "referencia"),
                required(body, "banco"), body.getOrDefault("formaPago", "TRANSFERENCIA"));
            return one("SELECT * FROM anticipos WHERE id=? AND conjunto_id=?", id, conjunto);
        } catch (org.springframework.dao.DuplicateKeyException ex) { throw conflict("La referencia ya existe en el conjunto", ex); }
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> advances(int conjunto, UUID vivienda) {
        return jdbc.queryForList("""
            SELECT t.id,t.monto,t.fecha_pago,t.referencia,t.banco,t.forma_pago,t.estado,t.recibo,t.revisado_at,t.motivo,
              CASE WHEN t.estado='APROBADO' THEN t.monto-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p
                WHERE p.anticipo_id=t.id AND NOT p.anulada),0) ELSE 0 END disponible
            FROM anticipos t WHERE t.conjunto_id=? AND t.vivienda_id=? ORDER BY t.fecha_pago DESC,t.id DESC
            """, conjunto, vivienda);
    }

    public Map<String, Object> reviewAdvance(int conjunto, long id, boolean approved, String actor, String reason, JsonNode config) {
        FinancialPeriodGuard.lock(jdbc, conjunto);
        var rows = jdbc.queryForList("SELECT * FROM anticipos WHERE id=? AND conjunto_id=? FOR UPDATE", id, conjunto);
        if (rows.isEmpty()) throw notFound("Anticipo no encontrado");
        var advance = rows.get(0);
        if (!"PENDIENTE".equals(advance.get("estado"))) throw conflict("El anticipo ya fue revisado", null);
        LocalDate date = ((Date) advance.get("fecha_pago")).toLocalDate();
        FinancialPeriodGuard.requireOpen(jdbc, conjunto, date);
        if (!approved && (reason == null || reason.isBlank())) throw badRequest("El motivo de rechazo es obligatorio");
        String receipt = approved ? receiptNumbers.next(conjunto, config, date) : null;
        jdbc.update("UPDATE anticipos SET estado=?,recibo=?,revisado_por=?,revisado_at=CURRENT_TIMESTAMP,motivo=? WHERE id=? AND conjunto_id=?",
                approved ? "APROBADO" : "RECHAZADO", receipt, actor, approved ? null : reason, id, conjunto);
        if (approved) {
            UUID vivienda = (UUID) advance.get("vivienda_id");
            var obligations = jdbc.queryForList("SELECT id,issue_date FROM alicuota_obligations WHERE conjunto_id=? AND vivienda_id=? AND type='ORDINARIA' AND issue_date>=? AND status<>'PAGADO' ORDER BY issue_date,id FOR UPDATE", conjunto, vivienda, Date.valueOf(date.withDayOfMonth(1)));
            for (var obligation : obligations) {
                LocalDate issue = ((Date) obligation.get("issue_date")).toLocalDate();
                if (!FinancialPeriodGuard.closed(jdbc, conjunto, YearMonth.from(issue))) applyAdvance(conjunto, vivienda, ((Number) obligation.get("id")).longValue(), issue);
            }
        }
        return one("SELECT * FROM anticipos WHERE id=? AND conjunto_id=?", id, conjunto);
    }

    private void applyAdvance(int conjunto, UUID vivienda, long obligation, LocalDate issue) {
        BigDecimal balance = jdbc.queryForObject("SELECT a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0) FROM alicuota_obligations a WHERE a.id=? AND a.conjunto_id=? AND a.vivienda_id=? FOR UPDATE", BigDecimal.class, obligation, conjunto, vivienda);
        var advances = jdbc.queryForList("""
            SELECT t.*, t.monto-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.anticipo_id=t.id AND NOT p.anulada),0) disponible
            FROM anticipos t WHERE t.conjunto_id=? AND t.vivienda_id=? AND t.estado='APROBADO' AND t.fecha_pago<=?
            ORDER BY t.fecha_pago,t.id FOR UPDATE
            """, conjunto, vivienda, Date.valueOf(issue.withDayOfMonth(1).plusMonths(1).minusDays(1)));
        for (var advance : advances) {
            BigDecimal available = (BigDecimal) advance.get("disponible");
            if (balance.signum() <= 0) break;
            if (available.signum() <= 0) continue;
            BigDecimal allocated = available.min(balance);
            long advanceId = ((Number) advance.get("id")).longValue();
            LocalDate paidOn = ((Date) advance.get("fecha_pago")).toLocalDate();
            LocalDate appliedOn = issue.isAfter(paidOn) ? issue : paidOn;
            Long proof = jdbc.queryForObject("""
                INSERT INTO payment_proofs(alicuota_id,amount,reference_number,bank_name,payment_date,status,payment_method,
                    concepto,reviewed_by,reviewed_at,created_at,updated_at,anticipo_id)
                VALUES (?,?,?,?,?,'APROBADO',?,'Aplicación de anticipo',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,?) RETURNING id
                """, Long.class, obligation, allocated, "ANT-" + advanceId + "-" + obligation, advance.get("banco"), Date.valueOf(appliedOn),
                advance.get("forma_pago"), advance.get("revisado_por"), advanceId);
            jdbc.update("INSERT INTO payment_allocations(payment_id,alicuota_id,monto) VALUES (?,?,?)", proof, obligation, allocated);
            balance = balance.subtract(allocated);
        }
        if (balance.signum() == 0) jdbc.update("UPDATE alicuota_obligations SET status='PAGADO',updated_at=CURRENT_TIMESTAMP WHERE id=? AND conjunto_id=?", obligation, conjunto);
    }

    public Map<String, Object> voidPayment(int conjunto, long id, String reason, String actor) {
        if (reason == null || reason.isBlank()) throw badRequest("El motivo de anulación es obligatorio");
        FinancialPeriodGuard.lock(jdbc, conjunto);
        List<Date> paymentDates = jdbc.queryForList("SELECT p.payment_date FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id WHERE p.id=? AND a.conjunto_id=? AND NOT p.anulada", Date.class, id, conjunto);
        if (paymentDates.isEmpty()) throw notFound("Comprobante no encontrado o ya anulado");
        FinancialPeriodGuard.requireOpen(jdbc, conjunto, paymentDates.get(0).toLocalDate());
        Boolean appliedAdvance = jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id WHERE p.id=? AND a.conjunto_id=? AND p.anticipo_id IS NOT NULL)", Boolean.class, id, conjunto);
        if (Boolean.TRUE.equals(appliedAdvance)) throw conflict("La aplicación de un anticipo no puede anularse por separado", null);
        Boolean superseded = jdbc.queryForObject("""
            SELECT EXISTS(SELECT 1 FROM payment_proofs p JOIN alicuota_obligations h ON h.id=p.alicuota_id
              JOIN acuerdos_pago a ON a.conjunto_id=h.conjunto_id AND a.vivienda_id=h.vivienda_id AND a.estado='CUMPLIDO'
                AND p.reviewed_at>=a.firmado_at AND p.payment_date>=a.firmado_at::date
              WHERE p.id=? AND h.conjunto_id=? AND EXISTS(SELECT 1 FROM acuerdos_pago n
                WHERE n.conjunto_id=a.conjunto_id AND n.vivienda_id=a.vivienda_id AND n.firmado_at>a.firmado_at
                  AND n.firmado_at>p.reviewed_at))
            """, Boolean.class, id, conjunto);
        if (Boolean.TRUE.equals(superseded)) throw conflict("El pago pertenece a un acuerdo anterior con un acuerdo posterior; requiere revisión", null);
        List<Long> obligationIds = jdbc.queryForList("""
            SELECT a.id FROM alicuota_obligations a JOIN payment_proofs p ON p.alicuota_id=a.id
            WHERE p.id=? AND a.conjunto_id=? AND NOT p.anulada FOR UPDATE OF p
            """, Long.class, id, conjunto);
        if (obligationIds.isEmpty()) throw notFound("Comprobante no encontrado o ya anulado");
        Long obligationId = obligationIds.get(0);
        jdbc.queryForObject("SELECT id FROM alicuota_obligations WHERE id=? AND conjunto_id=? FOR UPDATE", Long.class, obligationId, conjunto);
        int updated = jdbc.update("""
            UPDATE payment_proofs p SET anulada=true,motivo_anulacion=?,anulada_por=?,anulada_at=CURRENT_TIMESTAMP,status='RECHAZADO'
            FROM alicuota_obligations a WHERE p.id=? AND p.alicuota_id=a.id AND a.conjunto_id=? AND p.anulada=false
            """, reason, actor, id, conjunto);
        if (updated == 0) throw notFound("Comprobante no encontrado o ya anulado");
        jdbc.update("""
            UPDATE alicuota_obligations a SET status = CASE
              WHEN COALESCE((SELECT SUM(p.amount) FROM payment_proofs p
                  WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0) >= a.total_amount THEN 'PAGADO'
              WHEN a.late_fee > 0 THEN 'VENCIDO' ELSE 'PENDIENTE' END,
              updated_at=CURRENT_TIMESTAMP
            WHERE a.id=? AND a.conjunto_id=?
            """, obligationId, conjunto);
        reconcileAgreements(conjunto, LocalDate.now());
        return one("""
            SELECT p.*, a.conjunto_id, a.vivienda_id, a.period FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id
            WHERE p.id=? AND a.conjunto_id=?
            """, id, conjunto);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> receivables(int conjunto) {
        return jdbc.queryForList("""
            SELECT vivienda_id, MIN(due_date) primer_vencimiento,
              SUM(total_amount - COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)) saldo,
              GREATEST(0, CURRENT_DATE-MIN(due_date)) dias_mora
            FROM alicuota_obligations a WHERE conjunto_id=? AND status NOT IN ('PAGADO','ANULADO')
            GROUP BY vivienda_id HAVING SUM(total_amount - COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)) > 0
            ORDER BY saldo DESC
            """, conjunto);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> statement(int conjunto, UUID vivienda, String period) {
        requireVerifiedLegacyObligations();
        return knownStatement(conjunto, vivienda, period);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> knownStatement(int conjunto, UUID vivienda, String period) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
            SELECT a.id,a.period,a.type,a.issue_date,a.due_date,a.base_amount,a.late_fee,a.total_amount,a.status,
              COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0) pagado,
              CASE WHEN a.status='ANULADO' THEN 0 ELSE a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0) END saldo
            FROM alicuota_obligations a WHERE a.conjunto_id=? AND a.vivienda_id=? AND (?::varchar IS NULL OR a.period=?) ORDER BY a.period,a.id
            """, conjunto, vivienda, period, period);
        BigDecimal balance = rows.stream().map(r -> decimal(r.get("saldo"))).reduce(BigDecimal.ZERO, BigDecimal::add);
        return result("viviendaId", vivienda, "periodo", period, "saldo", balance, "saldoCompleto", !hasUnidentifiedObligations(), "obligaciones", rows);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> dashboardBalance(int conjunto, UUID vivienda) {
        BigDecimal known = jdbc.queryForObject("""
            SELECT COALESCE(SUM(a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p
                WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)),0)
            FROM alicuota_obligations a WHERE a.conjunto_id=? AND a.vivienda_id=? AND a.status <> 'ANULADO'
            """, BigDecimal.class, conjunto, vivienda);
        return result("saldoConocido", known, "saldoCompleto", !hasUnidentifiedObligations());
    }

    public Map<String, Object> goodStanding(int conjunto, UUID vivienda) {
        requireVerifiedLegacyObligations();
        reconcileAgreements(conjunto, LocalDate.now());
        BigDecimal balance = jdbc.queryForObject("""
            SELECT COALESCE(SUM(a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)),0)
            FROM alicuota_obligations a WHERE a.conjunto_id=? AND a.vivienda_id=? AND a.status <> 'ANULADO'
            """, BigDecimal.class, conjunto, vivienda);
        Integer restrictions = jdbc.queryForObject("SELECT COUNT(*) FROM restricciones_mora WHERE conjunto_id=? AND vivienda_id=? AND activa", Integer.class, conjunto, vivienda);
        boolean clear = balance == null || balance.signum() == 0;
        return result("viviendaId", vivienda, "saldoPendiente", balance == null ? BigDecimal.ZERO : balance,
            "restriccionesActivas", restrictions == null ? 0 : restrictions, "habilitado", clear && restrictions == 0,
            "certificado", clear && restrictions == 0 ? "CERTIFICADO DE NO ADEUDAR" : null);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> eligibility(int conjunto, UUID vivienda) {
        BigDecimal balance = jdbc.queryForObject("""
            SELECT COALESCE(SUM(a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p
                WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)),0)
            FROM alicuota_obligations a WHERE a.conjunto_id=? AND a.vivienda_id=? AND a.status <> 'ANULADO'
            """, BigDecimal.class, conjunto, vivienda);
        List<Map<String, Object>> restrictions = jdbc.queryForList(
            "SELECT id, tipo, motivo, created_at FROM restricciones_mora WHERE conjunto_id=? AND vivienda_id=? AND activa ORDER BY created_at DESC",
            conjunto, vivienda);
        boolean alDia = balance == null || balance.signum() <= 0;
        boolean bloqueaServicios = restrictions.stream().anyMatch(r -> {
            String t = String.valueOf(r.get("tipo")).toUpperCase();
            return t.contains("SERVICIO") || t.contains("RESERVA") || t.contains("AREA") || t.contains("TOTAL") || t.contains("MORA");
        });
        boolean bloqueaVoto = restrictions.stream().anyMatch(r -> {
            String t = String.valueOf(r.get("tipo")).toUpperCase();
            return t.contains("VOTO") || t.contains("ELECCION") || t.contains("TOTAL") || t.contains("MORA");
        });
        return result(
            "viviendaId", vivienda,
            "saldoPendiente", balance == null ? BigDecimal.ZERO : balance,
            "alDia", alDia,
            "restriccionesActivas", restrictions.size(),
            "restricciones", restrictions,
            "puedeReservar", !bloqueaServicios && restrictions.isEmpty(),
            "puedeVotar", alDia && !bloqueaVoto,
            "puedeSerDirectorio", alDia && !bloqueaVoto
        );
    }

    public Map<String, Object> createExternalCharge(int conjunto, Map<String, Object> body, String actor) {
        UUID vivienda = uuid(body.get("viviendaId"));
        if (vivienda == null) throw badRequest("viviendaId es obligatorio");
        String unitCode = required(body, "unitCode");
        String residentName = String.valueOf(body.getOrDefault("residentName", "Residente")).trim();
        String tipo = String.valueOf(body.getOrDefault("tipo", "DANO")).trim().toUpperCase();
        if (!List.of("DANO", "MULTA", "ALQUILER", "EXTRAORDINARIA").contains(tipo)) {
            throw badRequest("Tipo de cargo externo inválido");
        }
        BigDecimal monto = money(body, "monto");
        if (monto.signum() <= 0) throw badRequest("El monto debe ser mayor a cero");
        LocalDate issue = date(body, "fechaEmision", LocalDate.now());
        LocalDate due = date(body, "fechaVencimiento", issue.plusDays(10));
        String period = String.valueOf(body.getOrDefault("periodo", YearMonth.from(issue).toString()));
        String rubroCodigo = body.get("rubroCodigo") == null ? null : body.get("rubroCodigo").toString().trim();
        Long rubroId = null;
        if (rubroCodigo != null && !rubroCodigo.isBlank()) {
            List<Long> found = jdbc.queryForList("SELECT id FROM rubros WHERE conjunto_id=? AND codigo=? AND activo", Long.class, conjunto, rubroCodigo);
            if (!found.isEmpty()) rubroId = found.get(0);
        }
        Long id = jdbc.queryForObject("""
            INSERT INTO alicuota_obligations(
                unit_id, conjunto_id, vivienda_id, unit_code, resident_name, period, type,
                issue_date, due_date, base_amount, late_fee, total_amount, status, created_at, updated_at, rubro_id
            ) VALUES (0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'PENDIENTE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?)
            RETURNING id
            """, Long.class, conjunto, vivienda, unitCode, residentName, period, tipo,
                Date.valueOf(issue), Date.valueOf(due), monto, monto, rubroId);
        return one("SELECT * FROM alicuota_obligations WHERE id=? AND conjunto_id=?", id, conjunto);
    }

    public Map<String, Object> createAgreement(int conjunto, Map<String, Object> body, String actor) {
        UUID vivienda = uuid(body.get("viviendaId"));
        if (vivienda == null) throw badRequest("viviendaId es obligatorio");
        FinancialPeriodGuard.lock(jdbc, conjunto);
        requireVerifiedLegacyObligations();
        if (!(body.get("cuotas") instanceof List<?> cuotas) || cuotas.isEmpty()) throw badRequest("Debe registrar el cronograma de cuotas");
        if (Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM acuerdos_pago WHERE conjunto_id=? AND vivienda_id=? AND estado='VIGENTE')", Boolean.class, conjunto, vivienda)))
            throw conflict("La vivienda ya tiene un acuerdo vigente", null);
        BigDecimal total = BigDecimal.ZERO;
        LocalDate anterior = null;
        for (Object item : cuotas) {
            if (!(item instanceof Map<?, ?> cuota)) throw badRequest("Cuota inválida");
            BigDecimal monto = decimal(cuota.get("monto"));
            LocalDate fecha;
            try { fecha = LocalDate.parse(String.valueOf(cuota.get("fechaLimite"))); }
            catch (RuntimeException ex) { throw badRequest("Fecha de cuota inválida"); }
            if (monto == null || monto.signum() <= 0 || monto.stripTrailingZeros().scale() > 2 || fecha.isBefore(LocalDate.now()) || (anterior != null && !fecha.isAfter(anterior)))
                throw badRequest("Las cuotas requieren montos positivos y fechas futuras en orden");
            total = total.add(monto); anterior = fecha;
        }
        BigDecimal saldo = jdbc.queryForObject("""
            SELECT COALESCE(SUM(a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p
              WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)),0)
            FROM alicuota_obligations a WHERE a.conjunto_id=? AND a.vivienda_id=? AND a.status <> 'ANULADO'
            """, BigDecimal.class, conjunto, vivienda);
        if (saldo.signum() <= 0 || total.compareTo(saldo) > 0) throw conflict("El cronograma supera la deuda verificable de la vivienda", null);
        Long id = jdbc.queryForObject("INSERT INTO acuerdos_pago(conjunto_id,vivienda_id,firmado_por,observacion) VALUES (?,?,?,?) RETURNING id", Long.class, conjunto, vivienda, actor, body.get("observacion"));
        for (Object item : cuotas) {
            Map<?, ?> cuota = (Map<?, ?>) item;
            jdbc.update("INSERT INTO acuerdo_cuotas(acuerdo_id,monto,fecha_limite) VALUES (?,?,?)", id, decimal(cuota.get("monto")), Date.valueOf(LocalDate.parse(cuota.get("fechaLimite").toString())));
        }
        jdbc.update("UPDATE restricciones_mora SET activa=false,levantada_at=CURRENT_TIMESTAMP,acuerdo_id=? WHERE conjunto_id=? AND vivienda_id=? AND activa", id, conjunto, vivienda);
        Map<String, Object> agreement = one("SELECT * FROM acuerdos_pago WHERE id=? AND conjunto_id=?", id, conjunto);
        agreement.put("cuotas", jdbc.queryForList("SELECT id,monto,fecha_limite,estado FROM acuerdo_cuotas WHERE acuerdo_id=? ORDER BY fecha_limite,id", id));
        return agreement;
    }

    public void reconcileAgreements(int conjunto, LocalDate today) {
        FinancialPeriodGuard.lock(jdbc, conjunto);
        List<Map<String, Object>> agreements = jdbc.queryForList("SELECT id,vivienda_id,firmado_at FROM acuerdos_pago WHERE conjunto_id=? AND estado IN ('VIGENTE','CUMPLIDO') FOR UPDATE", conjunto);
        for (Map<String, Object> agreement : agreements) {
            long id = ((Number) agreement.get("id")).longValue();
            UUID vivienda = (UUID) agreement.get("vivienda_id");
            LocalDateTime signed = ((java.sql.Timestamp) agreement.get("firmado_at")).toLocalDateTime();
            var installments = jdbc.query("SELECT id,fecha_limite,monto FROM acuerdo_cuotas WHERE acuerdo_id=? ORDER BY fecha_limite,id",
                    (rs, n) -> new AgreementSchedule.Installment(rs.getLong(1), rs.getDate(2).toLocalDate(), rs.getBigDecimal(3)), id);
            if (installments.isEmpty()) continue; // Acuerdos heredados requieren revisión manual.
            var payments = jdbc.query("""
                SELECT p.payment_date,p.amount FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id
                WHERE a.conjunto_id=? AND a.vivienda_id=? AND p.status='APROBADO' AND NOT p.anulada
                  AND p.anticipo_id IS NULL
                  AND p.reviewed_at>=? AND p.payment_date>=? AND p.payment_date<=?
                  AND p.reviewed_at < COALESCE((SELECT MIN(next.firmado_at) FROM acuerdos_pago next
                    WHERE next.conjunto_id=a.conjunto_id AND next.vivienda_id=a.vivienda_id AND next.firmado_at>?), 'infinity'::timestamp)
                ORDER BY p.payment_date,p.id
                """, (rs, n) -> new AgreementSchedule.Payment(rs.getDate(1).toLocalDate(), rs.getBigDecimal(2)),
                    conjunto, vivienda, java.sql.Timestamp.valueOf(signed), Date.valueOf(signed.toLocalDate()), Date.valueOf(today), java.sql.Timestamp.valueOf(signed));
            var evaluation = AgreementSchedule.evaluate(installments, payments, today);
            for (var cuota : evaluation) jdbc.update("UPDATE acuerdo_cuotas SET estado=? WHERE id=? AND acuerdo_id=?", cuota.status(), cuota.id(), id);
            if (evaluation.stream().anyMatch(c -> "VENCIDA".equals(c.status()))) {
                jdbc.update("UPDATE acuerdos_pago SET estado='INCUMPLIDO' WHERE id=? AND conjunto_id=?", id, conjunto);
                jdbc.update("""
                    INSERT INTO restricciones_mora(conjunto_id,vivienda_id,tipo,motivo,acuerdo_id)
                    SELECT conjunto_id,vivienda_id,tipo,'Incumplimiento del acuerdo de pago',acuerdo_id
                    FROM restricciones_mora WHERE acuerdo_id=? AND conjunto_id=? AND NOT activa
                    ON CONFLICT (conjunto_id,vivienda_id,tipo) WHERE activa DO NOTHING
                    """, id, conjunto);
            } else if (evaluation.stream().allMatch(c -> "PAGADA".equals(c.status()))) {
                jdbc.update("UPDATE acuerdos_pago SET estado='CUMPLIDO' WHERE id=? AND conjunto_id=?", id, conjunto);
            } else {
                jdbc.update("UPDATE acuerdos_pago SET estado='VIGENTE' WHERE id=? AND conjunto_id=?", id, conjunto);
            }
        }
    }

    public List<Map<String, Object>> agreements(int conjunto, UUID vivienda) {
        reconcileAgreements(conjunto, LocalDate.now());
        var agreements = jdbc.queryForList("SELECT id,vivienda_id,firmado_por,firmado_at,estado,observacion FROM acuerdos_pago WHERE conjunto_id=? AND vivienda_id=? ORDER BY firmado_at DESC,id DESC", conjunto, vivienda);
        for (var agreement : agreements) agreement.put("cuotas", jdbc.queryForList("SELECT id,monto,fecha_limite,estado FROM acuerdo_cuotas WHERE acuerdo_id=? ORDER BY fecha_limite,id", agreement.get("id")));
        return agreements;
    }

    private void requireVerifiedLegacyObligations() {
        if (hasUnidentifiedObligations()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Existen obligaciones heredadas sin vivienda o conjunto verificados");
    }

    @Transactional(readOnly = true)
    public boolean hasUnidentifiedObligations() {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM alicuota_obligations WHERE conjunto_id IS NULL OR vivienda_id IS NULL)", Boolean.class));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> restrictions(int conjunto, UUID vivienda) {
        return jdbc.queryForList("""
            SELECT id, vivienda_id, tipo, motivo, activa, created_at, levantada_at, acuerdo_id
            FROM restricciones_mora
            WHERE conjunto_id=? AND vivienda_id=?
            ORDER BY activa DESC, created_at DESC, id DESC
            """, conjunto, vivienda);
    }

    public Map<String, Object> createRestriction(int conjunto, Map<String, Object> body) {
        UUID vivienda = uuid(body.get("viviendaId"));
        if (vivienda == null) throw badRequest("viviendaId es obligatorio");
        String type = body.getOrDefault("tipo", "SERVICIOS").toString();
        String reason = body.getOrDefault("motivo", "Mora pendiente").toString();
        jdbc.update("""
            INSERT INTO restricciones_mora(conjunto_id,vivienda_id,tipo,motivo)
            VALUES (?,?,?,?) ON CONFLICT (conjunto_id,vivienda_id,tipo) WHERE activa DO UPDATE SET motivo=EXCLUDED.motivo
            """, conjunto, vivienda, type, reason);
        return one("SELECT * FROM restricciones_mora WHERE conjunto_id=? AND vivienda_id=? AND tipo=? AND activa", conjunto, vivienda, type);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> collectionNotice(int conjunto, UUID vivienda) {
        requireVerifiedLegacyObligations();
        return jdbc.queryForList("""
            SELECT a.period,a.type,a.due_date,a.total_amount,
              COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0) pagado,
              a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0) saldo,
              CASE WHEN a.period=TO_CHAR(CURRENT_DATE,'YYYY-MM') THEN 'MES_ACTUAL' ELSE 'DEUDA_ANTERIOR' END clasificacion
            FROM alicuota_obligations a WHERE a.conjunto_id=? AND a.vivienda_id=?
            AND a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0) > 0
            ORDER BY a.period
            """, conjunto, vivienda);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> paymentHistory(int conjunto, UUID vivienda) {
        return jdbc.queryForList("""
            SELECT p.id,p.payment_date,p.amount,p.reference_number,p.payment_method,p.official_receipt_number,p.status,
              p.anulada,p.motivo_anulacion,a.period,a.vivienda_id
            FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id
            WHERE a.conjunto_id=? AND a.vivienda_id=? ORDER BY p.payment_date DESC,p.id DESC
            """, conjunto, vivienda);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> incomes(int conjunto) {
        return jdbc.queryForList("""
            SELECT i.id, i.rubro_id, r.codigo AS rubro_codigo, r.nombre AS rubro_nombre, r.tipo AS rubro_tipo,
              i.monto, i.concepto, i.fecha_ingreso, i.forma_pago, i.numero_recibo, i.anulada, i.motivo_anulacion
            FROM ingresos i
            JOIN rubros r ON r.id=i.rubro_id AND r.conjunto_id=i.conjunto_id
            WHERE i.conjunto_id=?
            ORDER BY i.fecha_ingreso DESC, i.id DESC
            """, conjunto);
    }

    public Map<String, Object> createIncome(int conjunto, Map<String, Object> body, String actor, JsonNode config) {
        long rubro = longValue(body, "rubroId");
        requireExists("SELECT 1 FROM rubros WHERE id=? AND conjunto_id=? AND activo AND tipo IN ('INGRESO','FONDO_RESERVA')", rubro, conjunto, "Rubro de ingreso activo no encontrado");
        LocalDate date = date(body, "fecha", LocalDate.now());
        FinancialPeriodGuard.lock(jdbc, conjunto);
        if (isClosed(conjunto, date.withDayOfMonth(1))) throw conflict("El período está cerrado", null);
        String receipt = receiptNumbers.next(conjunto, config, date);
        Long id = jdbc.queryForObject("""
            INSERT INTO ingresos(conjunto_id,rubro_id,monto,concepto,fecha_ingreso,forma_pago,numero_recibo)
            VALUES (?,?,?,?,?,?,?) RETURNING id
            """, Long.class, conjunto, rubro, money(body, "monto"), required(body, "concepto"), Date.valueOf(date),
            body.getOrDefault("formaPago", "TRANSFERENCIA"), receipt);
        String type = jdbc.queryForObject("SELECT tipo FROM rubros WHERE id=? AND conjunto_id=?", String.class, rubro, conjunto);
        if ("FONDO_RESERVA".equals(type)) jdbc.update("""
            INSERT INTO fondo_reserva_movimientos(conjunto_id,tipo,monto,concepto,fecha,ingreso_id)
            SELECT conjunto_id,'INGRESO',monto,concepto,fecha_ingreso,id FROM ingresos WHERE id=? AND conjunto_id=?
            """, id, conjunto);
        return one("SELECT * FROM ingresos WHERE id=? AND conjunto_id=?", id, conjunto);
    }

    public Map<String, Object> voidIncome(int conjunto, long id, String reason, String actor) {
        if (reason == null || reason.isBlank()) throw badRequest("El motivo de anulación es obligatorio");
        FinancialPeriodGuard.lock(jdbc, conjunto);
        List<Date> dates = jdbc.queryForList("SELECT fecha_ingreso FROM ingresos WHERE id=? AND conjunto_id=? AND NOT anulada", Date.class, id, conjunto);
        if (dates.isEmpty()) throw notFound("Ingreso no encontrado o ya anulado");
        FinancialPeriodGuard.requireOpen(jdbc, conjunto, dates.get(0).toLocalDate());
        Map<String, Object> income = one("SELECT i.monto,r.tipo FROM ingresos i JOIN rubros r ON r.id=i.rubro_id AND r.conjunto_id=i.conjunto_id WHERE i.id=? AND i.conjunto_id=?", id, conjunto);
        if ("FONDO_RESERVA".equals(income.get("tipo"))) {
            BigDecimal balance = ReserveFund.balance(jdbc, conjunto);
            if (balance == null) throw conflict("El fondo de reserva tiene movimientos históricos sin conciliar", null);
            BigDecimal amount = (BigDecimal) income.get("monto");
            if (!ReserveFund.canWithdraw(jdbc, conjunto, amount, dates.get(0).toLocalDate())) throw conflict("No se puede anular: el fondo no tiene saldo suficiente", null);
            String concept = "Anulación de ingreso: " + reason;
            jdbc.update("INSERT INTO fondo_reserva_movimientos(conjunto_id,tipo,monto,concepto,fecha,ingreso_id) VALUES (?,'EGRESO',?,?,?,?)",
                    conjunto, amount, concept.substring(0, Math.min(250, concept.length())), dates.get(0), id);
        }
        if (jdbc.update("UPDATE ingresos SET anulada=true,motivo_anulacion=?,anulada_por=?,anulada_at=CURRENT_TIMESTAMP WHERE id=? AND conjunto_id=? AND NOT anulada", reason, actor, id, conjunto) == 0)
            throw notFound("Ingreso no encontrado o ya anulado");
        return one("SELECT * FROM ingresos WHERE id=? AND conjunto_id=?", id, conjunto);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> periodicReport(int conjunto, LocalDate from, LocalDate to) {
        BigDecimal income = scalar("SELECT COALESCE(SUM(monto),0) FROM ingresos WHERE conjunto_id=? AND NOT anulada AND fecha_ingreso BETWEEN ? AND ?", conjunto, Date.valueOf(from), Date.valueOf(to));
        BigDecimal expenses = scalar("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE conjunto_id=? AND approval_status='APROBADO' AND expense_date BETWEEN ? AND ?", conjunto, Date.valueOf(from), Date.valueOf(to));
        BigDecimal direct = scalar("SELECT COALESCE(SUM(p.amount),0) FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id WHERE a.conjunto_id=? AND p.status='APROBADO' AND NOT p.anulada AND p.anticipo_id IS NULL AND p.payment_date BETWEEN ? AND ?", conjunto, Date.valueOf(from), Date.valueOf(to));
        BigDecimal advances = scalar("SELECT COALESCE(SUM(monto),0) FROM anticipos WHERE conjunto_id=? AND estado='APROBADO' AND fecha_pago BETWEEN ? AND ?", conjunto, Date.valueOf(from), Date.valueOf(to));
        BigDecimal collected = direct.add(advances);
        BigDecimal portfolio = scalar("SELECT COALESCE(SUM(a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)),0) FROM alicuota_obligations a WHERE a.conjunto_id=? AND a.status <> 'PAGADO'", conjunto);
        return result("desde", from, "hasta", to, "ingresos", income, "pagosExpensas", collected, "anticipos", advances, "egresosAprobados", expenses, "balance", income.add(collected).subtract(expenses), "cartera", portfolio);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> byHome(int conjunto, String period) {
        return jdbc.queryForList("""
          SELECT a.vivienda_id,a.period,COUNT(*) obligaciones,SUM(a.total_amount) generado,
            SUM(COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)) pagado,
            SUM(a.total_amount-COALESCE((SELECT SUM(p.amount) FROM payment_proofs p WHERE p.alicuota_id=a.id AND p.status='APROBADO' AND NOT p.anulada),0)) pendiente
          FROM alicuota_obligations a WHERE a.conjunto_id=? AND (?::varchar IS NULL OR a.period=?) GROUP BY a.vivienda_id,a.period ORDER BY a.period,a.vivienda_id
          """, conjunto, period, period);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> byRubro(int conjunto, LocalDate from, LocalDate to) {
        return jdbc.queryForList("""
          SELECT r.id,r.codigo,r.nombre,r.tipo,
            COALESCE((SELECT SUM(i.monto) FROM ingresos i WHERE i.rubro_id=r.id AND i.conjunto_id=? AND NOT i.anulada AND i.fecha_ingreso BETWEEN ? AND ?),0)
            + COALESCE((SELECT SUM(p.amount) FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id
                WHERE a.rubro_id=r.id AND a.conjunto_id=? AND p.status='APROBADO' AND NOT p.anulada AND p.anticipo_id IS NULL AND p.payment_date BETWEEN ? AND ?),0) ingresos,
            COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.rubro_id=r.id AND e.conjunto_id=? AND e.approval_status='APROBADO' AND e.expense_date BETWEEN ? AND ?),0) egresos
          FROM rubros r WHERE r.conjunto_id=?
          UNION ALL
          SELECT NULL::bigint,'ANTICIPOS','Anticipos recibidos sin rubro','INGRESO',SUM(t.monto),0::numeric
          FROM anticipos t WHERE t.conjunto_id=? AND t.estado='APROBADO' AND t.fecha_pago BETWEEN ? AND ? HAVING COUNT(*)>0
          ORDER BY codigo
          """, conjunto, Date.valueOf(from), Date.valueOf(to), conjunto, Date.valueOf(from), Date.valueOf(to), conjunto, Date.valueOf(from), Date.valueOf(to), conjunto, conjunto, Date.valueOf(from), Date.valueOf(to));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> budgetVsExecuted(int conjunto, int year) {
        return jdbc.queryForList("""
          SELECT r.codigo,r.nombre,l.monto presupuesto,
            COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.rubro_id=r.id AND e.conjunto_id=? AND e.approval_status='APROBADO' AND EXTRACT(YEAR FROM e.expense_date)=?),0) ejecutado,
            l.monto-COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.rubro_id=r.id AND e.conjunto_id=? AND e.approval_status='APROBADO' AND EXTRACT(YEAR FROM e.expense_date)=?),0) variacion,
            ROUND(100 * (l.monto-COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.rubro_id=r.id AND e.conjunto_id=? AND e.approval_status='APROBADO' AND EXTRACT(YEAR FROM e.expense_date)=?),0)) / NULLIF(l.monto,0),2) variacion_pct
          FROM presupuesto_lineas l JOIN presupuestos_anuales p ON p.id=l.presupuesto_id JOIN rubros r ON r.id=l.rubro_id
          WHERE p.conjunto_id=? AND p.anio=? ORDER BY r.codigo
          """, conjunto, year, conjunto, year, conjunto, year, conjunto, year);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> journal(int conjunto, LocalDate from, LocalDate to) {
        return jdbc.queryForList("""
          SELECT fecha, tipo, concepto, monto, rubro_id, referencia FROM (
            SELECT i.fecha_ingreso fecha,'INGRESO' tipo,i.concepto,i.monto,i.rubro_id,i.numero_recibo referencia FROM ingresos i WHERE i.conjunto_id=? AND NOT i.anulada AND i.fecha_ingreso BETWEEN ? AND ?
            UNION ALL
            SELECT p.payment_date,'COBRO_EXPENSA',COALESCE(p.concepto,'Pago de expensa'),p.amount,a.rubro_id,p.official_receipt_number FROM payment_proofs p JOIN alicuota_obligations a ON a.id=p.alicuota_id WHERE a.conjunto_id=? AND p.status='APROBADO' AND NOT p.anulada AND p.anticipo_id IS NULL AND p.payment_date BETWEEN ? AND ?
            UNION ALL
            SELECT t.fecha_pago,'ANTICIPO','Pago anticipado',t.monto,NULL::bigint,t.recibo FROM anticipos t WHERE t.conjunto_id=? AND t.estado='APROBADO' AND t.fecha_pago BETWEEN ? AND ?
            UNION ALL
            SELECT e.expense_date,'EGRESO',e.description,e.amount,e.rubro_id,COALESCE(e.expense_number,e.invoice_number) FROM expenses e WHERE e.conjunto_id=? AND e.approval_status='APROBADO' AND e.expense_date BETWEEN ? AND ?
          ) x ORDER BY fecha,tipo
          """, conjunto, Date.valueOf(from), Date.valueOf(to), conjunto, Date.valueOf(from), Date.valueOf(to), conjunto, Date.valueOf(from), Date.valueOf(to), conjunto, Date.valueOf(from), Date.valueOf(to));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> annualReport(int conjunto, int year) {
        return periodicReport(conjunto, LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31));
    }

    private boolean isClosed(int conjunto, LocalDate month) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM cierres_mensuales WHERE conjunto_id=? AND periodo=?", Integer.class, conjunto, Date.valueOf(month.withDayOfMonth(1)));
        return count != null && count > 0;
    }

    private Map<String, Object> one(String sql, Object... args) {
        try { return jdbc.queryForMap(sql, args); } catch (DataAccessException ex) { throw notFound("Registro no encontrado"); }
    }

    private void requireExists(String sql, Object a, Object b, String message) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM (" + sql + ") x", Integer.class, a, b);
        if (count == null || count == 0) throw notFound(message);
    }

    private BigDecimal scalar(String sql, Object... args) {
        BigDecimal value = jdbc.queryForObject(sql, BigDecimal.class, args);
        return value == null ? BigDecimal.ZERO : value;
    }

    private Map<String, Object> result(Object... values) {
        Map<String, Object> result = new LinkedHashMap<>();
        for (int i = 0; i + 1 < values.length; i += 2) result.put(values[i].toString(), values[i + 1]);
        return result;
    }

    private String required(Map<String, Object> body, String key) {
        Object value = body.get(key);
        if (value == null || value.toString().isBlank()) throw badRequest(key + " es obligatorio");
        return value.toString();
    }

    private BigDecimal money(Map<String, Object> body, String key) {
        BigDecimal value = decimal(body.get(key));
        if (value == null || value.signum() <= 0) throw badRequest(key + " debe ser mayor que cero");
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal decimal(Object value) {
        if (value == null) return null;
        try { return new BigDecimal(value.toString()); } catch (RuntimeException ex) { throw badRequest("Valor numérico inválido"); }
    }

    private int integer(Map<String, Object> body, String key, int fallback) {
        Object value = body.get(key); return value == null ? fallback : Integer.parseInt(value.toString());
    }
    private long longValue(Map<String, Object> body, String key) { return longValue(body, key, 0); }
    private long longValue(Map<String, Object> body, String key, long fallback) { Object value = body.get(key); return value == null ? fallback : Long.parseLong(value.toString()); }
    private Long optionalLong(Map<String, Object> body, String key) { Object value = body.get(key); return value == null ? null : Long.valueOf(value.toString()); }
    private LocalDate date(Map<String, Object> body, String key, LocalDate fallback) { Object value = body.get(key); return value == null ? fallback : LocalDate.parse(value.toString()); }
    private UUID uuid(Object value) { if (value == null || value.toString().isBlank()) return null; try { return UUID.fromString(value.toString()); } catch (RuntimeException ex) { throw badRequest("viviendaId inválido"); } }
    private ResponseStatusException badRequest(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private ResponseStatusException notFound(String message) { return new ResponseStatusException(HttpStatus.NOT_FOUND, message); }
    private ResponseStatusException conflict(String message, Throwable cause) { return cause == null ? new ResponseStatusException(HttpStatus.CONFLICT, message) : new ResponseStatusException(HttpStatus.CONFLICT, message, cause); }
}
