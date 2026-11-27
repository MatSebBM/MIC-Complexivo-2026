package com.condominio.finances.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.UUID;
import java.util.Collection;
import java.util.function.Supplier;

/** Serializa deuda nueva con transferencia/baja/arriendo usando la fila de propiedades. */
@Component
public class ViviendaWriteLock {
    private final String url;
    private final String user;
    private final String password;

    public ViviendaWriteLock(@Value("${app.properties-db-url:}") String url,
                             @Value("${app.properties-db-user:}") String user,
                             @Value("${app.properties-db-password:}") String password) {
        this.url = url;
        this.user = user;
        this.password = password;
    }

    public <T> T execute(int conjunto, UUID vivienda, Supplier<T> operation) {
        return executeAll(conjunto, java.util.List.of(vivienda), operation);
    }

    public <T> T executeAll(int conjunto, Collection<UUID> viviendas, Supplier<T> operation) {
        if (viviendas == null || viviendas.isEmpty() || viviendas.stream().anyMatch(java.util.Objects::isNull)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debe indicar viviendas válidas");
        }
        if (url.isBlank() || user.isBlank() || password.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Falta configurar el bloqueo de propiedades");
        }
        try (Connection connection = DriverManager.getConnection(url, user, password)) {
            connection.setAutoCommit(false);
            try {
                try (PreparedStatement timeout = connection.prepareStatement("SET LOCAL lock_timeout = '5s'")) {
                    timeout.execute();
                }
                try (PreparedStatement statement = connection.prepareStatement(
                        "SELECT id FROM vivienda_sprint1 WHERE id=? AND proyecto_id=? AND activa FOR UPDATE")) {
                    for (UUID vivienda : viviendas.stream().distinct().sorted().toList()) {
                        statement.setObject(1, vivienda);
                        statement.setInt(2, conjunto);
                        try (ResultSet rows = statement.executeQuery()) {
                            if (!rows.next()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Vivienda activa no encontrada");
                        }
                    }
                }
                // La operación financiera debe terminar y confirmar antes de liberar la fila.
                T result = operation.get();
                connection.commit();
                return result;
            } catch (RuntimeException | SQLException error) {
                try { connection.rollback(); } catch (SQLException rollback) { error.addSuppressed(rollback); }
                throw error;
            }
        } catch (SQLException error) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo coordinar la escritura con propiedades", error);
        }
    }
}
