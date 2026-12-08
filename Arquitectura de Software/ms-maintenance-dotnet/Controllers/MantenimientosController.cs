using MaintenanceService.Data;
using MaintenanceService.Services;
using Microsoft.AspNetCore.Mvc;

namespace MaintenanceService.Controllers;

/// <summary>RF-57 (Bitácora de mantenimientos) y RF-58 (Daños por responsables con cargo financiero).</summary>
[ApiController]
[Route("api/v1")]
public sealed class MantenimientosController(MaintenanceDbContext db, ConjuntoAuthService auth) : ControllerBase
{
    public sealed record CreateMantenimientoDto(
        int? BienId,
        int? AmenityId,
        string Tipo,
        string Fecha,
        string Responsable,
        decimal Costo,
        string Descripcion,
        string? Evidencia,
        string? Estado);

    public sealed record CreateDanoDto(
        int? BienId,
        int? AmenityId,
        Guid ViviendaId,
        string ViviendaCodigo,
        string PersonaNombre,
        string Fecha,
        string Descripcion,
        decimal Costo,
        string Evidencia);

    [HttpGet("mantenimientos")]
    public async Task<IActionResult> ListarMantenimientos(CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        if (err != null) return err;

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', m.id,
                'bienId', m.bien_id,
                'bienDescripcion', b.descripcion,
                'amenityId', m.amenity_id,
                'amenityNombre', a."Name",
                'tipo', m.tipo,
                'fecha', to_char(m.fecha, 'YYYY-MM-DD'),
                'responsable', m.responsable,
                'costo', m.costo,
                'descripcion', m.descripcion,
                'evidencia', m.evidencia,
                'estado', m.estado,
                'registradoPor', m.registrado_por
            )::text
            FROM mantenimientos_bienes m
            LEFT JOIN bienes_inventario b ON b.id = m.bien_id
            LEFT JOIN amenities a ON a."Id" = m.amenity_id
            WHERE m.conjunto_id = @conjunto
            ORDER BY m.fecha DESC, m.id DESC
            """, ct, ("conjunto", actor!.ConjuntoId));
        return Ok(rows);
    }

    [HttpPost("mantenimientos")]
    public async Task<IActionResult> RegistrarMantenimiento([FromBody] CreateMantenimientoDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "TESORERO");
        if (err != null) return err;
        if (!dto.BienId.HasValue && !dto.AmenityId.HasValue)
            return UnprocessableEntity(new { detail = "Cada mantenimiento debe quedar ligado a un bien de inventario o espacio común (RF-57)." });
        if (dto.Costo < 0) return UnprocessableEntity(new { detail = "El costo no puede ser negativo." });
        if (!DateTime.TryParse(dto.Fecha, out var fecha)) return BadRequest(new { detail = "Fecha inválida." });

        var tipo = string.IsNullOrWhiteSpace(dto.Tipo) ? "PREVENTIVO" : dto.Tipo.Trim().ToUpperInvariant();
        if (tipo is not ("PREVENTIVO" or "CORRECTIVO")) return BadRequest(new { detail = "Tipo debe ser PREVENTIVO o CORRECTIVO." });
        var estado = string.IsNullOrWhiteSpace(dto.Estado) ? "COMPLETADO" : dto.Estado.Trim().ToUpperInvariant();

        var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
            INSERT INTO mantenimientos_bienes(
                conjunto_id, bien_id, amenity_id, tipo, fecha, responsable, costo, descripcion, evidencia, estado, registrado_por
            ) VALUES (@conjunto, @bien, @am, @tipo, @fecha, @resp, @costo, @desc, @ev, @est, @actor)
            RETURNING jsonb_build_object('id', id, 'tipo', tipo, 'fecha', to_char(fecha, 'YYYY-MM-DD'), 'costo', costo, 'estado', estado)::text
            """, ct,
            ("conjunto", actor!.ConjuntoId),
            ("bien", dto.BienId),
            ("am", dto.AmenityId),
            ("tipo", tipo),
            ("fecha", fecha.Date),
            ("resp", dto.Responsable.Trim()),
            ("costo", dto.Costo),
            ("desc", dto.Descripcion.Trim()),
            ("ev", string.IsNullOrWhiteSpace(dto.Evidencia) ? null : dto.Evidencia.Trim()),
            ("est", estado),
            ("actor", actor.Username));
        return StatusCode(201, created);
    }

    [HttpGet("danos")]
    public async Task<IActionResult> ListarDanos(CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        if (err != null) return err;

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', d.id,
                'bienId', d.bien_id,
                'bienDescripcion', b.descripcion,
                'amenityId', d.amenity_id,
                'amenityNombre', a."Name",
                'viviendaId', d.vivienda_id,
                'viviendaCodigo', d.vivienda_codigo,
                'personaNombre', d.persona_nombre,
                'fecha', to_char(d.fecha, 'YYYY-MM-DD'),
                'descripcion', d.descripcion,
                'costo', d.costo,
                'evidencia', d.evidencia,
                'cargoFinancieroId', d.cargo_financiero_id,
                'estado', d.estado,
                'registradoPor', d.registrado_por
            )::text
            FROM danos_bienes d
            LEFT JOIN bienes_inventario b ON b.id = d.bien_id
            LEFT JOIN amenities a ON a."Id" = d.amenity_id
            WHERE d.conjunto_id = @conjunto
            ORDER BY d.fecha DESC, d.id DESC
            """, ct, ("conjunto", actor!.ConjuntoId));
        return Ok(rows);
    }

    [HttpPost("danos")]
    public async Task<IActionResult> RegistrarDano([FromBody] CreateDanoDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE");
        if (err != null) return err;
        if (!dto.BienId.HasValue && !dto.AmenityId.HasValue)
            return UnprocessableEntity(new { detail = "Indique el bien de inventario o espacio común afectado." });
        if (dto.Costo <= 0) return UnprocessableEntity(new { detail = "El costo de reparación debe ser mayor a cero." });
        if (string.IsNullOrWhiteSpace(dto.Evidencia))
            return BadRequest(new { detail = "Debe registrar evidencia del daño." });
        if (!DateTime.TryParse(dto.Fecha, out var fecha)) return BadRequest(new { detail = "Fecha inválida." });

        // Generar cargo automático en finanzas (RF-58, RN-05)
        var cargoId = await auth.CreateFinancialChargeAsync(
            actor!,
            dto.ViviendaId,
            dto.ViviendaCodigo.Trim(),
            dto.PersonaNombre.Trim(),
            "DANO",
            dto.Costo,
            "ING-08",
            ct);

        var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
            INSERT INTO danos_bienes(
                conjunto_id, bien_id, amenity_id, vivienda_id, vivienda_codigo, persona_nombre,
                fecha, descripcion, costo, evidencia, cargo_financiero_id, estado, registrado_por
            ) VALUES (@conjunto, @bien, @am, @viv, @cod, @nom, @fecha, @desc, @costo, @ev, @cargo, @est, @actor)
            RETURNING jsonb_build_object(
                'id', id, 'viviendaCodigo', vivienda_codigo, 'costo', costo,
                'cargoFinancieroId', cargo_financiero_id, 'estado', estado
            )::text
            """, ct,
            ("conjunto", actor!.ConjuntoId),
            ("bien", dto.BienId),
            ("am", dto.AmenityId),
            ("viv", dto.ViviendaId),
            ("cod", dto.ViviendaCodigo.Trim()),
            ("nom", dto.PersonaNombre.Trim()),
            ("fecha", fecha.Date),
            ("desc", dto.Descripcion.Trim()),
            ("costo", dto.Costo),
            ("ev", dto.Evidencia.Trim()),
            ("cargo", cargoId),
            ("est", cargoId.HasValue ? "COBRADO" : "REGISTRADO"),
            ("actor", actor.Username));
        return StatusCode(201, created);
    }
}
