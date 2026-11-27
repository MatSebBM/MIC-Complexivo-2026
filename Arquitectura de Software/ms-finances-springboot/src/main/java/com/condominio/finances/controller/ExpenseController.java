package com.condominio.finances.controller;

import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.dto.CreateExpenseDTO;
import com.condominio.finances.service.FinancesService;
import com.condominio.finances.service.ConjuntoAuthorization;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/expenses")
@CrossOrigin(origins = "*")
public class ExpenseController {

    private final FinancesService financesService;
    private final ConjuntoAuthorization authorization;

    public ExpenseController(FinancesService financesService, ConjuntoAuthorization authorization) {
        this.financesService = financesService;
        this.authorization = authorization;
    }

    @GetMapping
    public ResponseEntity<List<Expense>> getAllExpenses() {
        return ResponseEntity.ok(financesService.getAllExpenses());
    }

    @PostMapping
    public ResponseEntity<Expense> createExpense(@Valid @RequestBody CreateExpenseDTO dto,
            @RequestHeader(value = "Authorization", required = false) String token) {
        Expense created = financesService.createExpense(dto, authorization.verifyActiveAdmin(token));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }
}

