package com.condominio.finances.repository;

import com.condominio.finances.domain.entity.Expense;
import com.condominio.finances.domain.enums.ExpenseCategory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface ExpenseRepository extends JpaRepository<Expense, Long> {
    List<Expense> findByConjuntoIdOrderByExpenseDateDesc(Integer conjuntoId);
    java.util.Optional<Expense> findByIdAndConjuntoId(Long id, Integer conjuntoId);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select e from Expense e where e.id = :id and e.conjuntoId = :conjunto")
    java.util.Optional<Expense> findForUpdate(@org.springframework.data.repository.query.Param("id") Long id,
                                              @org.springframework.data.repository.query.Param("conjunto") Integer conjuntoId);
    List<Expense> findByCategoryOrderByExpenseDateDesc(ExpenseCategory category);
    List<Expense> findByExpenseDateBetweenOrderByExpenseDateDesc(LocalDate start, LocalDate end);
}

