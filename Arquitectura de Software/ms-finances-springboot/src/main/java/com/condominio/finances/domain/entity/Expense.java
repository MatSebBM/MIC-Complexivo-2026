package com.condominio.finances.domain.entity;

import com.condominio.finances.domain.enums.ExpenseCategory;
import com.condominio.finances.domain.enums.ExpenseApprovalStatus;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "expenses")
public class Expense {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conjunto_id")
    private Integer conjuntoId;

    @Column(nullable = false, length = 255)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private ExpenseCategory category;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false, length = 150)
    private String supplier;

    @Column(name = "invoice_number", length = 50)
    private String invoiceNumber;

    @Column(name = "expense_date", nullable = false)
    private LocalDate expenseDate;

    @Column(name = "receipt_url", length = 500)
    private String receiptUrl;

    @Column(name = "authorized_by", length = 100)
    private String authorizedBy;

    @Enumerated(EnumType.STRING)
    @Column(name = "approval_status", nullable = false, length = 30)
    private ExpenseApprovalStatus approvalStatus = ExpenseApprovalStatus.PENDIENTE;
    @Column(name = "required_approval_role", length = 100)
    private String requiredApprovalRole;
    @Column(name = "approved_by", length = 150)
    private String approvedBy;
    @Column(name = "approved_at")
    private LocalDateTime approvedAt;
    @Column(name = "president_signed_by", length = 150)
    private String presidentSignedBy;
    @Column(name = "treasurer_or_admin_signed_by", length = 150)
    private String treasurerOrAdminSignedBy;
    @Column(name = "payment_method", nullable = false, length = 30)
    private String paymentMethod = "TRANSFERENCIA";
    @Column(name = "expense_number", length = 50)
    private String expenseNumber;
    @Column(name = "check_number", length = 50)
    private String checkNumber;
    @Column(name = "rubro_id")
    private Long rubroId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public Expense() {
    }

    public Expense(String description, ExpenseCategory category, BigDecimal amount,
                   String supplier, String invoiceNumber, LocalDate expenseDate,
                   String receiptUrl, String authorizedBy) {
        this.description = description;
        this.category = category;
        this.amount = amount;
        this.supplier = supplier;
        this.invoiceNumber = invoiceNumber;
        this.expenseDate = expenseDate;
        this.receiptUrl = receiptUrl;
        this.authorizedBy = authorizedBy;
        this.createdAt = LocalDateTime.now();
    }

    // Getters and Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Integer getConjuntoId() { return conjuntoId; }
    public void setConjuntoId(Integer conjuntoId) { this.conjuntoId = conjuntoId; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public ExpenseCategory getCategory() { return category; }
    public void setCategory(ExpenseCategory category) { this.category = category; }

    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }

    public String getSupplier() { return supplier; }
    public void setSupplier(String supplier) { this.supplier = supplier; }

    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }

    public LocalDate getExpenseDate() { return expenseDate; }
    public void setExpenseDate(LocalDate expenseDate) { this.expenseDate = expenseDate; }

    public String getReceiptUrl() { return receiptUrl; }
    public void setReceiptUrl(String receiptUrl) { this.receiptUrl = receiptUrl; }

    public String getAuthorizedBy() { return authorizedBy; }
    public void setAuthorizedBy(String authorizedBy) { this.authorizedBy = authorizedBy; }
    public ExpenseApprovalStatus getApprovalStatus() { return approvalStatus; }
    public void setApprovalStatus(ExpenseApprovalStatus approvalStatus) { this.approvalStatus = approvalStatus; }
    public String getRequiredApprovalRole() { return requiredApprovalRole; }
    public void setRequiredApprovalRole(String requiredApprovalRole) { this.requiredApprovalRole = requiredApprovalRole; }
    public String getApprovedBy() { return approvedBy; }
    public void setApprovedBy(String approvedBy) { this.approvedBy = approvedBy; }
    public LocalDateTime getApprovedAt() { return approvedAt; }
    public void setApprovedAt(LocalDateTime approvedAt) { this.approvedAt = approvedAt; }
    public String getPresidentSignedBy() { return presidentSignedBy; }
    public void setPresidentSignedBy(String presidentSignedBy) { this.presidentSignedBy = presidentSignedBy; }
    public String getTreasurerOrAdminSignedBy() { return treasurerOrAdminSignedBy; }
    public void setTreasurerOrAdminSignedBy(String treasurerOrAdminSignedBy) { this.treasurerOrAdminSignedBy = treasurerOrAdminSignedBy; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getExpenseNumber() { return expenseNumber; }
    public void setExpenseNumber(String expenseNumber) { this.expenseNumber = expenseNumber; }
    public String getCheckNumber() { return checkNumber; }
    public void setCheckNumber(String checkNumber) { this.checkNumber = checkNumber; }
    public Long getRubroId() { return rubroId; }
    public void setRubroId(Long rubroId) { this.rubroId = rubroId; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}

