package com.condominio.finances.controller;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.dto.CreateAlicuotaDTO;
import com.condominio.finances.service.FinancesService;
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

    public AlicuotaController(FinancesService financesService) {
        this.financesService = financesService;
    }

    @GetMapping
    public ResponseEntity<List<AlicuotaObligation>> getAllAlicuotas() {
        return ResponseEntity.ok(financesService.getAllAlicuotas());
    }

    @GetMapping("/{id}")
    public ResponseEntity<AlicuotaObligation> getAlicuotaById(@PathVariable Long id) {
        return ResponseEntity.ok(financesService.getAlicuotaById(id));
    }

    @GetMapping("/unit/{unitId}")
    public ResponseEntity<List<AlicuotaObligation>> getByUnit(@PathVariable Long unitId) {
        return ResponseEntity.ok(financesService.getAlicuotasByUnit(unitId));
    }

    @GetMapping("/resident/{residentId}")
    public ResponseEntity<List<AlicuotaObligation>> getByResident(@PathVariable Long residentId) {
        return ResponseEntity.ok(financesService.getAlicuotasByResident(residentId));
    }

    @PostMapping
    public ResponseEntity<AlicuotaObligation> createAlicuota(@Valid @RequestBody CreateAlicuotaDTO dto) {
        AlicuotaObligation created = financesService.createAlicuota(dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/apply-late-fees")
    public ResponseEntity<Map<String, Object>> applyLateFees() {
        int updated = financesService.applyLateFees();
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Cálculo de mora del 20% aplicado exitosamente",
                "affectedObligations", updated
        ));
    }
}

