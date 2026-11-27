package com.condominio.finances.controller;

import com.condominio.finances.service.ConjuntoAuthorization;
import com.condominio.finances.service.Sprint2FinanceService;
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

    public Sprint2FinanceController(Sprint2FinanceService service, ConjuntoAuthorization authorization, ObjectMapper mapper) {
        this.service = service;
        this.authorization = authorization;
        this.mapper = mapper;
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
        return service.generateExpensas(actor.conjuntoId(), body, homes(token, body), actor.username());
    }

    @PostMapping("/expensas/extraordinarias")
    public Map<String, Object> extraordinary(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.createExtraordinary(actor.conjuntoId(), body, actor.username());
    }

    @PostMapping("/cierres/{periodo}")
    public Map<String, Object> close(@PathVariable String periodo, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.closeMonth(actor.conjuntoId(), periodo, actor.username());
    }

    @PostMapping("/pagos/distribuir")
    public List<Map<String, Object>> registerPayment(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        return (List<Map<String, Object>>) service.registerPayment(user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId(), body).get("comprobantes");
    }

    @PostMapping("/pagos/{id}/anular")
    public Map<String, Object> voidPayment(@PathVariable long id, @RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.voidPayment(actor.conjuntoId(), id, String.valueOf(body.getOrDefault("motivo", "")), actor.username());
    }

    @GetMapping("/cartera")
    public List<Map<String, Object>> receivables(@RequestHeader("Authorization") String token) {
        return service.receivables(user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO").conjuntoId());
    }

    @GetMapping("/cartera/{viviendaId}/estado")
    public Map<String, Object> statement(@PathVariable UUID viviendaId, @RequestParam(required = false) String periodo, @RequestHeader("Authorization") String token) {
        return service.statement(user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId(), viviendaId, periodo);
    }

    @GetMapping("/cartera/{viviendaId}/aviso")
    public List<Map<String, Object>> notice(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.collectionNotice(user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId(), viviendaId);
    }

    @GetMapping("/cartera/{viviendaId}/historial")
    public List<Map<String, Object>> history(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.paymentHistory(user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId(), viviendaId);
    }

    @GetMapping("/cartera/{viviendaId}/certificado")
    public Map<String, Object> certificate(@PathVariable UUID viviendaId, @RequestHeader("Authorization") String token) {
        return service.goodStanding(user(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId(), viviendaId);
    }

    @PostMapping("/cartera/restricciones")
    public Map<String, Object> restriction(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        return service.createRestriction(user(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId(), body);
    }

    @PostMapping("/cartera/acuerdos")
    public Map<String, Object> agreement(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = user(token, "ADMIN", "PRESIDENTE", "TESORERO");
        return service.createAgreement(actor.conjuntoId(), body, actor.username());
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

    private List<Map<String, Object>> homes(String token, Map<String, Object> body) {
        if (body.get("viviendaId") != null) return List.of(body);
        JsonNode nodes = authorization.viviendas(token);
        List<Map<String, Object>> result = new ArrayList<>();
        nodes.forEach(node -> result.add(mapper.convertValue(node, Map.class)));
        return result;
    }

    private String csv(Object value) {
        if (value == null) return "";
        String text = value.toString().replace("\"", "\"\"");
        return text.contains(",") ? "\"" + text + "\"" : text;
    }
}
