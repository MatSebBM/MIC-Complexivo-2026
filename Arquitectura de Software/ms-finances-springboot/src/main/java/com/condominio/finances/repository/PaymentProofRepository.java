package com.condominio.finances.repository;

import com.condominio.finances.domain.entity.PaymentProof;
import com.condominio.finances.domain.enums.PaymentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PaymentProofRepository extends JpaRepository<PaymentProof, Long> {
    List<PaymentProof> findByStatusOrderByCreatedAtDesc(PaymentStatus status);
    List<PaymentProof> findByResidentIdOrderByPaymentDateDesc(Long residentId);
    List<PaymentProof> findByAlicuotaIdOrderByCreatedAtDesc(Long alicuotaId);
}

