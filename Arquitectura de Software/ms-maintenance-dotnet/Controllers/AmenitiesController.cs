using MaintenanceService.Data;
using MaintenanceService.Services;
using Microsoft.AspNetCore.Mvc;

namespace MaintenanceService.Controllers;

/// <summary>RF-47 (Catálogo de espacios) y RF-54 (Reportes de uso e infraestructura).</summary>
[ApiController]
[Route("api/v1/amenities")]
public sealed class AmenitiesController(MaintenanceDbContext db, ConjuntoAuthService auth) : ControllerBase
{
    public sealed record AmenityUpsertDto(
        string Name,
        string Description,
        int MaxCapacity,
        bool RequiresDeposit,
        decimal DepositAmount,
        decimal HourlyRate,
        string? TipoEspacio,
        string? DiasPermitidos,
        string? HorarioInicio,
        string? HorarioFin,
        int? AnticipacionHoras,
        bool? RequiereAutorizacion,
        string? Status);

    public sealed record AmenityStatusDto(bool Activo, string? Status);

    [HttpGet]
    public async Task<IActionResult> GetAmenities(CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        if (err != null) return err;

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', "Id",
                'name', "Name",
                'description', "Description",
                'maxCapacity', "MaxCapacity",
                'requiresDeposit', "RequiresDeposit",
                'depositAmount', "DepositAmount",
                'hourlyRate', "HourlyRate",
                'status', "Status",
                'tipoEspacio', tipo_espacio,
                'diasPermitidos', dias_permitidos,
                'horarioInicio', horario_inicio,
                'horarioFin', horario_fin,
                'anticipacionHoras', anticipacion_horas,
                'requiereAutorizacion', requiere_autorizacion,
                'activo', activo,
                'createdAt', "CreatedAt"
            )::text
            FROM amenities
            WHERE conjunto_id = @conjunto
            ORDER BY activo DESC, "Name"
            """, ct, ("conjunto", actor!.ConjuntoId));
        return Ok(rows);
    }

    [HttpPost]
    public async Task<IActionResult> CreateAmenity([FromBody] AmenityUpsertDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE");
        if (err != null) return err;
        if (string.IsNullOrWhiteSpace(dto.Name)) return BadRequest(new { detail = "El nombre del espacio es obligatorio." });
        if (dto.MaxCapacity < 0 || dto.DepositAmount < 0 || dto.HourlyRate < 0)
            return BadRequest(new { detail = "El aforo, garantía y tarifa no pueden ser negativos." });

        var tipo = string.IsNullOrWhiteSpace(dto.TipoEspacio) ? "RESERVABLE" : dto.TipoEspacio.Trim().ToUpperInvariant();
        if (tipo is not ("RESERVABLE" or "INFRAESTRUCTURA"))
            return BadRequest(new { detail = "tipoEspacio debe ser RESERVABLE o INFRAESTRUCTURA." });

        var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
            INSERT INTO amenities(
                "Name", "Description", "MaxCapacity", "RequiresDeposit", "DepositAmount", "HourlyRate",
                "Status", "CreatedAt", conjunto_id, tipo_espacio, dias_permitidos, horario_inicio,
                horario_fin, anticipacion_horas, requiere_autorizacion, activo
            ) VALUES (
                @name, @desc, @cap, @reqDep, @depAmt, @rate,
                @status, CURRENT_TIMESTAMP, @conjunto, @tipo, @dias, @hIni, @hFin, @antic, @reqAuth, true
            )
            RETURNING jsonb_build_object(
                'id', "Id", 'name', "Name", 'description', "Description", 'maxCapacity', "MaxCapacity",
                'requiresDeposit', "RequiresDeposit", 'depositAmount', "DepositAmount", 'hourlyRate', "HourlyRate",
                'status', "Status", 'tipoEspacio', tipo_espacio, 'diasPermitidos', dias_permitidos,
                'horarioInicio', horario_inicio, 'horarioFin', horario_fin, 'anticipacionHoras', anticipacion_horas,
                'requiereAutorizacion', requiere_autorizacion, 'activo', activo
            )::text
            """, ct,
            ("name", dto.Name.Trim()),
            ("desc", (dto.Description ?? "").Trim()),
            ("cap", dto.MaxCapacity),
            ("reqDep", dto.RequiresDeposit),
            ("depAmt", dto.DepositAmount),
            ("rate", dto.HourlyRate),
            ("status", string.IsNullOrWhiteSpace(dto.Status) ? "DISPONIBLE" : dto.Status.Trim().ToUpperInvariant()),
            ("conjunto", actor!.ConjuntoId),
            ("tipo", tipo),
            ("dias", string.IsNullOrWhiteSpace(dto.DiasPermitidos) ? "Lunes a Domingo" : dto.DiasPermitidos.Trim()),
            ("hIni", string.IsNullOrWhiteSpace(dto.HorarioInicio) ? "08:00" : dto.HorarioInicio.Trim()),
            ("hFin", string.IsNullOrWhiteSpace(dto.HorarioFin) ? "22:00" : dto.HorarioFin.Trim()),
            ("antic", Math.Max(0, dto.AnticipacionHoras ?? 24)),
            ("reqAuth", dto.RequiereAutorizacion ?? true));

        return StatusCode(201, created);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateAmenity(int id, [FromBody] AmenityUpsertDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE");
        if (err != null) return err;
        if (dto.MaxCapacity < 0 || dto.DepositAmount < 0 || dto.HourlyRate < 0)
            return BadRequest(new { detail = "El aforo, garantía y tarifa no pueden ser negativos." });

        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE amenities SET
                "Name" = @name,
                "Description" = @desc,
                "MaxCapacity" = @cap,
                "RequiresDeposit" = @reqDep,
                "DepositAmount" = @depAmt,
                "HourlyRate" = @rate,
                "Status" = COALESCE(@status::text, "Status"),
                tipo_espacio = COALESCE(@tipo::text, tipo_espacio),
                dias_permitidos = COALESCE(@dias::text, dias_permitidos),
                horario_inicio = COALESCE(@hIni::text, horario_inicio),
                horario_fin = COALESCE(@hFin::text, horario_fin),
                anticipacion_horas = COALESCE(@antic::int, anticipacion_horas),
                requiere_autorizacion = COALESCE(@reqAuth::boolean, requiere_autorizacion)
            WHERE "Id" = @id AND conjunto_id = @conjunto
            RETURNING jsonb_build_object(
                'id', "Id", 'name', "Name", 'description', "Description", 'maxCapacity', "MaxCapacity",
                'requiresDeposit', "RequiresDeposit", 'depositAmount', "DepositAmount", 'hourlyRate', "HourlyRate",
                'status', "Status", 'tipoEspacio', tipo_espacio, 'diasPermitidos', dias_permitidos,
                'horarioInicio', horario_inicio, 'horarioFin', horario_fin, 'anticipacionHoras', anticipacion_horas,
                'requiereAutorizacion', requiere_autorizacion, 'activo', activo
            )::text
            """, ct,
            ("id", id),
            ("conjunto", actor!.ConjuntoId),
            ("name", dto.Name.Trim()),
            ("desc", (dto.Description ?? "").Trim()),
            ("cap", dto.MaxCapacity),
            ("reqDep", dto.RequiresDeposit),
            ("depAmt", dto.DepositAmount),
            ("rate", dto.HourlyRate),
            ("status", string.IsNullOrWhiteSpace(dto.Status) ? null : dto.Status.Trim().ToUpperInvariant()),
            ("tipo", string.IsNullOrWhiteSpace(dto.TipoEspacio) ? null : dto.TipoEspacio.Trim().ToUpperInvariant()),
            ("dias", string.IsNullOrWhiteSpace(dto.DiasPermitidos) ? null : dto.DiasPermitidos.Trim()),
            ("hIni", string.IsNullOrWhiteSpace(dto.HorarioInicio) ? null : dto.HorarioInicio.Trim()),
            ("hFin", string.IsNullOrWhiteSpace(dto.HorarioFin) ? null : dto.HorarioFin.Trim()),
            ("antic", dto.AnticipacionHoras),
            ("reqAuth", dto.RequiereAutorizacion));

        return updated is null ? NotFound(new { detail = "Espacio común no encontrado." }) : Ok(updated);
    }

    [HttpPatch("{id:int}/estado")]
    public async Task<IActionResult> ToggleAmenity(int id, [FromBody] AmenityStatusDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE");
        if (err != null) return err;

        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE amenities SET
                activo = @activo,
                "Status" = COALESCE(@status::text, CASE WHEN @activo THEN 'DISPONIBLE' ELSE 'INACTIVO' END)
            WHERE "Id" = @id AND conjunto_id = @conjunto
            RETURNING jsonb_build_object('id', "Id", 'name', "Name", 'activo', activo, 'status', "Status")::text
            """, ct,
            ("id", id),
            ("conjunto", actor!.ConjuntoId),
            ("activo", dto.Activo),
            ("status", string.IsNullOrWhiteSpace(dto.Status) ? null : dto.Status.Trim().ToUpperInvariant()));

        return updated is null ? NotFound(new { detail = "Espacio común no encontrado." }) : Ok(updated);
    }

    /// <summary>RF-54: Reporte de uso por espacio, ingresos por alquiler y costos de mantenimiento por rango de fechas.</summary>
    [HttpGet("reporte-uso")]
    public async Task<IActionResult> ReporteUso([FromQuery] string? desde, [FromQuery] string? hasta, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        if (err != null) return err;

        var d1 = DateTime.TryParse(desde, out var p1) ? p1.Date : new DateTime(DateTime.UtcNow.Year, 1, 1);
        var d2 = DateTime.TryParse(hasta, out var p2) ? p2.Date : DateTime.UtcNow.Date.AddDays(30);

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'amenityId', a."Id",
                'nombre', a."Name",
                'tipoEspacio', a.tipo_espacio,
                'totalReservas', COALESCE((
                    SELECT COUNT(*) FROM reservations r
                    WHERE r.conjunto_id = a.conjunto_id AND r."AmenityId" = a."Id"
                      AND r."ReservationDate"::date BETWEEN @d1 AND @d2
                      AND r."Status" NOT IN ('RECHAZADA', 'CANCELADA')
                ), 0),
                'ingresosAlquiler', COALESCE((
                    SELECT SUM(r.costo_total) FROM reservations r
                    WHERE r.conjunto_id = a.conjunto_id AND r."AmenityId" = a."Id"
                      AND r."ReservationDate"::date BETWEEN @d1 AND @d2
                      AND r.pago_confirmado = true
                ), 0),
                'danosCobrados', COALESCE((
                    SELECT SUM(r.costo_danos) FROM reservations r
                    WHERE r.conjunto_id = a.conjunto_id AND r."AmenityId" = a."Id"
                      AND r."ReservationDate"::date BETWEEN @d1 AND @d2
                ), 0),
                'mantenimientosCount', COALESCE((
                    SELECT COUNT(*) FROM mantenimientos_bienes m
                    WHERE m.conjunto_id = a.conjunto_id AND m.amenity_id = a."Id"
                      AND m.fecha BETWEEN @d1 AND @d2
                ), 0),
                'costoMantenimiento', COALESCE((
                    SELECT SUM(m.costo) FROM mantenimientos_bienes m
                    WHERE m.conjunto_id = a.conjunto_id AND m.amenity_id = a."Id"
                      AND m.fecha BETWEEN @d1 AND @d2
                ), 0)
            )::text
            FROM amenities a
            WHERE a.conjunto_id = @conjunto
            ORDER BY a."Name"
            """, ct, ("conjunto", actor!.ConjuntoId), ("d1", d1), ("d2", d2));

        return Ok(new { desde = d1.ToString("yyyy-MM-dd"), hasta = d2.ToString("yyyy-MM-dd"), espacios = rows });
    }
}
