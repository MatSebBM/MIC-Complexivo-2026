package com.condominio.finances.repository;

import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.domain.enums.ExpenseCategory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface ExpenseRepository extends JpaRepository<Expense, Long> {
    List<Expense> findByCategoryOrderByExpenseDateDesc(ExpenseCategory category);
    List<Expense> findByExpenseDateBetweenOrderByExpenseDateDesc(LocalDate start, LocalDate end);
}

