using MaintenanceService.Data;
using MaintenanceService.Services;
using Microsoft.AspNetCore.Mvc;

namespace MaintenanceService.Controllers;

/// <summary>RF-48 a RF-53: Reservas, prioridad comunitaria, entrega/daños, suspensiones y mudanzas.</summary>
[ApiController]
[Route("api/v1")]
public sealed class ReservationsController(MaintenanceDbContext db, ConjuntoAuthService auth) : ControllerBase
{
    public sealed record CreateReservationDto(
        int AmenityId,
        Guid? ViviendaId,
        string UnitCode,
        string ResidentName,
        string? ResidentType,
        string ReservationDate,
        string StartTime,
        string EndTime);

    public sealed record CommunityEventDto(
        int AmenityId,
        string TituloEvento,
        string ReservationDate,
        string StartTime,
        string EndTime);

    public sealed record ReviewReservationDto(string Status, bool? PagoConfirmado, string? MotivoRechazo);

    public sealed record InspectionDto(string? CheckInNotes, string? CheckOutNotes, string? DanosReportados, decimal? CostoDanos);

    public sealed record CreateSuspensionDto(
        Guid ViviendaId,
        string ViviendaCodigo,
        string PersonaNombre,
        string Motivo,
        string? ResolucionAsamblea,
        string FechaInicio,
        string FechaFin);

    public sealed record LiftSuspensionDto(string MotivoLevantamiento);

    public sealed record CreateMudanzaDto(
        Guid ViviendaId,
        string ViviendaCodigo,
        string PersonaNombre,
        string Tipo,
        string FechaInicio,
        string FechaFin,
        string? Placa,
        string Observaciones);

    public sealed record UpdateMudanzaEstadoDto(string Estado);

    [HttpGet("reservations")]
    public async Task<IActionResult> GetReservations([FromQuery] string? status, [FromQuery] bool soloMias, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        if (err != null) return err;

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', r."Id",
                'amenityId', r."AmenityId",
                'amenityName', r."AmenityName",
                'viviendaId', r.vivienda_id,
                'unitCode', r."UnitCode",
                'residentName', r."ResidentName",
                'residentType', r."ResidentType",
                'reservationDate', to_char(r."ReservationDate", 'YYYY-MM-DD'),
                'startTime', r."StartTime",
                'endTime', r."EndTime",
                'status', r."Status",
                'depositPaid', r."DepositPaid",
                'pagoConfirmado', r.pago_confirmado,
                'costoTotal', r.costo_total,
                'esEventoComunitario', r.es_evento_comunitario,
                'desplazadaPorId', r.desplazada_por_id,
                'motivoDesplazamiento', r.motivo_desplazamiento,
                'checkInNotes', r."CheckInNotes",
                'checkOutNotes', r."CheckOutNotes",
                'danosReportados', r.danos_reportados,
                'costoDanos', r.costo_danos,
                'cargoFinancieroId', r.cargo_financiero_id,
                'aprobadoPor', r.aprobado_por,
                'motivoRechazo', r.motivo_rechazo,
                'createdAt', r."CreatedAt"
            )::text
            FROM reservations r
            WHERE r.conjunto_id = @conjunto
              AND (@status::text IS NULL OR r."Status" = @status::text)
              AND (@soloMias = false OR r.usuario_id::text = @uid)
            ORDER BY r."ReservationDate" DESC, r."StartTime" ASC
            """, ct,
            ("conjunto", actor!.ConjuntoId),
            ("status", string.IsNullOrWhiteSpace(status) ? null : status.Trim().ToUpperInvariant()),
            ("soloMias", soloMias && !actor.IsAdminStaff),
            ("uid", actor.UserId));
        return Ok(rows);
    }

    [HttpPost("reservations")]
    public async Task<IActionResult> CreateReservation([FromBody] CreateReservationDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE");
        if (err != null) return err;

        if (!DateTime.TryParse(dto.ReservationDate, out var resDate))
            return BadRequest(new { detail = "Fecha de reserva inválida (use AAAA-MM-DD)." });
        if (!TimeSpan.TryParse(dto.StartTime, out var tStart) || !TimeSpan.TryParse(dto.EndTime, out var tEnd) || tEnd <= tStart)
            return BadRequest(new { detail = "El horario de fin debe ser posterior al de inicio." });

        // 1. Verificar reglas del espacio (RF-47, RF-48)
        var amenity = await PgQueryHelper.QueryJsonSingleAsync(db, """
            SELECT jsonb_build_object(
                'id', "Id", 'name', "Name", 'status', "Status", 'activo', activo,
                'tipoEspacio', tipo_espacio, 'horarioInicio', horario_inicio, 'horarioFin', horario_fin,
                'anticipacionHoras', anticipacion_horas, 'hourlyRate', "HourlyRate", 'depositAmount', "DepositAmount",
                'requiresDeposit', "RequiresDeposit", 'requiereAutorizacion', requiere_autorizacion
            )::text
            FROM amenities WHERE "Id" = @id AND conjunto_id = @conjunto
            """, ct, ("id", dto.AmenityId), ("conjunto", actor!.ConjuntoId));
        if (amenity is null) return NotFound(new { detail = "Espacio común no encontrado." });

        var am = amenity.Value;
        if (!am.GetProperty("activo").GetBoolean() || am.GetProperty("status").GetString() != "DISPONIBLE")
            return Conflict(new { detail = "El espacio seleccionado no está disponible actualmente." });
        if (am.GetProperty("tipoEspacio").GetString() == "INFRAESTRUCTURA")
            return BadRequest(new { detail = "Este espacio corresponde a infraestructura crítica y no es reservable." });

        var hIni = TimeSpan.Parse(am.GetProperty("horarioInicio").GetString() ?? "08:00");
        var hFin = TimeSpan.Parse(am.GetProperty("horarioFin").GetString() ?? "22:00");
        if (tStart < hIni || tEnd > hFin)
            return UnprocessableEntity(new { detail = $"Horario fuera del reglamento del espacio ({hIni:hh\\:mm} a {hFin:hh\\:mm})." });

        var anticipacion = am.GetProperty("anticipacionHoras").GetInt32();
        var inicioEvento = DateTime.SpecifyKind(resDate.Date.Add(tStart), DateTimeKind.Local);
        if (!actor.IsAdminStaff && (inicioEvento - DateTime.Now).TotalHours < anticipacion)
            return UnprocessableEntity(new { detail = $"Debe solicitar la reserva con al menos {anticipacion} horas de anticipación (RF-48)." });

        // 2. Validar cruce de horarios (RF-48)
        var cruce = await PgQueryHelper.ExecuteScalarAsync(db, """
            SELECT EXISTS(
                SELECT 1 FROM reservations
                WHERE conjunto_id = @conjunto AND "AmenityId" = @amId
                  AND "ReservationDate"::date = @fecha
                  AND "Status" IN ('SOLICITADA', 'APROBADA', 'CONFIRMADA', 'EN_CURSO')
                  AND "StartTime" < @endT AND "EndTime" > @startT
            )
            """, ct,
            ("conjunto", actor.ConjuntoId),
            ("amId", dto.AmenityId),
            ("fecha", resDate.Date),
            ("startT", dto.StartTime),
            ("endT", dto.EndTime));
        if (cruce is true)
            return Conflict(new { detail = "Ya existe una reserva en ese espacio y franja horaria (cruce de horarios)." });

        // 3. Validar suspensión del derecho de uso (RF-52) y restricción por mora (RF-31)
        if (dto.ViviendaId.HasValue)
        {
            var suspendida = await PgQueryHelper.ExecuteScalarAsync(db, """
                SELECT EXISTS(
                    SELECT 1 FROM suspensiones_espacios
                    WHERE conjunto_id = @conjunto AND vivienda_id = @viv AND activa = true
                      AND @fecha BETWEEN fecha_inicio AND fecha_fin
                )
                """, ct, ("conjunto", actor.ConjuntoId), ("viv", dto.ViviendaId.Value), ("fecha", resDate.Date));
            if (suspendida is true)
                return Conflict(new { detail = "La vivienda tiene suspendido el derecho de uso de áreas comunes para esa fecha (RF-52)." });

            var eleg = await auth.CheckElegibilidadAsync(actor, dto.ViviendaId.Value, ct);
            if (eleg is not null && !eleg.PuedeReservar)
                return Conflict(new { detail = "La vivienda presenta una restricción activa por mora y no puede reservar espacios comunales (RF-31)." });
        }

        var hours = Math.Max(1m, (decimal)(tEnd - tStart).TotalHours);
        var hourlyRate = am.GetProperty("hourlyRate").GetDecimal();
        var deposit = am.GetProperty("requiresDeposit").GetBoolean() ? am.GetProperty("depositAmount").GetDecimal() : 0m;
        var costoTotal = Math.Round(hourlyRate * hours + deposit, 2);
        var reqAuth = am.GetProperty("requiereAutorizacion").GetBoolean();
        var initialStatus = (!reqAuth && costoTotal == 0m) ? "CONFIRMADA" : "SOLICITADA";

        Guid? uidGuid = Guid.TryParse(actor.UserId, out var parsedUid) ? parsedUid : null;
        var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
            INSERT INTO reservations(
                "AmenityId", "AmenityName", "ResidentId", "ResidentName", "ResidentType", "UnitCode",
                "ReservationDate", "StartTime", "EndTime", "Status", "DepositPaid", "CreatedAt",
                conjunto_id, vivienda_id, es_evento_comunitario, costo_total, pago_confirmado, usuario_id
            ) VALUES (
                @amId, @amName, 0, @resName, @resType, @unitCode,
                @resDate, @startT, @endT, @status, false, CURRENT_TIMESTAMP,
                @conjunto, @vivId, false, @costo, false, @uid
            )
            RETURNING jsonb_build_object(
                'id', "Id", 'amenityId', "AmenityId", 'amenityName', "AmenityName",
                'unitCode', "UnitCode", 'residentName', "ResidentName", 'status', "Status",
                'costoTotal', costo_total, 'reservationDate', to_char("ReservationDate", 'YYYY-MM-DD'),
                'startTime', "StartTime", 'endTime', "EndTime"
            )::text
            """, ct,
            ("amId", dto.AmenityId),
            ("amName", am.GetProperty("name").GetString() ?? "Espacio común"),
            ("resName", string.IsNullOrWhiteSpace(dto.ResidentName) ? actor.Username : dto.ResidentName.Trim()),
            ("resType", string.IsNullOrWhiteSpace(dto.ResidentType) ? "PROPIETARIO" : dto.ResidentType.Trim().ToUpperInvariant()),
            ("unitCode", (dto.UnitCode ?? "").Trim()),
            ("resDate", DateTime.SpecifyKind(resDate.Date, DateTimeKind.Utc)),
            ("startT", dto.StartTime),
            ("endT", dto.EndTime),
            ("status", initialStatus),
            ("conjunto", actor.ConjuntoId),
            ("vivId", dto.ViviendaId),
            ("costo", costoTotal),
            ("uid", uidGuid));

        return StatusCode(201, created);
    }

    /// <summary>RF-50: Evento comunitario (Asamblea/Directorio) con prioridad sobre reservas familiares.</summary>
    [HttpPost("reservations/evento-comunitario")]
    public async Task<IActionResult> CreateCommunityEvent([FromBody] CommunityEventDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO");
        if (err != null) return err;
        if (!DateTime.TryParse(dto.ReservationDate, out var resDate))
            return BadRequest(new { detail = "Fecha inválida." });

        var amName = await PgQueryHelper.ExecuteScalarAsync(db,
            "SELECT \"Name\" FROM amenities WHERE \"Id\"=@id AND conjunto_id=@conjunto",
            ct, ("id", dto.AmenityId), ("conjunto", actor!.ConjuntoId)) as string;
        if (amName == null) return NotFound(new { detail = "Espacio común no encontrado." });

        var eventoIdObj = await PgQueryHelper.ExecuteScalarAsync(db, """
            INSERT INTO reservations(
                "AmenityId", "AmenityName", "ResidentId", "ResidentName", "ResidentType", "UnitCode",
                "ReservationDate", "StartTime", "EndTime", "Status", "DepositPaid", "CreatedAt",
                conjunto_id, es_evento_comunitario, costo_total, pago_confirmado, aprobado_por, aprobado_en
            ) VALUES (
                @amId, @amName, 0, @titulo, 'COMUNITARIO', 'CONJUNTO',
                @resDate, @startT, @endT, 'CONFIRMADA', true, CURRENT_TIMESTAMP,
                @conjunto, true, 0, true, @actor, CURRENT_TIMESTAMP
            ) RETURNING "Id"
            """, ct,
            ("amId", dto.AmenityId),
            ("amName", amName),
            ("titulo", dto.TituloEvento.Trim()),
            ("resDate", DateTime.SpecifyKind(resDate.Date, DateTimeKind.Utc)),
            ("startT", dto.StartTime),
            ("endT", dto.EndTime),
            ("conjunto", actor.ConjuntoId),
            ("actor", actor.Username));
        var eventoId = Convert.ToInt32(eventoIdObj);

        // Desplazar reservas familiares solapadas y notificar (RF-50)
        var desplazadas = await PgQueryHelper.QueryJsonListAsync(db, """
            UPDATE reservations
            SET "Status" = 'DESPLAZADA_POR_EVENTO',
                desplazada_por_id = @evId,
                motivo_desplazamiento = @motivo
            WHERE conjunto_id = @conjunto AND "AmenityId" = @amId AND "Id" <> @evId
              AND es_evento_comunitario = false
              AND "ReservationDate"::date = @fecha
              AND "Status" IN ('SOLICITADA', 'APROBADA', 'CONFIRMADA')
              AND "StartTime" < @endT AND "EndTime" > @startT
            RETURNING jsonb_build_object('id', "Id", 'residentName', "ResidentName", 'unitCode', "UnitCode")::text
            """, ct,
            ("evId", eventoId),
            ("motivo", $"Desplazada por evento comunitario prioritario: {dto.TituloEvento.Trim()}"),
            ("conjunto", actor.ConjuntoId),
            ("amId", dto.AmenityId),
            ("fecha", resDate.Date),
            ("startT", dto.StartTime),
            ("endT", dto.EndTime));

        foreach (var d in desplazadas)
        {
            var dest = $"{d.GetProperty("residentName").GetString()} ({d.GetProperty("unitCode").GetString()})";
            await PgQueryHelper.ExecuteNonQueryAsync(db, """
                INSERT INTO notificaciones_operativas(conjunto_id, tipo, destinatario, asunto, mensaje)
                VALUES (@conjunto, 'PRIORIDAD_COMUNITARIA', @dest, @asunto, @msg)
                """, ct,
                ("conjunto", actor.ConjuntoId),
                ("dest", dest),
                ("asunto", $"Reserva desplazada por evento comunitario en {amName}"),
                ("msg", $"Su reserva del {resDate:yyyy-MM-dd} fue desplazada por '{dto.TituloEvento.Trim()}' conforme a RN-07."));
        }

        return StatusCode(201, new { eventoId, desplazadasCount = desplazadas.Count, desplazadas });
    }

    /// <summary>RF-49: Aprobación y confirmación de pago de la reserva.</summary>
    [HttpPatch("reservations/{id:int}/review")]
    public async Task<IActionResult> ReviewReservation(int id, [FromBody] ReviewReservationDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE");
        if (err != null) return err;

        var current = await PgQueryHelper.QueryJsonSingleAsync(db, """
            SELECT jsonb_build_object('id', "Id", 'costoTotal', costo_total, 'pagoConfirmado', pago_confirmado, 'status', "Status")::text
            FROM reservations WHERE "Id" = @id AND conjunto_id = @conjunto
            """, ct, ("id", id), ("conjunto", actor!.ConjuntoId));
        if (current is null) return NotFound(new { detail = "Reserva no encontrada." });

        var costo = current.Value.GetProperty("costoTotal").GetDecimal();
        var pago = dto.PagoConfirmado ?? current.Value.GetProperty("pagoConfirmado").GetBoolean();
        var targetStatus = dto.Status.Trim().ToUpperInvariant();
        if (targetStatus == "CONFIRMADA" && costo > 0m && !pago)
            return UnprocessableEntity(new { detail = "Una reserva con costo solo puede confirmarse cuando se registra el pago (RF-49)." });
        if (targetStatus == "APROBADA" && (costo == 0m || pago))
            targetStatus = "CONFIRMADA";

        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE reservations SET
                "Status" = @status,
                "DepositPaid" = @pago,
                pago_confirmado = @pago,
                aprobado_por = @actor,
                aprobado_en = CURRENT_TIMESTAMP,
                motivo_rechazo = COALESCE(@motivo::text, motivo_rechazo)
            WHERE "Id" = @id AND conjunto_id = @conjunto
            RETURNING jsonb_build_object('id', "Id", 'status', "Status", 'pagoConfirmado', pago_confirmado, 'costoTotal', costo_total)::text
            """, ct,
            ("id", id),
            ("conjunto", actor.ConjuntoId),
            ("status", targetStatus),
            ("pago", pago),
            ("actor", actor.Username),
            ("motivo", string.IsNullOrWhiteSpace(dto.MotivoRechazo) ? null : dto.MotivoRechazo.Trim()));

        return Ok(updated);
    }

    /// <summary>RF-51: Acta de entrega/recepción y cobro automático de daños al responsable (RN-05).</summary>
    [HttpPost("reservations/{id:int}/inspection")]
    public async Task<IActionResult> InspectReservation(int id, [FromBody] InspectionDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO");
        if (err != null) return err;

        var res = await PgQueryHelper.QueryJsonSingleAsync(db, """
            SELECT jsonb_build_object(
                'id', "Id", 'viviendaId', vivienda_id, 'unitCode', "UnitCode",
                'residentName', "ResidentName", 'cargoFinancieroId', cargo_financiero_id
            )::text
            FROM reservations WHERE "Id" = @id AND conjunto_id = @conjunto
            """, ct, ("id", id), ("conjunto", actor!.ConjuntoId));
        if (res is null) return NotFound(new { detail = "Reserva no encontrada." });

        long? cargoId = res.Value.TryGetProperty("cargoFinancieroId", out var cf) && cf.ValueKind == System.Text.Json.JsonValueKind.Number
            ? cf.GetInt64()
            : null;
        var costoDanos = Math.Max(0m, dto.CostoDanos ?? 0m);

        if (costoDanos > 0m && cargoId is null &&
            res.Value.TryGetProperty("viviendaId", out var vEl) &&
            vEl.ValueKind == System.Text.Json.JsonValueKind.String &&
            Guid.TryParse(vEl.GetString(), out var viviendaId))
        {
            cargoId = await auth.CreateFinancialChargeAsync(
                actor,
                viviendaId,
                res.Value.GetProperty("unitCode").GetString() ?? "SIN-COD",
                res.Value.GetProperty("residentName").GetString() ?? "Residente",
                "DANO",
                costoDanos,
                "ING-08",
                ct);
        }

        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE reservations SET
                "CheckInNotes" = COALESCE(@ci::text, "CheckInNotes"),
                "CheckOutNotes" = COALESCE(@co::text, "CheckOutNotes"),
                danos_reportados = COALESCE(@danos::text, danos_reportados),
                costo_danos = @costoDanos,
                cargo_financiero_id = COALESCE(@cargoId::bigint, cargo_financiero_id),
                "Status" = CASE WHEN @co::text IS NOT NULL THEN 'FINALIZADA' ELSE "Status" END
            WHERE "Id" = @id AND conjunto_id = @conjunto
            RETURNING jsonb_build_object(
                'id', "Id", 'status', "Status", 'checkInNotes', "CheckInNotes", 'checkOutNotes', "CheckOutNotes",
                'danosReportados', danos_reportados, 'costoDanos', costo_danos, 'cargoFinancieroId', cargo_financiero_id
            )::text
            """, ct,
            ("id", id),
            ("conjunto", actor.ConjuntoId),
            ("ci", string.IsNullOrWhiteSpace(dto.CheckInNotes) ? null : dto.CheckInNotes.Trim()),
            ("co", string.IsNullOrWhiteSpace(dto.CheckOutNotes) ? null : dto.CheckOutNotes.Trim()),
            ("danos", string.IsNullOrWhiteSpace(dto.DanosReportados) ? null : dto.DanosReportados.Trim()),
            ("costoDanos", costoDanos),
            ("cargoId", cargoId));

        return Ok(updated);
    }

    // ==================== RF-52: Suspensiones del derecho de uso ====================

    [HttpGet("suspensiones-espacios")]
    public async Task<IActionResult> GetSuspensiones(CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        if (err != null) return err;

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', id, 'viviendaId', vivienda_id, 'viviendaCodigo', vivienda_codigo,
                'personaNombre', persona_nombre, 'motivo', motivo, 'resolucionAsamblea', resolucion_asamblea,
                'fechaInicio', to_char(fecha_inicio, 'YYYY-MM-DD'), 'fechaFin', to_char(fecha_fin, 'YYYY-MM-DD'),
                'activa', activa, 'motivoLevantamiento', motivo_levantamiento, 'registradoPor', registrado_por
            )::text
            FROM suspensiones_espacios WHERE conjunto_id = @conjunto ORDER BY activa DESC, fecha_inicio DESC
            """, ct, ("conjunto", actor!.ConjuntoId));
        return Ok(rows);
    }

    [HttpPost("suspensiones-espacios")]
    public async Task<IActionResult> CreateSuspension([FromBody] CreateSuspensionDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE");
        if (err != null) return err;
        if (!DateTime.TryParse(dto.FechaInicio, out var d1) || !DateTime.TryParse(dto.FechaFin, out var d2) || d2 < d1)
            return BadRequest(new { detail = "Rango de fechas de suspensión inválido." });

        var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
            INSERT INTO suspensiones_espacios(
                conjunto_id, vivienda_id, vivienda_codigo, persona_nombre, motivo, resolucion_asamblea,
                fecha_inicio, fecha_fin, activa, registrado_por
            ) VALUES (@conjunto, @viv, @cod, @nom, @mot, @res, @d1, @d2, true, @actor)
            RETURNING jsonb_build_object('id', id, 'viviendaCodigo', vivienda_codigo, 'activa', activa)::text
            """, ct,
            ("conjunto", actor!.ConjuntoId),
            ("viv", dto.ViviendaId),
            ("cod", dto.ViviendaCodigo.Trim()),
            ("nom", dto.PersonaNombre.Trim()),
            ("mot", dto.Motivo.Trim()),
            ("res", string.IsNullOrWhiteSpace(dto.ResolucionAsamblea) ? null : dto.ResolucionAsamblea.Trim()),
            ("d1", d1.Date),
            ("d2", d2.Date),
            ("actor", actor.Username));
        return StatusCode(201, created);
    }

    [HttpPatch("suspensiones-espacios/{id:int}/levantar")]
    public async Task<IActionResult> LiftSuspension(int id, [FromBody] LiftSuspensionDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE");
        if (err != null) return err;
        if (string.IsNullOrWhiteSpace(dto.MotivoLevantamiento))
            return BadRequest(new { detail = "Debe indicar el motivo del levantamiento." });

        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE suspensiones_espacios SET activa = false, motivo_levantamiento = @mot
            WHERE id = @id AND conjunto_id = @conjunto AND activa = true
            RETURNING jsonb_build_object('id', id, 'activa', activa, 'motivoLevantamiento', motivo_levantamiento)::text
            """, ct, ("id", id), ("conjunto", actor!.ConjuntoId), ("mot", dto.MotivoLevantamiento.Trim()));
        return updated is null ? NotFound(new { detail = "Suspensión activa no encontrada." }) : Ok(updated);
    }

    // ==================== RF-53: Mudanzas y parqueo prolongado (>48h) ====================

    [HttpGet("mudanzas")]
    public async Task<IActionResult> GetMudanzas(CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "RESIDENTE", "CLIENTE");
        if (err != null) return err;

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', id, 'viviendaId', vivienda_id, 'viviendaCodigo', vivienda_codigo,
                'personaNombre', persona_nombre, 'tipo', tipo,
                'fechaInicio', fecha_inicio, 'fechaFin', fecha_fin,
                'placa', placa, 'observaciones', observaciones, 'estado', estado,
                'notificacionEnviada', notificacion_enviada, 'registradoPor', registrado_por
            )::text
            FROM avisos_mudanza WHERE conjunto_id = @conjunto ORDER BY fecha_inicio DESC
            """, ct, ("conjunto", actor!.ConjuntoId));
        return Ok(rows);
    }

    [HttpPost("mudanzas")]
    public async Task<IActionResult> CreateMudanza([FromBody] CreateMudanzaDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "RESIDENTE", "CLIENTE");
        if (err != null) return err;
        if (!DateTime.TryParse(dto.FechaInicio, out var f1) || !DateTime.TryParse(dto.FechaFin, out var f2) || f2 <= f1)
            return BadRequest(new { detail = "Las fechas de inicio y fin son inválidas." });

        var tipo = dto.Tipo.Trim().ToUpperInvariant();
        if (tipo is not ("MUDANZA" or "PARQUEO_PROLONGADO"))
            return BadRequest(new { detail = "tipo debe ser MUDANZA o PARQUEO_PROLONGADO." });

        if (tipo == "PARQUEO_PROLONGADO")
        {
            var activa = await PgQueryHelper.ExecuteScalarAsync(db, """
                SELECT EXISTS(
                    SELECT 1 FROM avisos_mudanza
                    WHERE conjunto_id = @conjunto AND vivienda_id = @viv
                      AND tipo = 'PARQUEO_PROLONGADO' AND estado = 'AUTORIZADO'
                      AND fecha_fin >= CURRENT_TIMESTAMP
                )
                """, ct, ("conjunto", actor!.ConjuntoId), ("viv", dto.ViviendaId));
            if (activa is true)
                return Conflict(new { detail = "Ya existe una autorización vigente de parqueo prolongado para esta vivienda (RN-15)." });
        }

        var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
            INSERT INTO avisos_mudanza(
                conjunto_id, vivienda_id, vivienda_codigo, persona_nombre, tipo,
                fecha_inicio, fecha_fin, placa, observaciones, estado, notificacion_enviada, registrado_por
            ) VALUES (@conjunto, @viv, @cod, @nom, @tipo, @f1, @f2, @placa, @obs, @est, true, @actor)
            RETURNING jsonb_build_object('id', id, 'viviendaCodigo', vivienda_codigo, 'tipo', tipo, 'estado', estado)::text
            """, ct,
            ("conjunto", actor!.ConjuntoId),
            ("viv", dto.ViviendaId),
            ("cod", dto.ViviendaCodigo.Trim()),
            ("nom", dto.PersonaNombre.Trim()),
            ("tipo", tipo),
            ("f1", DateTime.SpecifyKind(f1, DateTimeKind.Utc)),
            ("f2", DateTime.SpecifyKind(f2, DateTimeKind.Utc)),
            ("placa", string.IsNullOrWhiteSpace(dto.Placa) ? null : dto.Placa.Trim().ToUpperInvariant()),
            ("obs", dto.Observaciones.Trim()),
            ("est", actor.IsAdminStaff ? "AUTORIZADO" : "SOLICITADO"),
            ("actor", actor.Username));

        await PgQueryHelper.ExecuteNonQueryAsync(db, """
            INSERT INTO notificaciones_operativas(conjunto_id, tipo, destinatario, asunto, mensaje)
            VALUES (@conjunto, @tipo, 'Copropietarios del conjunto', @asunto, @msg)
            """, ct,
            ("conjunto", actor.ConjuntoId),
            ("tipo", tipo),
            ("asunto", $"Aviso de {tipo.ToLowerInvariant().Replace('_', ' ')} - {dto.ViviendaCodigo}"),
            ("msg", $"{dto.PersonaNombre}: {dto.Observaciones} ({f1:yyyy-MM-dd HH:mm} a {f2:yyyy-MM-dd HH:mm})."));

        return StatusCode(201, created);
    }

    [HttpPatch("mudanzas/{id:int}/estado")]
    public async Task<IActionResult> UpdateMudanzaEstado(int id, [FromBody] UpdateMudanzaEstadoDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO");
        if (err != null) return err;
        var st = dto.Estado.Trim().ToUpperInvariant();
        if (st is not ("SOLICITADO" or "AUTORIZADO" or "FINALIZADO" or "ANULADO"))
            return BadRequest(new { detail = "Estado inválido." });
        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE avisos_mudanza SET estado = @st WHERE id = @id AND conjunto_id = @conjunto
            RETURNING jsonb_build_object('id', id, 'estado', estado)::text
            """, ct, ("id", id), ("conjunto", actor!.ConjuntoId), ("st", st));
        return updated is null ? NotFound(new { detail = "Aviso no encontrado." }) : Ok(updated);
    }
}
