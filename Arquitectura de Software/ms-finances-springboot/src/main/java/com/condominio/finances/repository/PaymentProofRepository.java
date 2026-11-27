package com.condominio.finances.repository;

import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.PaymentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.Optional;

import java.util.List;

@Repository
public interface PaymentProofRepository extends JpaRepository<PaymentProof, Long> {
    @Query("select p from PaymentProof p where p.alicuota.conjuntoId = :conjunto order by p.createdAt desc")
    List<PaymentProof> findByConjuntoIdOrderByCreatedAtDesc(@Param("conjunto") Integer conjunto);
    @Query("select p from PaymentProof p where p.alicuota.conjuntoId = :conjunto and p.status = :status order by p.createdAt desc")
    List<PaymentProof> findByConjuntoIdAndStatusOrderByCreatedAtDesc(@Param("conjunto") Integer conjunto, @Param("status") PaymentStatus status);
    @Query("select p from PaymentProof p where p.alicuota.conjuntoId = :conjunto and p.residentId = :resident order by p.paymentDate desc")
    List<PaymentProof> findByConjuntoIdAndResidentIdOrderByPaymentDateDesc(@Param("conjunto") Integer conjunto, @Param("resident") Long resident);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PaymentProof p where p.id = :id")
    Optional<PaymentProof> findForUpdate(@Param("id") Long id);
    List<PaymentProof> findByStatusOrderByCreatedAtDesc(PaymentStatus status);
    List<PaymentProof> findByResidentIdOrderByPaymentDateDesc(Long residentId);
    List<PaymentProof> findByAlicuotaIdOrderByCreatedAtDesc(Long alicuotaId);
}

