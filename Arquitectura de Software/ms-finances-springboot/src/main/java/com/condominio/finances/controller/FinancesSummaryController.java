package com.condominio.finances.controller;

import com.condominio.finances.dto.FinancialSummaryDTO;
import com.condominio.finances.service.FinancesService;
import com.condominio.finances.service.ConjuntoAuthorization;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/finances")
@CrossOrigin(origins = "*")
public class FinancesSummaryController {

    private final FinancesService financesService;
    private final ConjuntoAuthorization authorization;

    public FinancesSummaryController(FinancesService financesService, ConjuntoAuthorization authorization) {
        this.financesService = financesService;
        this.authorization = authorization;
    }

    @GetMapping("/summary")
    public ResponseEntity<FinancialSummaryDTO> getSummary(@RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO").conjuntoId();
        return ResponseEntity.ok(financesService.getFinancialSummary(conjuntoId));
    }
}

