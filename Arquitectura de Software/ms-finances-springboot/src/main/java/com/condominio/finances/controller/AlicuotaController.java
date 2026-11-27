package com.condominio.finances.controller;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.dto.CreateAlicuotaDTO;
import com.condominio.finances.service.FinancesService;
import com.condominio.finances.service.ConjuntoAuthorization;
import com.condominio.finances.service.ViviendaWriteLock;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/alicuotas")
@CrossOrigin(origins = "*")
public class AlicuotaController {

    private final FinancesService financesService;
    private final ConjuntoAuthorization conjuntoAuthorization;
    private final ViviendaWriteLock viviendaWriteLock;

    public AlicuotaController(FinancesService financesService, ConjuntoAuthorization conjuntoAuthorization, ViviendaWriteLock viviendaWriteLock) {
        this.financesService = financesService;
        this.conjuntoAuthorization = conjuntoAuthorization;
        this.viviendaWriteLock = viviendaWriteLock;
    }

    @GetMapping
    public ResponseEntity<List<AlicuotaObligation>> getAllAlicuotas(@RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = conjuntoAuthorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId();
        return ResponseEntity.ok(financesService.getAllAlicuotas(conjuntoId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AlicuotaObligation> getAlicuotaById(@PathVariable Long id, @RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = conjuntoAuthorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId();
        return ResponseEntity.ok(financesService.getAlicuotaById(id, conjuntoId));
    }

    @GetMapping("/unit/{unitId}")
    public ResponseEntity<List<AlicuotaObligation>> getByUnit(@PathVariable Long unitId, @RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = conjuntoAuthorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId();
        return ResponseEntity.ok(financesService.getAlicuotasByUnit(unitId, conjuntoId));
    }

    @GetMapping("/resident/{residentId}")
    public ResponseEntity<List<AlicuotaObligation>> getByResident(@PathVariable Long residentId, @RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = conjuntoAuthorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE").conjuntoId();
        return ResponseEntity.ok(financesService.getAlicuotasByResident(residentId, conjuntoId));
    }

    @PostMapping
    public ResponseEntity<AlicuotaObligation> createAlicuota(@Valid @RequestBody CreateAlicuotaDTO dto,
            @RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = conjuntoAuthorization.verifyAdmin(token, dto.viviendaId());
        AlicuotaObligation created = viviendaWriteLock.execute(conjuntoId, dto.viviendaId(),
                () -> financesService.createAlicuota(dto, conjuntoId));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/apply-late-fees")
    public ResponseEntity<Map<String, Object>> applyLateFees(@RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = conjuntoAuthorization.verifyActiveAdmin(token);
        int updated = financesService.applyLateFees(conjuntoId, conjuntoAuthorization.configuracion(token));
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Mora calculada con los parámetros del conjunto",
                "affectedObligations", updated
        ));
    }
}

