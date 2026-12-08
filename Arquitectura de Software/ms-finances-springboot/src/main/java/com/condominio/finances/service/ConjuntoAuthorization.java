package com.condominio.finances.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import java.util.UUID;
import java.util.Set;

/** Verifica la sesión vigente y la pertenencia de la vivienda sin confiar en cabeceras de conjunto. */
@Component
public class ConjuntoAuthorization {
    private final RestClient users;
    private final RestClient properties;

    public ConjuntoAuthorization(@Value("${app.users-url:http://users-service:3001}") String usersUrl,
                                 @Value("${app.properties-url:http://properties-service:8080}") String propertiesUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(3000);
        this.users = RestClient.builder().baseUrl(usersUrl).requestFactory(factory).build();
        this.properties = RestClient.builder().baseUrl(propertiesUrl).requestFactory(factory).build();
    }

    public int verify(String authorization, UUID viviendaId) {
        return verify(authorization, viviendaId, false);
    }

    public int verifyAdmin(String authorization, UUID viviendaId) {
        return verify(authorization, viviendaId, true);
    }

    public int verifyActiveAdmin(String authorization) {
        return activeConjunto(authorization, true);
    }

    public ActiveUser verifyActiveUser(String authorization, String... allowedRoles) {
        if (authorization == null || !authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Se requiere autenticación");
        }
        try {
            JsonNode user = users.get().uri("/api/v1/auth/me").header("Authorization", authorization)
                    .retrieve().body(JsonNode.class);
            if (user == null || !user.path("activeConjunto").path("id").canConvertToInt() || !user.path("roles").isArray()) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Contexto de usuario no verificable");
            }
            Set<String> roles = new java.util.HashSet<>();
            user.path("roles").forEach(role -> roles.add(role.asText().toUpperCase()));
            if (allowedRoles.length > 0 && java.util.Arrays.stream(allowedRoles).noneMatch(roles::contains)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Rol no autorizado");
            }
            return new ActiveUser(user.path("activeConjunto").path("id").intValue(), roles, user.path("username").asText("usuario"));
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo verificar la sesión", ex);
        }
    }

    public record ActiveUser(int conjuntoId, Set<String> roles, String username) {}

    public int verifyFinancialHome(String authorization, UUID viviendaId) {
        ActiveUser actor = verifyActiveUser(authorization, "ADMIN", "PRESIDENTE", "TESORERO", "RESIDENTE", "CLIENTE");
        boolean financialRole = actor.roles().stream().anyMatch(Set.of("ADMIN", "PRESIDENTE", "TESORERO")::contains);
        JsonNode homes = viviendas(authorization, !financialRole);
        for (JsonNode home : homes) {
            if (viviendaId.toString().equals(home.path("id").asText())) return actor.conjuntoId();
        }
        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Vivienda no autorizada o inexistente");
    }

    public JsonNode configuracion(String authorization) {
        try {
            JsonNode response = properties.get().uri("/api/v1/configuracion")
                    .header("Authorization", authorization).retrieve().body(JsonNode.class);
            if (response == null || !response.path("versiones").isArray()) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Configuración no verificable");
            }
            return response.path("versiones");
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo consultar la configuración", ex);
        }
    }

    /** Viviendas verificadas por Catastro para generar expensas de todo el conjunto. */
    public JsonNode viviendas(String authorization) {
        return viviendas(authorization, false);
    }

    /** Viviendas vinculadas al residente autenticado. */
    public JsonNode viviendasPropias(String authorization) {
        return viviendas(authorization, true);
    }

    private JsonNode viviendas(String authorization, boolean soloMios) {
        try {
            JsonNode response = properties.get().uri(soloMios ? "/api/v1/catastro/viviendas?solo_mios=true" : "/api/v1/catastro/viviendas")
                    .header("Authorization", authorization).retrieve().body(JsonNode.class);
            if (response == null || !response.isArray()) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Viviendas no verificables");
            }
            return response;
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo consultar las viviendas", ex);
        }
    }

    private int activeConjunto(String authorization, boolean adminRequired) {
        if (authorization == null || !authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Se requiere autenticación");
        }
        try {
            JsonNode user = users.get().uri("/api/v1/auth/me").header("Authorization", authorization)
                    .retrieve().body(JsonNode.class);
            if (user == null || !user.path("activeConjunto").path("id").canConvertToInt()
                    || !user.path("roles").isArray()) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Contexto de usuario no verificable");
            }
            boolean allowed = false;
            for (JsonNode role : user.path("roles")) {
                allowed |= "ADMIN".equals(role.asText()) || (!adminRequired && "SECRETARIO".equals(role.asText()));
            }
            if (!allowed) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Rol no autorizado");
            return user.path("activeConjunto").path("id").intValue();
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo verificar la sesión", ex);
        }
    }

    private int verify(String authorization, UUID viviendaId, boolean adminRequired) {
        int conjuntoId = activeConjunto(authorization, adminRequired);
        try {
            JsonNode homes = properties.get().uri("/api/v1/catastro/viviendas")
                    .header("Authorization", authorization).retrieve().body(JsonNode.class);
            if (homes == null || !homes.isArray()) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Vivienda no verificable");
            }
            boolean found = false;
            for (JsonNode home : homes) found |= viviendaId.toString().equals(home.path("id").asText());
            if (!found) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Vivienda no encontrada en el conjunto activo");
            return conjuntoId;
        } catch (RestClientException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo verificar el contexto de la vivienda", ex);
        }
    }
}
