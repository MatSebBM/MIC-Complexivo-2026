package com.condominio.finances.service;

import java.time.LocalDate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class AgreementReconciliationScheduler {
    private static final Logger LOG = LoggerFactory.getLogger(AgreementReconciliationScheduler.class);
    private final JdbcTemplate jdbc;
    private final Sprint2FinanceService service;
    public AgreementReconciliationScheduler(JdbcTemplate jdbc, Sprint2FinanceService service) { this.jdbc = jdbc; this.service = service; }

    @Scheduled(initialDelayString = "${app.agreements.initial-delay-ms:60000}", fixedDelayString = "${app.agreements.delay-ms:60000}")
    public void reconcile() {
        for (Integer conjunto : jdbc.queryForList("SELECT DISTINCT conjunto_id FROM acuerdos_pago WHERE estado='VIGENTE'", Integer.class)) {
            try { service.reconcileAgreements(conjunto, LocalDate.now()); }
            catch (RuntimeException ex) { LOG.error("No se pudo verificar acuerdos del conjunto {}", conjunto, ex); }
        }
    }
}
