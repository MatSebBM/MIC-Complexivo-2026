package com.condominio.finances.service;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;

class ConjuntoAuthorizationTest {
    @Test
    void validaRolSesionYViviendaContraLosServicios() throws Exception {
        UUID vivienda = UUID.randomUUID();
        AtomicReference<String> rol = new AtomicReference<>("ADMIN");
        AtomicReference<String> bearer = new AtomicReference<>();
        AtomicReference<String> query = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/v1/auth/me", exchange -> {
            bearer.set(exchange.getRequestHeaders().getFirst("Authorization"));
            byte[] data = ("{\"activeConjunto\":{\"id\":7},\"roles\":[\"" + rol.get() + "\"]}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, data.length);
            exchange.getResponseBody().write(data); exchange.close();
        });
        server.createContext("/api/v1/catastro/viviendas", exchange -> {
            query.set(exchange.getRequestURI().getQuery());
            byte[] data = ("[{\"id\":\"" + vivienda + "\"}]").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, data.length);
            exchange.getResponseBody().write(data); exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            ConjuntoAuthorization checker = new ConjuntoAuthorization(base, base);
            assertEquals(7, checker.verifyAdmin("Bearer valido", vivienda));
            assertEquals("Bearer valido", bearer.get());
            assertEquals(404, assertThrows(ResponseStatusException.class,
                    () -> checker.verify("Bearer valido", UUID.randomUUID())).getStatusCode().value());
            rol.set("SECRETARIO");
            assertEquals(7, checker.verify("Bearer valido", vivienda));
            assertEquals(403, assertThrows(ResponseStatusException.class,
                    () -> checker.verifyFinancialHome("Bearer valido", vivienda)).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class,
                    () -> checker.verifyAdmin("Bearer valido", vivienda)).getStatusCode().value());
            rol.set("RESIDENTE");
            assertEquals(7, checker.verifyFinancialHome("Bearer valido", vivienda));
            assertEquals("solo_mios=true", query.get());
            assertEquals(404, assertThrows(ResponseStatusException.class,
                    () -> checker.verifyFinancialHome("Bearer valido", UUID.randomUUID())).getStatusCode().value());
            assertEquals(403, assertThrows(ResponseStatusException.class,
                    () -> checker.verify("Bearer valido", vivienda)).getStatusCode().value());
            assertEquals(401, assertThrows(ResponseStatusException.class,
                    () -> checker.verify(null, vivienda)).getStatusCode().value());
        } finally {
            server.stop(0);
        }
    }
}
