package com.condominio.finances.controller;

import com.condominio.finances.service.ConjuntoAuthorization;
import com.condominio.finances.service.Sprint2FinanceService;
import com.condominio.finances.service.ViviendaWriteLock;
import com.condominio.finances.service.FinancialPeriodGuard;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** API financiera del sprint 2 (RF-17 a RF-46). */
@RestController
@RequestMapping("/api/v1/sprint2")
@CrossOrigin(origins = "*")
public class Sprint2FinanceController {
    private final Sprint2FinanceService service;
    private final ConjuntoAuthorization authorization;
    private final ObjectMapper mapper;
    private final ViviendaWriteLock viviendaWriteLock;

    public Sprint2FinanceController(Sprint2FinanceService service, ConjuntoAuthorization authorization, ObjectMapper mapper, ViviendaWriteLock viviendaWriteLock) {
        this.service = service;
        this.authorization = authorization;
        this.mapper = mapper;
        this.viviendaWriteLock = viviendaWriteLock;
    }

    @GetMapping("/presupuestos")
    public List<Map<String, Object>> budgets(@RequestHeader("Authorization") String token) {
        return service.budgets(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId());
    }

    @PostMapping("/presupuestos")
    public Map<String, Object> createBudget(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.createBudget(actor.conjuntoId(), body, actor.username());
    }

    @PutMapping("/presupuestos/{id}/lineas")
    public Map<String, Object> budgetLine(@PathVariable long id, @RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        return service.addBudgetLine(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), id, body);
    }

    @GetMapping("/rubros")
    public List<Map<String, Object>> rubros(@RequestHeader("Authorization") String token) {
        return service.rubros(user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO").conjuntoId());
    }

    @PostMapping("/rubros")
    public Map<String, Object> createRubro(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        return service.createRubro(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), body);
    }

    @PatchMapping("/rubros/{id}")
    public Map<String, Object> setRubro(@PathVariable long id, @RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        boolean active = Boolean.parseBoolean(String.valueOf(body.getOrDefault("activo", true)));
        return service.setRubroActive(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), id, active);
    }

    @PostMapping("/expensas/generar")
    public Map<String, Object> generateExpensas(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        var viviendas = homes(token, body);
        var payload = new java.util.LinkedHashMap<>(body);
        if (payload.get("fechaVencimiento") == null || payload.get("fechaVencimiento").toString().isBlank()) {
            var period = FinancialPeriodGuard.parse(String.valueOf(payload.get("periodo")));
            var issue = period.atDay(1);
            JsonNode selected = null;
            LocalDate start = null;
            for (JsonNode version : authorization.configuracion(token)) {
                LocalDate effective;
                try { effective = LocalDate.parse(version.path("vigente_desde").asText()); }
                catch (RuntimeException ex) { throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, "Configuración de cobros inválida", ex); }
                if (!effective.isAfter(issue) && (start == null || effective.isAfter(start))) { selected = version; start = effective; }
            }
            int day = selected == null ? 0 : selected.path("datos").path("cobro").path("dia_limite").asInt(0);
            if (day < 1 || day > 31) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT, "Configure el día límite de cobro o indique una fecha de vencimiento");
            payload.put("fechaVencimiento", period.atDay(Math.min(day, period.lengthOfMonth())).toString());
        }
        var ids = viviendas.stream().map(home -> requiredHome(Map.of("viviendaId", home.get("id")))).toList();
        return viviendaWriteLock.executeAll(actor.conjuntoId(), ids,
                () -> service.generateExpensas(actor.conjuntoId(), payload, viviendas, actor.username()));
    }

    @GetMapping("/expensas/extraordinarias")
    public List<Map<String, Object>> extraordinaryList(@RequestHeader("Authorization") String token) {
        return service.extraordinaryList(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId());
    }

    @PostMapping("/expensas/extraordinarias")
    public Map<String, Object> extraordinary(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        UUID viviendaId;
        try { viviendaId = UUID.fromString(String.valueOf(body.get("viviendaId"))); }
        catch (RuntimeException ex) { throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Seleccione una vivienda válida"); }
        authorization.verifyFinancialHome(token, viviendaId);
        return viviendaWriteLock.execute(actor.conjuntoId(), viviendaId,
                () -> service.createExtraordinary(actor.conjuntoId(), body, actor.username()));
    }

    @PostMapping("/cierres/{periodo}")
    public Map<String, Object> close(@PathVariable String periodo, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.closeMonth(actor.conjuntoId(), periodo, actor.username(), authorization.configuracion(token));
    }

    @PostMapping("/pagos/distribuir")
    public List<Map<String, Object>> registerPayment(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        UUID viviendaId;
        try { viviendaId = UUID.fromString(String.valueOf(body.get("viviendaId"))); }
        catch (RuntimeException ex) { throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "viviendaId inválido"); }
        return (List<Map<String, Object>>) service.registerPayment(authorization.verifyFinancialHome(token, viviendaId), body).get("comprobantes");
    }

    @PostMapping("/anticipos")
    public Map<String, Object> createAdvance(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        UUID vivienda = requiredHome(body);
        return service.createAdvance(authorization.verifyFinancialHome(token, vivienda), body);
    }

    @GetMapping("/cartera/{viviendaId}/anticipos")
    public List<Map<String, Object>> advances(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.advances(authorization.verifyFinancialHome(token, viviendaId), viviendaId);
    }

    @PostMapping("/anticipos/{id}/revisar")
    public Map<String, Object> reviewAdvance(@PathVariable long id, @RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        Object decision = body.get("aprobado");
        if (!(decision instanceof Boolean approved)) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Indique si se aprueba el anticipo");
        return service.reviewAdvance(actor.conjuntoId(), id, approved, actor.username(), String.valueOf(body.getOrDefault("motivo", "")), authorization.configuracion(token));
    }

    @PostMapping("/pagos/{id}/anular")
    public Map<String, Object> voidPayment(@PathVariable long id, @RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.voidPayment(actor.conjuntoId(), id, String.valueOf(body.getOrDefault("motivo", "")), actor.username());
    }

    @GetMapping("/cartera")
    public List<Map<String, Object>> receivables(@RequestHeader("Authorization") String token) {
        return service.receivables(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId());
    }

    @GetMapping("/integridad")
    public Map<String, Boolean> dataIntegrity(@RequestHeader("Authorization") String token) {
        user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return Map.of("obligacionesSinIdentificar", service.hasUnidentifiedObligations());
    }

    @GetMapping("/cartera/{viviendaId}/estado")
    public Map<String, Object> statement(@PathVariable UUID viviendaId, @RequestParam(required = false) String periodo, @RequestHeader("Authorization") String token) {
        return service.statement(authorization.verifyFinancialHome(token, viviendaId), viviendaId, periodo);
    }

    @GetMapping("/cartera/{viviendaId}/resumen")
    public Map<String, Object> dashboardBalance(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.dashboardBalance(authorization.verifyFinancialHome(token, viviendaId), viviendaId);
    }

    @GetMapping("/cartera/{viviendaId}/conocidas")
    public Map<String, Object> knownStatement(@PathVariable UUID viviendaId, @RequestParam(required = false) String periodo, @RequestHeader("Authorization") String token) {
        return service.knownStatement(authorization.verifyFinancialHome(token, viviendaId), viviendaId, periodo);
    }

    @GetMapping("/cartera/{viviendaId}/aviso")
    public List<Map<String, Object>> notice(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.collectionNotice(authorization.verifyFinancialHome(token, viviendaId), viviendaId);
    }

    @GetMapping("/cartera/{viviendaId}/historial")
    public List<Map<String, Object>> history(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.paymentHistory(authorization.verifyFinancialHome(token, viviendaId), viviendaId);
    }

    @GetMapping("/cartera/{viviendaId}/certificado")
    public Map<String, Object> certificate(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.goodStanding(authorization.verifyFinancialHome(token, viviendaId), viviendaId);
    }

    @GetMapping("/cartera/{viviendaId}/elegibilidad")
    public Map<String, Object> eligibility(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        return service.eligibility(actor.conjuntoId(), viviendaId);
    }

    @PostMapping("/cargos-externos")
    public Map<String, Object> externalCharge(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        return service.createExternalCharge(actor.conjuntoId(), body, actor.username());
    }

    @GetMapping("/cartera/{viviendaId}/restricciones")
    public List<Map<String, Object>> restrictions(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.restrictions(authorization.verifyFinancialHome(token, viviendaId), viviendaId);
    }

    @PostMapping("/cartera/restricciones")
    public Map<String, Object> restriction(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        authorization.verifyFinancialHome(token, requiredHome(body));
        return service.createRestriction(actor.conjuntoId(), body);
    }

    @PostMapping("/cartera/acuerdos")
    public Map<String, Object> agreement(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        authorization.verifyFinancialHome(token, requiredHome(body));
        return service.createAgreement(actor.conjuntoId(), body, actor.username());
    }

    @GetMapping("/cartera/{viviendaId}/acuerdos")
    public List<Map<String, Object>> agreements(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.agreements(authorization.verifyFinancialHome(token, viviendaId), viviendaId);
    }

    @GetMapping("/ingresos")
    public List<Map<String, Object>> incomes(@RequestHeader("Authorization") String token) {
        return service.incomes(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId());
    }

    @PostMapping("/ingresos")
    public Map<String, Object> income(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.createIncome(actor.conjuntoId(), body, actor.username(), authorization.configuracion(token));
    }

    @PostMapping("/ingresos/{id}/anular")
    public Map<String, Object> voidIncome(@PathVariable long id, @RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.voidIncome(actor.conjuntoId(), id, String.valueOf(body.getOrDefault("motivo", "")), actor.username());
    }

    @GetMapping("/reportes/periodico")
    public Map<String, Object> periodic(@RequestParam String desde, @RequestParam String hasta, @RequestHeader("Authorization") String token) {
        return service.periodicReport(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), LocalDate.parse(desde), LocalDate.parse(hasta));
    }

    @GetMapping("/reportes/viviendas")
    public List<Map<String, Object>> homeReport(@RequestParam(required = false) String periodo, @RequestHeader("Authorization") String token) {
        return service.byHome(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), periodo);
    }

    @GetMapping(value = "/reportes/rubros", produces = "text/csv")
    public ResponseEntity<String> rubroReport(@RequestParam String desde, @RequestParam String hasta, @RequestHeader("Authorization") String token) {
        var rows = service.byRubro(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), LocalDate.parse(desde), LocalDate.parse(hasta));
        StringBuilder csv = new StringBuilder("codigo,nombre,tipo,ingresos,egresos\n");
        rows.forEach(row -> csv.append(csv(row.get("codigo"))).append(',').append(csv(row.get("nombre"))).append(',')
            .append(csv(row.get("tipo"))).append(',').append(csv(row.get("ingresos"))).append(',').append(csv(row.get("egresos"))).append('\n'));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=informe-rubros.csv").contentType(MediaType.parseMediaType("text/csv")).body(csv.toString());
    }

    @GetMapping("/reportes/rubros/resumen")
    public List<Map<String, Object>> rubroSummary(@RequestParam String desde, @RequestParam String hasta, @RequestHeader("Authorization") String token) {
        return service.byRubro(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), LocalDate.parse(desde), LocalDate.parse(hasta));
    }

    @GetMapping("/reportes/presupuesto")
    public List<Map<String, Object>> budgetReport(@RequestParam int anio, @RequestHeader("Authorization") String token) {
        return service.budgetVsExecuted(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), anio);
    }

    @GetMapping("/reportes/diario")
    public List<Map<String, Object>> journal(@RequestParam String desde, @RequestParam String hasta, @RequestHeader("Authorization") String token) {
        return service.journal(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), LocalDate.parse(desde), LocalDate.parse(hasta));
    }

    @GetMapping("/reportes/anual")
    public Map<String, Object> annual(@RequestParam int anio, @RequestHeader("Authorization") String token) {
        return service.annualReport(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), anio);
    }

    private ConjuntoAuthorization.ActiveUser user(String token, String... roles) { return authorization.verifyActiveUser(token, roles); }

    private UUID requiredHome(Map<String, Object> body) {
        try { return UUID.fromString(String.valueOf(body.get("viviendaId"))); }
        catch (RuntimeException ex) { throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Seleccione una vivienda válida"); }
    }

    private List<Map<String, Object>> homes(String token, Map<String, Object> body) {
        JsonNode nodes = authorization.viviendas(token);
        List<Map<String, Object>> result = new ArrayList<>();
        String selected = body.get("viviendaId") == null ? null : body.get("viviendaId").toString();
        nodes.forEach(node -> {
            if (node.path("activa").asBoolean(false) && (selected == null || selected.equals(node.path("id").asText())))
                result.add(mapper.convertValue(node, Map.class));
        });
        if (selected != null && result.isEmpty()) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Vivienda activa no encontrada en el conjunto");
        if (result.isEmpty()) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT, "No hay viviendas activas para generar expensas");
        return result;
    }

    private String csv(Object value) {
        if (value == null) return "";
        String text = value.toString().replace("\"", "\"\"");
        return text.contains(",") || text.contains("\"") || text.contains("\n") || text.contains("\r") ? "\"" + text + "\"" : text;
    }
}
