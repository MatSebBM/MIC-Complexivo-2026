package com.condominio.finances.service;

import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Sprint 3 (HU-09): Multas y sanciones (RF-59 a RF-63).
 * Reglas: RN-08 (valores reglamentarios y justificación por fuerza mayor),
 * RN-17 (sin borrado físico; anulaciones con historial).
 */
@Service
@Transactional
public class MultasService {
    private final JdbcTemplate jdbc;

    public MultasService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarCatalogo(int conjuntoId) {
        return jdbc.queryForList(
            "SELECT * FROM catalogo_multas WHERE conjunto_id=? ORDER BY activo DESC, codigo",
            conjuntoId
        );
    }

    public Map<String, Object> crearCatalogo(int conjuntoId, Map<String, Object> body) {
        String codigo = reqText(body, "codigo").toUpperCase();
        String nombre = reqText(body, "nombre");
        String articulo = optText(body, "articuloReglamento");
        String tipo = reqText(body, "tipoCalculo").toUpperCase();
        if (!List.of("VALOR_FIJO", "PORCENTAJE_ALICUOTA", "NUMERO_EXPENSAS").contains(tipo)) {
            throw bad("Tipo de cálculo inválido (use VALOR_FIJO, PORCENTAJE_ALICUOTA o NUMERO_EXPENSAS)");
        }
        BigDecimal valor = reqPositiveMoney(body, "valor");
        boolean reqAmon = Boolean.parseBoolean(String.valueOf(body.getOrDefault("requiereAmonestacion", false)));
        try {
            Long id = jdbc.queryForObject("""
                INSERT INTO catalogo_multas(conjunto_id, codigo, nombre, articulo_reglamento, tipo_calculo, valor, requiere_amonestacion)
                VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id
                """, Long.class, conjuntoId, codigo, nombre, articulo, tipo, valor, reqAmon);
            return one("SELECT * FROM catalogo_multas WHERE id=? AND conjunto_id=?", id, conjuntoId);
        } catch (DataAccessException ex) {
            throw conflict("El código de infracción ya existe en este conjunto");
        }
    }

    public Map<String, Object> cambiarEstadoCatalogo(int conjuntoId, long id, boolean activo) {
        int updated = jdbc.update("UPDATE catalogo_multas SET activo=? WHERE id=? AND conjunto_id=?", activo, id, conjuntoId);
        if (updated == 0) throw notFound("Infracción del catálogo no encontrada");
        return one("SELECT * FROM catalogo_multas WHERE id=? AND conjunto_id=?", id, conjuntoId);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarAmonestaciones(int conjuntoId, UUID viviendaId) {
        if (viviendaId != null) {
            return jdbc.queryForList("""
                SELECT a.*, c.codigo AS infraccion_codigo, c.nombre AS infraccion_nombre
                FROM amonestaciones a
                JOIN catalogo_multas c ON c.id = a.catalogo_multa_id
                WHERE a.conjunto_id=? AND a.vivienda_id=?
                ORDER BY a.fecha DESC, a.id DESC
                """, conjuntoId, viviendaId);
        }
        return jdbc.queryForList("""
            SELECT a.*, c.codigo AS infraccion_codigo, c.nombre AS infraccion_nombre
            FROM amonestaciones a
            JOIN catalogo_multas c ON c.id = a.catalogo_multa_id
            WHERE a.conjunto_id=?
            ORDER BY a.fecha DESC, a.id DESC
            """, conjuntoId);
    }

    public Map<String, Object> registrarAmonestacion(int conjuntoId, Map<String, Object> body, String actor) {
        UUID viviendaId = reqUuid(body, "viviendaId");
        String viviendaCodigo = reqText(body, "viviendaCodigo");
        String personaNombre = optText(body, "personaNombre");
        long catalogoId = reqLong(body, "catalogoMultaId");
        Map<String, Object> cat = oneOrNull("SELECT * FROM catalogo_multas WHERE id=? AND conjunto_id=? AND activo", catalogoId, conjuntoId);
        if (cat == null) throw notFound("Infracción activa no encontrada en el catálogo");
        LocalDate fecha = optDate(body, "fecha", LocalDate.now());
        String descripcion = reqText(body, "descripcion");
        String evidencia = reqText(body, "evidencia");

        Long id = jdbc.queryForObject("""
            INSERT INTO amonestaciones(conjunto_id, vivienda_id, vivienda_codigo, persona_nombre, catalogo_multa_id, fecha, descripcion, evidencia, registrado_por)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
            """, Long.class, conjuntoId, viviendaId, viviendaCodigo, personaNombre, catalogoId, Date.valueOf(fecha), descripcion, evidencia, actor);

        return one("""
            SELECT a.*, c.codigo AS infraccion_codigo, c.nombre AS infraccion_nombre
            FROM amonestaciones a JOIN catalogo_multas c ON c.id = a.catalogo_multa_id
            WHERE a.id=? AND a.conjunto_id=?
            """, id, conjuntoId);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listarMultas(int conjuntoId, UUID viviendaId, Long catalogoId, String estado) {
        StringBuilder sql = new StringBuilder("""
            SELECT m.*,
                   c.codigo AS infraccion_codigo,
                   c.nombre AS infraccion_nombre,
                   c.articulo_reglamento,
                   c.tipo_calculo,
                   am.fecha AS amonestacion_fecha,
                   am.descripcion AS amonestacion_descripcion,
                   COALESCE((
                       SELECT json_agg(json_build_object(
                           'id', j.id,
                           'motivoTipo', j.motivo_tipo,
                           'detalle', j.detalle,
                           'evidencia', j.evidencia,
                           'estado', j.estado,
                           'presentadoPor', j.presentado_por,
                           'resueltoPor', j.resuelto_por,
                           'resolucionNotas', j.resolucion_notas,
                           'resueltoEn', j.resuelto_en,
                           'createdAt', j.created_at
                       ) ORDER BY j.id DESC)
                       FROM justificaciones_multa j
                       WHERE j.multa_id = m.id
                   ), '[]'::json) AS justificaciones
            FROM multas m
            JOIN catalogo_multas c ON c.id = m.catalogo_multa_id
            LEFT JOIN amonestaciones am ON am.id = m.amonestacion_id
            WHERE m.conjunto_id=?
            """);
        List<Object> params = new ArrayList<>();
        params.add(conjuntoId);
        if (viviendaId != null) {
            sql.append(" AND m.vivienda_id=?");
            params.add(viviendaId);
        }
        if (catalogoId != null) {
            sql.append(" AND m.catalogo_multa_id=?");
            params.add(catalogoId);
        }
        if (estado != null && !estado.isBlank()) {
            sql.append(" AND m.estado=?");
            params.add(estado.trim().toUpperCase());
        }
        sql.append(" ORDER BY m.fecha DESC, m.id DESC");
        return jdbc.queryForList(sql.toString(), params.toArray());
    }

    public Map<String, Object> registrarMulta(int conjuntoId, Map<String, Object> body, String actor) {
        UUID viviendaId = reqUuid(body, "viviendaId");
        String viviendaCodigo = reqText(body, "viviendaCodigo");
        String personaNombre = optText(body, "personaNombre");
        long catalogoId = reqLong(body, "catalogoMultaId");
        Map<String, Object> cat = oneOrNull("SELECT * FROM catalogo_multas WHERE id=? AND conjunto_id=? AND activo", catalogoId, conjuntoId);
        if (cat == null) throw notFound("Infracción activa no encontrada en el catálogo");

        String descripcion = reqText(body, "descripcion");
        String evidencia = reqText(body, "evidencia");
        if (evidencia.length() < 4) {
            throw bad("No se puede registrar una multa sin evidencia verificable (RF-60)");
        }

        LocalDate fecha = optDate(body, "fecha", LocalDate.now());
        boolean requiereAmon = Boolean.TRUE.equals(cat.get("requiere_amonestacion"));
        Long amonestacionId = optLong(body, "amonestacionId");
        if (requiereAmon) {
            if (amonestacionId == null) {
                List<Long> prev = jdbc.queryForList(
                    "SELECT id FROM amonestaciones WHERE conjunto_id=? AND vivienda_id=? AND catalogo_multa_id=? ORDER BY fecha DESC, id DESC LIMIT 1",
                    Long.class, conjuntoId, viviendaId, catalogoId
                );
                if (prev.isEmpty()) {
                    throw conflict("Esta infracción exige registrar una amonestación previa antes de aplicar la multa (RF-61)");
                }
                amonestacionId = prev.get(0);
            } else {
                List<Long> exists = jdbc.queryForList(
                    "SELECT id FROM amonestaciones WHERE id=? AND conjunto_id=? AND vivienda_id=?",
                    Long.class, amonestacionId, conjuntoId, viviendaId
                );
                if (exists.isEmpty()) {
                    throw notFound("Amonestación previa no encontrada para esta vivienda");
                }
            }
        }

        BigDecimal valorCatalogo = new BigDecimal(cat.get("valor").toString());
        String tipoCalculo = String.valueOf(cat.get("tipo_calculo"));
        BigDecimal monto = calcularMonto(conjuntoId, viviendaId, tipoCalculo, valorCatalogo, optDecimal(body, "montoBase"));
        UUID asambleaId = optUuid(body, "asambleaId");

        // Crear obligación financiera para que sume en el estado de cuenta de la vivienda
        String rubroCodigo = asambleaId != null ? "ING-06" : "ING-05";
        Long rubroId = resolveRubroMulta(conjuntoId, rubroCodigo);
        LocalDate vencimiento = fecha.plusDays(10);
        String periodo = YearMonth.from(fecha).toString();
        Long obligacionId = jdbc.queryForObject("""
            INSERT INTO alicuota_obligations(
                unit_id, conjunto_id, vivienda_id, unit_code, resident_name, period, type,
                issue_date, due_date, base_amount, late_fee, total_amount, status, created_at, updated_at, rubro_id
            ) VALUES (0, ?, ?, ?, ?, ?, 'MULTA', ?, ?, ?, 0, ?, 'PENDIENTE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?)
            RETURNING id
            """, Long.class, conjuntoId, viviendaId, viviendaCodigo,
                personaNombre == null ? viviendaCodigo : personaNombre,
                periodo, Date.valueOf(fecha), Date.valueOf(vencimiento), monto, monto, rubroId);

        Long id = jdbc.queryForObject("""
            INSERT INTO multas(
                conjunto_id, vivienda_id, vivienda_codigo, persona_nombre, catalogo_multa_id,
                amonestacion_id, asamblea_id, fecha, monto, descripcion, evidencia, estado,
                obligacion_id, registrado_por
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VIGENTE', ?, ?)
            RETURNING id
            """, Long.class, conjuntoId, viviendaId, viviendaCodigo, personaNombre, catalogoId,
                amonestacionId, asambleaId, Date.valueOf(fecha), monto, descripcion, evidencia, obligacionId, actor);

        return listarMultas(conjuntoId, viviendaId, null, null).stream()
            .filter(m -> id.equals(((Number) m.get("id")).longValue()))
            .findFirst()
            .orElseThrow(() -> notFound("Multa no encontrada tras registro"));
    }

    public Map<String, Object> presentarJustificacion(int conjuntoId, long multaId, Map<String, Object> body, String actor) {
        Map<String, Object> multa = oneOrNull("SELECT * FROM multas WHERE id=? AND conjunto_id=?", multaId, conjuntoId);
        if (multa == null) throw notFound("Multa no encontrada");
        if ("ANULADA".equals(multa.get("estado"))) {
            throw conflict("La multa ya se encuentra anulada");
        }
        String motivoTipo = reqText(body, "motivoTipo").toUpperCase();
        if (!List.of("CALAMIDAD", "ENFERMEDAD", "FUERZA_MAYOR").contains(motivoTipo)) {
            throw bad("Motivo inválido (use CALAMIDAD, ENFERMEDAD o FUERZA_MAYOR)");
        }
        String detalle = reqText(body, "detalle");
        String evidencia = optText(body, "evidencia");
        Long id = jdbc.queryForObject("""
            INSERT INTO justificaciones_multa(conjunto_id, multa_id, motivo_tipo, detalle, evidencia, estado, presentado_por)
            VALUES (?, ?, ?, ?, ?, 'PENDIENTE', ?) RETURNING id
            """, Long.class, conjuntoId, multaId, motivoTipo, detalle, evidencia, actor);
        return one("SELECT * FROM justificaciones_multa WHERE id=? AND conjunto_id=?", id, conjuntoId);
    }

    public Map<String, Object> resolverJustificacion(int conjuntoId, long justificacionId, Map<String, Object> body, String actor) {
        Map<String, Object> just = oneOrNull("SELECT * FROM justificaciones_multa WHERE id=? AND conjunto_id=?", justificacionId, conjuntoId);
        if (just == null) throw notFound("Justificación no encontrada");
        if (!"PENDIENTE".equals(just.get("estado"))) {
            throw conflict("La justificación ya fue resuelta");
        }
        boolean aprobar = Boolean.parseBoolean(String.valueOf(body.getOrDefault("aprobada", false)));
        String notas = reqText(body, "resolucionNotas");
        String nuevoEstado = aprobar ? "APROBADA" : "RECHAZADA";

        jdbc.update("""
            UPDATE justificaciones_multa
            SET estado=?, resuelto_por=?, resolucion_notas=?, resuelto_en=CURRENT_TIMESTAMP
            WHERE id=? AND conjunto_id=?
            """, nuevoEstado, actor, notas, justificacionId, conjuntoId);

        if (aprobar) {
            long multaId = ((Number) just.get("multa_id")).longValue();
            Map<String, Object> multa = one("SELECT * FROM multas WHERE id=? AND conjunto_id=?", multaId, conjuntoId);
            jdbc.update("""
                UPDATE multas
                SET estado='ANULADA', anulado_por=?, motivo_anulacion=?, anulado_en=CURRENT_TIMESTAMP
                WHERE id=? AND conjunto_id=?
                """, actor, "Justificación aprobada (" + just.get("motivo_tipo") + "): " + notas, multaId, conjuntoId);
            if (multa.get("obligacion_id") != null) {
                long obligId = ((Number) multa.get("obligacion_id")).longValue();
                jdbc.update(
                    "UPDATE alicuota_obligations SET status='ANULADO', updated_at=CURRENT_TIMESTAMP WHERE id=? AND conjunto_id=?",
                    obligId, conjuntoId
                );
            }
        }
        return one("SELECT * FROM justificaciones_multa WHERE id=? AND conjunto_id=?", justificacionId, conjuntoId);
    }

    public Map<String, Object> anularMultaDirecta(int conjuntoId, long multaId, Map<String, Object> body, String actor) {
        String motivo = reqText(body, "motivo");
        Map<String, Object> multa = oneOrNull("SELECT * FROM multas WHERE id=? AND conjunto_id=?", multaId, conjuntoId);
        if (multa == null) throw notFound("Multa no encontrada");
        if ("ANULADA".equals(multa.get("estado"))) throw conflict("La multa ya está anulada");
        jdbc.update("""
            UPDATE multas
            SET estado='ANULADA', anulado_por=?, motivo_anulacion=?, anulado_en=CURRENT_TIMESTAMP
            WHERE id=? AND conjunto_id=?
            """, actor, motivo, multaId, conjuntoId);
        if (multa.get("obligacion_id") != null) {
            long obligId = ((Number) multa.get("obligacion_id")).longValue();
            jdbc.update(
                "UPDATE alicuota_obligations SET status='ANULADO', updated_at=CURRENT_TIMESTAMP WHERE id=? AND conjunto_id=?",
                obligId, conjuntoId
            );
        }
        return one("SELECT * FROM multas WHERE id=? AND conjunto_id=?", multaId, conjuntoId);
    }

    private BigDecimal calcularMonto(int conjuntoId, UUID viviendaId, String tipoCalculo, BigDecimal valor, BigDecimal montoBase) {
        if ("VALOR_FIJO".equals(tipoCalculo)) {
            return valor.setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal expensaRef = montoBase;
        if (expensaRef == null || expensaRef.signum() <= 0) {
            List<BigDecimal> ultimas = jdbc.queryForList("""
                SELECT base_amount FROM alicuota_obligations
                WHERE conjunto_id=? AND vivienda_id=? AND type='ORDINARIA' AND status <> 'ANULADO'
                ORDER BY issue_date DESC, id DESC LIMIT 1
                """, BigDecimal.class, conjuntoId, viviendaId);
            expensaRef = ultimas.isEmpty() ? new BigDecimal("50.00") : ultimas.get(0);
        }
        if ("PORCENTAJE_ALICUOTA".equals(tipoCalculo)) {
            return expensaRef.multiply(valor).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        }
        return expensaRef.multiply(valor).setScale(2, RoundingMode.HALF_UP);
    }

    private Long resolveRubroMulta(int conjuntoId, String preferredCode) {
        List<Long> found = jdbc.queryForList(
            "SELECT id FROM rubros WHERE conjunto_id=? AND activo AND codigo IN (?, 'ING-MUL', 'ING-05') ORDER BY CASE WHEN codigo=? THEN 0 ELSE 1 END LIMIT 1",
            Long.class, conjuntoId, preferredCode, preferredCode
        );
        return found.isEmpty() ? null : found.get(0);
    }

    private Map<String, Object> one(String sql, Object... args) {
        Map<String, Object> row = oneOrNull(sql, args);
        if (row == null) throw notFound("Registro no encontrado");
        return row;
    }

    private Map<String, Object> oneOrNull(String sql, Object... args) {
        List<Map<String, Object>> rows = jdbc.queryForList(sql, args);
        return rows.isEmpty() ? null : new LinkedHashMap<>(rows.get(0));
    }

    private static String reqText(Map<String, Object> body, String key) {
        String v = optText(body, key);
        if (v == null || v.isBlank()) throw bad("El campo " + key + " es obligatorio");
        return v;
    }

    private static String optText(Map<String, Object> body, String key) {
        Object v = body.get(key);
        return v == null ? null : v.toString().trim();
    }

    private static UUID reqUuid(Map<String, Object> body, String key) {
        UUID u = optUuid(body, key);
        if (u == null) throw bad("El campo " + key + " debe ser un UUID válido");
        return u;
    }

    private static UUID optUuid(Map<String, Object> body, String key) {
        Object v = body.get(key);
        if (v == null || v.toString().isBlank()) return null;
        try { return UUID.fromString(v.toString().trim()); }
        catch (IllegalArgumentException ex) { throw bad("UUID inválido en " + key); }
    }

    private static long reqLong(Map<String, Object> body, String key) {
        Long val = optLong(body, key);
        if (val == null) throw bad("El campo " + key + " es obligatorio");
        return val;
    }

    private static Long optLong(Map<String, Object> body, String key) {
        Object v = body.get(key);
        if (v == null || v.toString().isBlank()) return null;
        try { return Long.parseLong(v.toString().trim()); }
        catch (NumberFormatException ex) { throw bad("Valor numérico inválido en " + key); }
    }

    private static BigDecimal reqPositiveMoney(Map<String, Object> body, String key) {
        BigDecimal d = optDecimal(body, key);
        if (d == null || d.signum() <= 0) throw bad("El campo " + key + " debe ser mayor a cero");
        return d.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal optDecimal(Map<String, Object> body, String key) {
        Object v = body.get(key);
        if (v == null || v.toString().isBlank()) return null;
        try { return new BigDecimal(v.toString().trim()); }
        catch (NumberFormatException ex) { throw bad("Valor decimal inválido en " + key); }
    }

    private static LocalDate optDate(Map<String, Object> body, String key, LocalDate fallback) {
        Object v = body.get(key);
        if (v == null || v.toString().isBlank()) return fallback;
        try { return LocalDate.parse(v.toString().trim()); }
        catch (RuntimeException ex) { throw bad("Fecha inválida en " + key); }
    }

    private static ResponseStatusException bad(String msg) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, msg); }
    private static ResponseStatusException notFound(String msg) { return new ResponseStatusException(HttpStatus.NOT_FOUND, msg); }
    private static ResponseStatusException conflict(String msg) { return new ResponseStatusException(HttpStatus.CONFLICT, msg); }
}
