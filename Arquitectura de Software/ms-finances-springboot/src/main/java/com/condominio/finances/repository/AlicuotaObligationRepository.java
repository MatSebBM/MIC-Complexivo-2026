package com.condominio.finances.repository;

import com.condominio.finances.domain.entity.AlicuotaObligation;
import com.condominio.finances.domain.enums.ObligationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface AlicuotaObligationRepository extends JpaRepository<AlicuotaObligation, Long> {
    List<AlicuotaObligation> findByUnitIdOrderByDueDateDesc(Long unitId);
    List<AlicuotaObligation> findByResidentIdOrderByDueDateDesc(Long residentId);
    List<AlicuotaObligation> findByStatus(ObligationStatus status);
    List<AlicuotaObligation> findByDueDateBeforeAndStatus(LocalDate date, ObligationStatus status);
}

