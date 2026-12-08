package com.condominio.finances.controller;

import com.condominio.finances.service.ConjuntoAuthorization;
import com.condominio.finances.service.MultasService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** API Sprint 3 (HU-09): Multas y sanciones (RF-59 a RF-63). */
@RestController
@RequestMapping("/api/v1/multas")
@CrossOrigin(origins = "*")
public class MultasController {
    private final MultasService service;
    private final ConjuntoAuthorization authorization;

    public MultasController(MultasService service, ConjuntoAuthorization authorization) {
        this.service = service;
        this.authorization = authorization;
    }

    @GetMapping("/catalogo")
    public List<Map<String, Object>> listarCatalogo(@RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        return service.listarCatalogo(actor.conjuntoId());
    }

    @PostMapping("/catalogo")
    public Map<String, Object> crearCatalogo(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE");
        return service.crearCatalogo(actor.conjuntoId(), body);
    }

    @PatchMapping("/catalogo/{id}")
    public Map<String, Object> estadoCatalogo(@PathVariable long id, @RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE");
        boolean activo = Boolean.parseBoolean(String.valueOf(body.getOrDefault("activo", true)));
        return service.cambiarEstadoCatalogo(actor.conjuntoId(), id, activo);
    }

    @GetMapping("/amonestaciones")
    public List<Map<String, Object>> listarAmonestaciones(
            @RequestParam(required = false) UUID viviendaId,
            @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        if (isResidentOnly(actor) && viviendaId != null) {
            authorization.verifyFinancialHome(token, viviendaId);
        }
        return service.listarAmonestaciones(actor.conjuntoId(), viviendaId);
    }

    @PostMapping("/amonestaciones")
    public Map<String, Object> registrarAmonestacion(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO");
        return service.registrarAmonestacion(actor.conjuntoId(), body, actor.username());
    }

    @GetMapping
    public List<Map<String, Object>> listarMultas(
            @RequestParam(required = false) UUID viviendaId,
            @RequestParam(required = false) Long catalogoMultaId,
            @RequestParam(required = false) String estado,
            @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        if (isResidentOnly(actor)) {
            if (viviendaId != null) {
                authorization.verifyFinancialHome(token, viviendaId);
                return service.listarMultas(actor.conjuntoId(), viviendaId, catalogoMultaId, estado);
            }
            var myHomes = authorization.viviendasPropias(token);
            java.util.Set<String> allowed = new java.util.HashSet<>();
            for (var h : myHomes) allowed.add(h.path("id").asText());
            return service.listarMultas(actor.conjuntoId(), null, catalogoMultaId, estado).stream()
                .filter(m -> allowed.contains(String.valueOf(m.get("vivienda_id"))))
                .toList();
        }
        return service.listarMultas(actor.conjuntoId(), viviendaId, catalogoMultaId, estado);
    }

    @PostMapping
    public Map<String, Object> registrarMulta(@RequestBody Map<String, Object> body, @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO");
        return service.registrarMulta(actor.conjuntoId(), body, actor.username());
    }

    @PostMapping("/{id}/justificaciones")
    public Map<String, Object> presentarJustificacion(
            @PathVariable long id,
            @RequestBody Map<String, Object> body,
            @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        return service.presentarJustificacion(actor.conjuntoId(), id, body, actor.username());
    }

    @PatchMapping("/justificaciones/{id}/resolver")
    public Map<String, Object> resolverJustificacion(
            @PathVariable long id,
            @RequestBody Map<String, Object> body,
            @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE");
        return service.resolverJustificacion(actor.conjuntoId(), id, body, actor.username());
    }

    @PostMapping("/{id}/anular")
    public Map<String, Object> anularMulta(
            @PathVariable long id,
            @RequestBody Map<String, Object> body,
            @RequestHeader("Authorization") String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE");
        return service.anularMultaDirecta(actor.conjuntoId(), id, body, actor.username());
    }

    private static boolean isResidentOnly(ConjuntoAuthorization.ActiveUser actor) {
        return actor.roles().stream().noneMatch(r -> List.of("ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO").contains(r));
    }
}
