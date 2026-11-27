package com.condominio.finances.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Component
public class MaintenanceBackupClient {
    private final RestClient client;
    public MaintenanceBackupClient(@Value("${app.maintenance-url:http://maintenance-service:5000}") String base) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000); factory.setReadTimeout(25000);
        client = RestClient.builder().baseUrl(base).requestFactory(factory).build();
    }
    public JsonNode export(String token, int conjunto) {
        try {
            JsonNode data = client.post().uri("/api/v1/interno/exportar-respaldo")
                    .header("Authorization", token).retrieve().body(JsonNode.class);
            if (data == null || data.path("version").asInt() != 1 || data.path("conjunto_id").asInt(-1) != conjunto || !data.path("tablas").isObject())
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Respaldo de mantenimiento inválido");
            for (String name : new String[]{"amenities", "daily_logs", "incidents", "incident_comments", "reservations", "work_orders"}) {
                if (!data.path("tablas").path(name).isArray()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Faltan tablas de mantenimiento");
            }
            return data.path("tablas");
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 409) throw new ResponseStatusException(HttpStatus.CONFLICT, "Hay datos de mantenimiento sin ámbito verificable", ex);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo respaldar mantenimiento", ex);
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo contactar mantenimiento", ex);
        }
    }
}
