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
    public ResponseEntity<List<Expense>> getAllExpenses(@RequestHeader(value = "Authorization", required = false) String token) {
        int conjuntoId = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO").conjuntoId();
        return ResponseEntity.ok(financesService.getAllExpenses(conjuntoId));
    }

    @PostMapping
    public ResponseEntity<Expense> createExpense(@Valid @RequestBody CreateExpenseDTO dto,
            @RequestHeader(value = "Authorization", required = false) String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO");
        String actorRole = actor.roles().contains("ADMIN") ? "ADMIN" : actor.roles().contains("PRESIDENTE") ? "PRESIDENTE" : "TESORERO";
        Expense created = financesService.createExpense(dto, actor.conjuntoId(), authorization.configuracion(token), actorRole, actor.username());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<Expense> approve(@PathVariable Long id, @Valid @RequestBody com.condominio.finances.dto.ExpenseApprovalDTO dto,
            @RequestHeader(value = "Authorization", required = false) String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO");
        String actorRole = actor.roles().contains("ADMIN") ? "ADMIN" : actor.roles().contains("PRESIDENTE") ? "PRESIDENTE" : "TESORERO";
        return ResponseEntity.ok(financesService.approveExpense(id, actor.conjuntoId(), actorRole, actor.username(), dto.comment(), authorization.configuracion(token)));
    }

    @PostMapping("/{id}/sign")
    public ResponseEntity<Expense> sign(@PathVariable Long id, @Valid @RequestBody com.condominio.finances.dto.ExpenseSignatureDTO dto,
            @RequestHeader(value = "Authorization", required = false) String token) {
        var actor = authorization.verifyActiveUser(token, "ADMIN", "PRESIDENTE", "TESORERO");
        String role = actor.roles().contains("PRESIDENTE") ? "PRESIDENTE" : actor.roles().contains("TESORERO") ? "TESORERO" : "ADMIN";
        return ResponseEntity.ok(financesService.signExpense(id, actor.conjuntoId(), role, actor.username()));
    }
}

