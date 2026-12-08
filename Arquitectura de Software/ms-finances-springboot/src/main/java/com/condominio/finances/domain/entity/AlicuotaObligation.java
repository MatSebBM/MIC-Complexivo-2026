package com.condominio.finances.domain.entity;

import com.condominio.finances.domain.enums.ObligationStatus;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "alicuota_obligations")
public class AlicuotaObligation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "unit_id", nullable = false)
    private Long unitId;

    @Column(name = "conjunto_id")
    private Integer conjuntoId;

    @Column(name = "vivienda_id")
    private UUID viviendaId;

    @Column(name = "unit_code", nullable = false, length = 50)
    private String unitCode;

    @Column(name = "resident_id")
    private Long residentId;

    @Column(name = "resident_name", length = 150)
    private String residentName;

    @Column(nullable = false, length = 30)
    private String period;

    @Column(nullable = false, length = 30)
    private String type; // ORDINARIA, EXTRAORDINARIA

    @Column(name = "issue_date", nullable = false)
    private LocalDate issueDate;

    @Column(name = "due_date", nullable = false)
    private LocalDate dueDate;

    @Column(name = "base_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal baseAmount;

    @Column(name = "late_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal lateFee = BigDecimal.ZERO;

    @Column(name = "total_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalAmount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ObligationStatus status = ObligationStatus.PENDIENTE;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at")
    private LocalDateTime updatedAt = LocalDateTime.now();

    public AlicuotaObligation() {
    }

    public AlicuotaObligation(Long unitId, String unitCode, Long residentId, String residentName,
                              String period, String type, LocalDate issueDate, LocalDate dueDate,
                              BigDecimal baseAmount) {
        this.unitId = unitId;
        this.unitCode = unitCode;
        this.residentId = residentId;
        this.residentName = residentName;
        this.period = period;
        this.type = type;
        this.issueDate = issueDate;
        this.dueDate = dueDate;
        this.baseAmount = baseAmount;
        this.lateFee = BigDecimal.ZERO;
        this.totalAmount = baseAmount;
        this.status = ObligationStatus.PENDIENTE;
        this.createdAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    // Getters and Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUnitId() { return unitId; }
    public void setUnitId(Long unitId) { this.unitId = unitId; }

    public Integer getConjuntoId() { return conjuntoId; }
    public void setConjuntoId(Integer conjuntoId) { this.conjuntoId = conjuntoId; }
    public UUID getViviendaId() { return viviendaId; }
    public void setViviendaId(UUID viviendaId) { this.viviendaId = viviendaId; }

    public String getUnitCode() { return unitCode; }
    public void setUnitCode(String unitCode) { this.unitCode = unitCode; }

    public Long getResidentId() { return residentId; }
    public void setResidentId(Long residentId) { this.residentId = residentId; }

    public String getResidentName() { return residentName; }
    public void setResidentName(String residentName) { this.residentName = residentName; }

    public String getPeriod() { return period; }
    public void setPeriod(String period) { this.period = period; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public LocalDate getIssueDate() { return issueDate; }
    public void setIssueDate(LocalDate issueDate) { this.issueDate = issueDate; }

    public LocalDate getDueDate() { return dueDate; }
    public void setDueDate(LocalDate dueDate) { this.dueDate = dueDate; }

    public BigDecimal getBaseAmount() { return baseAmount; }
    public void setBaseAmount(BigDecimal baseAmount) { this.baseAmount = baseAmount; }

    public BigDecimal getLateFee() { return lateFee; }
    public void setLateFee(BigDecimal lateFee) { this.lateFee = lateFee; }

    public BigDecimal getTotalAmount() { return totalAmount; }
    public void setTotalAmount(BigDecimal totalAmount) { this.totalAmount = totalAmount; }

    public ObligationStatus getStatus() { return status; }
    public void setStatus(ObligationStatus status) { this.status = status; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}

