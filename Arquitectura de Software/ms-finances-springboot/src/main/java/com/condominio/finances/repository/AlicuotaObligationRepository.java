package com.condominio.finances.repository;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.enums.ObligationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface AlicuotaObligationRepository extends JpaRepository<AlicuotaObligation, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from AlicuotaObligation a where a.id = :id")
    Optional<AlicuotaObligation> findForUpdate(@Param("id") Long id);
    boolean existsByConjuntoIdIsNullOrViviendaIdIsNull();
    List<AlicuotaObligation> findByConjuntoIdAndViviendaId(Integer conjuntoId, UUID viviendaId);
    List<AlicuotaObligation> findByConjuntoIdOrderByDueDateDesc(Integer conjuntoId);
    Optional<AlicuotaObligation> findByIdAndConjuntoId(Long id, Integer conjuntoId);
    List<AlicuotaObligation> findByConjuntoIdAndUnitIdOrderByDueDateDesc(Integer conjuntoId, Long unitId);
    List<AlicuotaObligation> findByConjuntoIdAndResidentIdOrderByDueDateDesc(Integer conjuntoId, Long residentId);
    List<AlicuotaObligation> findByConjuntoIdAndDueDateBeforeAndStatus(Integer conjuntoId, LocalDate date, ObligationStatus status);
    List<AlicuotaObligation> findByUnitIdOrderByDueDateDesc(Long unitId);
    List<AlicuotaObligation> findByResidentIdOrderByDueDateDesc(Long residentId);
    List<AlicuotaObligation> findByStatus(ObligationStatus status);
    List<AlicuotaObligation> findByDueDateBeforeAndStatus(LocalDate date, ObligationStatus status);
}

