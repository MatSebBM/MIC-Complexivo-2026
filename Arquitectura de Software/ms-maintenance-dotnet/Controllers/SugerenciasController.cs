using MaintenanceService.Data;
using MaintenanceService.Services;
using Microsoft.AspNetCore.Mvc;

namespace MaintenanceService.Controllers;

/// <summary>HU-12: Sugerencias y quejas (RF-78 a RF-81, RN-18).</summary>
[ApiController]
[Route("api/v1/sugerencias")]
public sealed class SugerenciasController(MaintenanceDbContext db, ConjuntoAuthService auth) : ControllerBase
{
    public sealed record CreateSugerenciaDto(
        Guid? ViviendaId,
        string ViviendaCodigo,
        string Tipo,
        string Asunto,
        string Descripcion,
        string? AutorNombre);

    public sealed record GestionarSugerenciaDto(
        string? AsignadoA,
        string Estado,
        string? Respuesta);

    [HttpGet]
    public async Task<IActionResult> Listar(
        [FromQuery] string? tipo,
        [FromQuery] string? estado,
        CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        if (err != null) return err;

        var soloPropios = !actor!.IsAdminStaff;
        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', id,
                'codigoSeguimiento', codigo_seguimiento,
                'viviendaId', vivienda_id,
                'viviendaCodigo', vivienda_codigo,
                'autorNombre', autor_nombre,
                'tipo', tipo,
                'asunto', asunto,
                'descripcion', descripcion,
                'estado', estado,
                'asignadoA', asignado_a,
                'respuesta', respuesta,
                'respondidoPor', respondido_por,
                'respondidoEn', respondido_en,
                'creadoEn', creado_en
            )::text
            FROM sugerencias_quejas
            WHERE conjunto_id = @conjunto
              AND (@tipo::text IS NULL OR tipo = @tipo::text)
              AND (@estado::text IS NULL OR estado = @estado::text)
              AND (@soloPropios = false OR usuario_id::text = @uid)
            ORDER BY creado_en DESC, id DESC
            """, ct,
            ("conjunto", actor.ConjuntoId),
            ("tipo", string.IsNullOrWhiteSpace(tipo) ? null : tipo.Trim().ToUpperInvariant()),
            ("estado", string.IsNullOrWhiteSpace(estado) ? null : estado.Trim().ToUpperInvariant()),
            ("soloPropios", soloPropios),
            ("uid", actor.UserId));
        return Ok(rows);
    }

    [HttpPost]
    public async Task<IActionResult> Crear([FromBody] CreateSugerenciaDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        if (err != null) return err;

        var tipo = (dto.Tipo ?? "").Trim().ToUpperInvariant();
        if (tipo is not ("SUGERENCIA" or "QUEJA"))
            return BadRequest(new { detail = "tipo debe ser SUGERENCIA o QUEJA." });
        if (string.IsNullOrWhiteSpace(dto.Asunto) || string.IsNullOrWhiteSpace(dto.Descripcion) || string.IsNullOrWhiteSpace(dto.ViviendaCodigo))
            return BadRequest(new { detail = "Vivienda, asunto y descripción son obligatorios (RN-18)." });

        var nextObj = await PgQueryHelper.ExecuteScalarAsync(db,
            "SELECT COALESCE(COUNT(*), 0) + 1 FROM sugerencias_quejas WHERE conjunto_id = @conjunto",
            ct, ("conjunto", actor!.ConjuntoId));
        var seq = Convert.ToInt32(nextObj);
        var codigo = $"SQ-{DateTime.UtcNow.Year}-{seq:D4}";
        Guid? uidGuid = Guid.TryParse(actor.UserId, out var parsedUid) ? parsedUid : null;

        var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
            INSERT INTO sugerencias_quejas(
                conjunto_id, codigo_seguimiento, vivienda_id, vivienda_codigo, usuario_id,
                autor_nombre, tipo, asunto, descripcion, estado, asignado_a
            ) VALUES (
                @conjunto, @cod, @vivId, @vivCod, @uid, @autor, @tipo, @asunto, @desc, 'RECIBIDO', 'ADMINISTRADOR'
            )
            RETURNING jsonb_build_object(
                'id', id, 'codigoSeguimiento', codigo_seguimiento, 'tipo', tipo,
                'asunto', asunto, 'estado', estado, 'asignadoA', asignado_a, 'creadoEn', creado_en
            )::text
            """, ct,
            ("conjunto", actor.ConjuntoId),
            ("cod", codigo),
            ("vivId", dto.ViviendaId),
            ("vivCod", dto.ViviendaCodigo.Trim()),
            ("uid", uidGuid),
            ("autor", string.IsNullOrWhiteSpace(dto.AutorNombre) ? actor.Username : dto.AutorNombre.Trim()),
            ("tipo", tipo),
            ("asunto", dto.Asunto.Trim()),
            ("desc", dto.Descripcion.Trim()));
        return StatusCode(201, created);
    }

    [HttpPatch("{id:int}/gestionar")]
    public async Task<IActionResult> Gestionar(int id, [FromBody] GestionarSugerenciaDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO");
        if (err != null) return err;

        var estado = (dto.Estado ?? "").Trim().ToUpperInvariant();
        if (estado is not ("RECIBIDO" or "EN_REVISION" or "RESPONDIDO" or "CERRADO"))
            return BadRequest(new { detail = "Estado inválido (RECIBIDO, EN_REVISION, RESPONDIDO, CERRADO)." });

        var current = await PgQueryHelper.QueryJsonSingleAsync(db,
            "SELECT jsonb_build_object('respuesta', respuesta)::text FROM sugerencias_quejas WHERE id=@id AND conjunto_id=@conjunto",
            ct, ("id", id), ("conjunto", actor!.ConjuntoId));
        if (current is null) return NotFound(new { detail = "Caso no encontrado." });

        var respActual = current.Value.TryGetProperty("respuesta", out var rEl) && rEl.ValueKind == System.Text.Json.JsonValueKind.String
            ? rEl.GetString()
            : null;
        var respuestaFinal = !string.IsNullOrWhiteSpace(dto.Respuesta) ? dto.Respuesta.Trim() : respActual;

        if (estado is "RESPONDIDO" or "CERRADO" && string.IsNullOrWhiteSpace(respuestaFinal))
            return UnprocessableEntity(new { detail = "Ningún caso puede marcarse como respondido o cerrado sin una respuesta registrada (RF-79)." });

        var asignado = string.IsNullOrWhiteSpace(dto.AsignadoA) ? null : dto.AsignadoA.Trim().ToUpperInvariant();
        if (asignado is not null and not ("ADMINISTRADOR" or "DIRECTORIO"))
            return BadRequest(new { detail = "asignadoA debe ser ADMINISTRADOR o DIRECTORIO." });

        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE sugerencias_quejas SET
                asignado_a = COALESCE(@asig::text, asignado_a),
                estado = @est,
                respuesta = COALESCE(@resp::text, respuesta),
                respondido_por = CASE WHEN @resp::text IS NOT NULL THEN @actor ELSE respondido_por END,
                respondido_en = CASE WHEN @resp::text IS NOT NULL THEN CURRENT_TIMESTAMP ELSE respondido_en END
            WHERE id = @id AND conjunto_id = @conjunto
            RETURNING jsonb_build_object(
                'id', id, 'codigoSeguimiento', codigo_seguimiento, 'estado', estado,
                'asignadoA', asignado_a, 'respuesta', respuesta, 'respondidoPor', respondido_por
            )::text
            """, ct,
            ("id", id),
            ("conjunto", actor.ConjuntoId),
            ("asig", asignado),
            ("est", estado),
            ("resp", string.IsNullOrWhiteSpace(dto.Respuesta) ? null : dto.Respuesta.Trim()),
            ("actor", actor.Username));
        return Ok(updated);
    }

    [HttpGet("informe")]
    public async Task<IActionResult> Informe([FromQuery] string? desde, [FromQuery] string? hasta, [FromQuery] string? tipo, [FromQuery] string? estado, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        if (err != null) return err;

        var d1 = DateTime.TryParse(desde, out var p1) ? p1.Date : new DateTime(DateTime.UtcNow.Year, 1, 1);
        var d2 = DateTime.TryParse(hasta, out var p2) ? p2.Date : DateTime.UtcNow.Date.AddDays(1);

        var casos = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', id, 'codigoSeguimiento', codigo_seguimiento, 'viviendaCodigo', vivienda_codigo,
                'autorNombre', autor_nombre, 'tipo', tipo, 'asunto', asunto, 'estado', estado,
                'asignadoA', asignado_a, 'respuesta', respuesta, 'creadoEn', creado_en
            )::text
            FROM sugerencias_quejas
            WHERE conjunto_id = @conjunto
              AND creado_en::date BETWEEN @d1 AND @d2
              AND (@tipo::text IS NULL OR tipo = @tipo::text)
              AND (@estado::text IS NULL OR estado = @estado::text)
            ORDER BY creado_en DESC
            """, ct,
            ("conjunto", actor!.ConjuntoId),
            ("d1", d1),
            ("d2", d2),
            ("tipo", string.IsNullOrWhiteSpace(tipo) ? null : tipo.Trim().ToUpperInvariant()),
            ("estado", string.IsNullOrWhiteSpace(estado) ? null : estado.Trim().ToUpperInvariant()));

        var resumen = await PgQueryHelper.QueryJsonSingleAsync(db, """
            SELECT jsonb_build_object(
                'total', COUNT(*),
                'sugerencias', COUNT(*) FILTER (WHERE tipo = 'SUGERENCIA'),
                'quejas', COUNT(*) FILTER (WHERE tipo = 'QUEJA'),
                'recibidos', COUNT(*) FILTER (WHERE estado = 'RECIBIDO'),
                'enRevision', COUNT(*) FILTER (WHERE estado = 'EN_REVISION'),
                'respondidos', COUNT(*) FILTER (WHERE estado = 'RESPONDIDO'),
                'cerrados', COUNT(*) FILTER (WHERE estado = 'CERRADO')
            )::text
            FROM sugerencias_quejas
            WHERE conjunto_id = @conjunto
              AND creado_en::date BETWEEN @d1 AND @d2
              AND (@tipo::text IS NULL OR tipo = @tipo::text)
              AND (@estado::text IS NULL OR estado = @estado::text)
            """, ct,
            ("conjunto", actor.ConjuntoId),
            ("d1", d1),
            ("d2", d2),
            ("tipo", string.IsNullOrWhiteSpace(tipo) ? null : tipo.Trim().ToUpperInvariant()),
            ("estado", string.IsNullOrWhiteSpace(estado) ? null : estado.Trim().ToUpperInvariant()));

        return Ok(new { desde = d1.ToString("yyyy-MM-dd"), hasta = d2.ToString("yyyy-MM-dd"), resumen, casos });
    }
}
