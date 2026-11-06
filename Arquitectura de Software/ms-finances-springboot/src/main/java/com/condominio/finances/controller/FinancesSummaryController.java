package com.condominio.finances.controller;

import com.condominio.finances.dto.FinancialSummaryDTO;
import com.condominio.finances.service.FinancesService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/finances")
@CrossOrigin(origins = "*")
public class FinancesSummaryController {

    private final FinancesService financesService;

    public FinancesSummaryController(FinancesService financesService) {
        this.financesService = financesService;
    }

    @GetMapping("/summary")
    public ResponseEntity<FinancialSummaryDTO> getSummary() {
        return ResponseEntity.ok(financesService.getFinancialSummary());
    }
}

