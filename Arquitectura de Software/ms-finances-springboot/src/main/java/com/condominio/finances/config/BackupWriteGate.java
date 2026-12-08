package com.condominio.finances.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import javax.sql.DataSource;
import java.io.IOException;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.Set;

/** Participa en la pausa de escrituras coordinada por el respaldo. */
@Component
public class BackupWriteGate extends OncePerRequestFilter {
    private final DataSource dataSource;
    public BackupWriteGate(DataSource dataSource) { this.dataSource = dataSource; }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!Set.of("POST", "PUT", "PATCH", "DELETE").contains(request.getMethod())
                || request.getRequestURI().equals("/api/v1/interno/exportar-respaldo")) {
            chain.doFilter(request, response); return;
        }
        try (Connection connection = dataSource.getConnection()) {
            boolean locked;
            try (var statement = connection.prepareStatement("SELECT pg_try_advisory_lock_shared(hashtext('sgc_backup_write_gate'))");
                 var result = statement.executeQuery()) {
                result.next(); locked = result.getBoolean(1);
            }
            if (!locked) {
                response.sendError(503, "Las escrituras están pausadas por un respaldo"); return;
            }
            try { chain.doFilter(request, response); }
            finally {
                try (var statement = connection.prepareStatement("SELECT pg_advisory_unlock_shared(hashtext('sgc_backup_write_gate'))")) {
                    statement.execute();
                } catch (SQLException error) {
                    // No devolver al pool una sesión que todavía podría mantener el bloqueo.
                    connection.abort(Runnable::run);
                    throw error;
                }
            }
        } catch (SQLException error) {
            if (!response.isCommitted()) response.sendError(503, "No se pudo verificar la pausa de escrituras");
            else throw new ServletException(error);
        }
    }
}
