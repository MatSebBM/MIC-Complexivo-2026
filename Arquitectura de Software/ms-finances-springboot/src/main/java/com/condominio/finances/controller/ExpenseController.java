package com.condominio.finances.controller;

import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.dto.CreateExpenseDTO;
import com.condominio.finances.service.FinancesService;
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

    public ExpenseController(FinancesService financesService) {
        this.financesService = financesService;
    }

    @GetMapping
    public ResponseEntity<List<Expense>> getAllExpenses() {
        return ResponseEntity.ok(financesService.getAllExpenses());
    }

    @PostMapping
    public ResponseEntity<Expense> createExpense(@Valid @RequestBody CreateExpenseDTO dto) {
        Expense created = financesService.createExpense(dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }
}

