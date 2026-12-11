using MaintenanceService.Data;
using MaintenanceService.Services;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace MaintenanceService.Controllers;

/// <summary>RF-55 (Categorías de inventario) y RF-56 (Inventario de bienes con reporte por categoría).</summary>
[ApiController]
[Route("api/v1/inventario")]
public sealed class InventarioController(MaintenanceDbContext db, ConjuntoAuthService auth) : ControllerBase
{
    public sealed record CreateCategoriaDto(string Codigo, string Nombre, string? Descripcion);
    public sealed record CategoriaEstadoDto(bool Activa);

    public sealed record UpsertBienDto(
        int CategoriaId,
        string Codigo,
        string Descripcion,
        int Cantidad,
        decimal ValorUnitario,
        string? Estado,
        string Ubicacion,
        string? Observacion);

    public sealed record BajaBienDto(string MotivoBaja);

    [HttpGet("categorias")]
    public async Task<IActionResult> ListarCategorias(CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        if (err != null) return err;

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', c.id,
                'codigo', c.codigo,
                'nombre', c.nombre,
                'descripcion', c.descripcion,
                'activa', c.activa,
                'bienesActivos', (SELECT COUNT(*) FROM bienes_inventario b WHERE b.categoria_id = c.id AND b.activo = true)
            )::text
            FROM categorias_inventario c
            WHERE c.conjunto_id = @conjunto
            ORDER BY c.activa DESC, c.codigo
            """, ct, ("conjunto", actor!.ConjuntoId));
        return Ok(rows);
    }

    [HttpPost("categorias")]
    public async Task<IActionResult> CrearCategoria([FromBody] CreateCategoriaDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "TESORERO");
        if (err != null) return err;
        if (string.IsNullOrWhiteSpace(dto.Codigo) || string.IsNullOrWhiteSpace(dto.Nombre))
            return BadRequest(new { detail = "Código y nombre de categoría son obligatorios." });

        try
        {
            var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
                INSERT INTO categorias_inventario(conjunto_id, codigo, nombre, descripcion, activa)
                VALUES (@conjunto, @cod, @nom, @desc, true)
                RETURNING jsonb_build_object('id', id, 'codigo', codigo, 'nombre', nombre, 'descripcion', descripcion, 'activa', activa)::text
                """, ct,
                ("conjunto", actor!.ConjuntoId),
                ("cod", dto.Codigo.Trim().ToUpperInvariant()),
                ("nom", dto.Nombre.Trim()),
                ("desc", string.IsNullOrWhiteSpace(dto.Descripcion) ? null : dto.Descripcion.Trim()));
            return StatusCode(201, created);
        }
        catch (PostgresException ex) when (ex.SqlState == "23505")
        {
            return Conflict(new { detail = "Ya existe una categoría con ese código en este conjunto." });
        }
    }

    [HttpPatch("categorias/{id:int}")]
    public async Task<IActionResult> CambiarEstadoCategoria(int id, [FromBody] CategoriaEstadoDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "TESORERO");
        if (err != null) return err;

        if (!dto.Activa)
        {
            var tieneBienes = await PgQueryHelper.ExecuteScalarAsync(db,
                "SELECT EXISTS(SELECT 1 FROM bienes_inventario WHERE categoria_id=@id AND conjunto_id=@conjunto AND activo=true)",
                ct, ("id", id), ("conjunto", actor!.ConjuntoId));
            if (tieneBienes is true)
                return Conflict(new { detail = "No se puede desactivar o eliminar una categoría con bienes asignados (RF-55)." });
        }

        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE categorias_inventario SET activa = @activa
            WHERE id = @id AND conjunto_id = @conjunto
            RETURNING jsonb_build_object('id', id, 'codigo', codigo, 'nombre', nombre, 'activa', activa)::text
            """, ct, ("id", id), ("conjunto", actor!.ConjuntoId), ("activa", dto.Activa));
        return updated is null ? NotFound(new { detail = "Categoría no encontrada." }) : Ok(updated);
    }

    [HttpDelete("categorias/{id:int}")]
    public async Task<IActionResult> EliminarCategoria(int id, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "TESORERO");
        if (err != null) return err;

        var tieneBienes = await PgQueryHelper.ExecuteScalarAsync(db,
            "SELECT EXISTS(SELECT 1 FROM bienes_inventario WHERE categoria_id=@id AND conjunto_id=@conjunto)",
            ct, ("id", id), ("conjunto", actor!.ConjuntoId));
        if (tieneBienes is true)
            return Conflict(new { detail = "No se puede eliminar una categoría que tiene bienes asignados (RF-55)." });

        var count = await PgQueryHelper.ExecuteNonQueryAsync(db,
            "DELETE FROM categorias_inventario WHERE id=@id AND conjunto_id=@conjunto",
            ct, ("id", id), ("conjunto", actor!.ConjuntoId));
        return count == 0 ? NotFound(new { detail = "Categoría no encontrada." }) : Ok(new { deleted = true });
    }

    [HttpGet("bienes")]
    public async Task<IActionResult> ListarBienes([FromQuery] int? categoriaId, [FromQuery] bool incluirBajas, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        if (err != null) return err;

        var rows = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'id', b.id,
                'categoriaId', b.categoria_id,
                'categoriaCodigo', c.codigo,
                'categoriaNombre', c.nombre,
                'codigo', b.codigo,
                'descripcion', b.descripcion,
                'cantidad', b.cantidad,
                'valorUnitario', b.valor_unitario,
                'valorTotal', b.cantidad * b.valor_unitario,
                'estado', b.estado,
                'ubicacion', b.ubicacion,
                'observacion', b.observacion,
                'activo', b.activo,
                'fechaBaja', to_char(b.fecha_baja, 'YYYY-MM-DD'),
                'motivoBaja', b.motivo_baja,
                'bajaPor', b.baja_por
            )::text
            FROM bienes_inventario b
            JOIN categorias_inventario c ON c.id = b.categoria_id
            WHERE b.conjunto_id = @conjunto
              AND (@catId::int IS NULL OR b.categoria_id = @catId::int)
              AND (@incBajas = true OR b.activo = true)
            ORDER BY b.activo DESC, c.codigo, b.codigo
            """, ct,
            ("conjunto", actor!.ConjuntoId),
            ("catId", categoriaId),
            ("incBajas", incluirBajas));
        return Ok(rows);
    }

    [HttpPost("bienes")]
    public async Task<IActionResult> CrearBien([FromBody] UpsertBienDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "TESORERO");
        if (err != null) return err;
        if (dto.Cantidad < 0 || dto.ValorUnitario < 0)
            return UnprocessableEntity(new { detail = "No se aceptan cantidades ni valores negativos (RF-56)." });
        if (string.IsNullOrWhiteSpace(dto.Codigo) || string.IsNullOrWhiteSpace(dto.Descripcion) || string.IsNullOrWhiteSpace(dto.Ubicacion))
            return BadRequest(new { detail = "Código, descripción y ubicación son obligatorios." });

        var catOk = await PgQueryHelper.ExecuteScalarAsync(db,
            "SELECT EXISTS(SELECT 1 FROM categorias_inventario WHERE id=@id AND conjunto_id=@conjunto AND activa=true)",
            ct, ("id", dto.CategoriaId), ("conjunto", actor!.ConjuntoId));
        if (catOk is not true) return NotFound(new { detail = "Categoría activa no encontrada." });

        var estado = string.IsNullOrWhiteSpace(dto.Estado) ? "BUENO" : dto.Estado.Trim().ToUpperInvariant();
        if (estado is not ("BUENO" or "REGULAR" or "MALO" or "DE_BAJA"))
            return BadRequest(new { detail = "Estado inválido (BUENO, REGULAR, MALO, DE_BAJA)." });

        try
        {
            var created = await PgQueryHelper.QueryJsonSingleAsync(db, """
                INSERT INTO bienes_inventario(
                    conjunto_id, categoria_id, codigo, descripcion, cantidad, valor_unitario,
                    estado, ubicacion, observacion, activo
                ) VALUES (@conjunto, @cat, @cod, @desc, @cant, @val, @est, @ubic, @obs, true)
                RETURNING jsonb_build_object(
                    'id', id, 'codigo', codigo, 'descripcion', descripcion, 'cantidad', cantidad,
                    'valorUnitario', valor_unitario, 'estado', estado, 'ubicacion', ubicacion
                )::text
                """, ct,
                ("conjunto", actor.ConjuntoId),
                ("cat", dto.CategoriaId),
                ("cod", dto.Codigo.Trim().ToUpperInvariant()),
                ("desc", dto.Descripcion.Trim()),
                ("cant", dto.Cantidad),
                ("val", dto.ValorUnitario),
                ("est", estado),
                ("ubic", dto.Ubicacion.Trim()),
                ("obs", string.IsNullOrWhiteSpace(dto.Observacion) ? null : dto.Observacion.Trim()));
            return StatusCode(201, created);
        }
        catch (PostgresException ex) when (ex.SqlState == "23505")
        {
            return Conflict(new { detail = "Ya existe un bien con ese código en este conjunto." });
        }
    }

    [HttpPut("bienes/{id:int}")]
    public async Task<IActionResult> EditarBien(int id, [FromBody] UpsertBienDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "TESORERO");
        if (err != null) return err;
        if (dto.Cantidad < 0 || dto.ValorUnitario < 0)
            return UnprocessableEntity(new { detail = "No se aceptan cantidades ni valores negativos (RF-56)." });

        var estado = string.IsNullOrWhiteSpace(dto.Estado) ? "BUENO" : dto.Estado.Trim().ToUpperInvariant();
        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE bienes_inventario SET
                categoria_id = @cat,
                descripcion = @desc,
                cantidad = @cant,
                valor_unitario = @val,
                estado = @est,
                ubicacion = @ubic,
                observacion = @obs
            WHERE id = @id AND conjunto_id = @conjunto AND activo = true
            RETURNING jsonb_build_object('id', id, 'codigo', codigo, 'descripcion', descripcion, 'cantidad', cantidad, 'valorUnitario', valor_unitario, 'estado', estado)::text
            """, ct,
            ("id", id),
            ("conjunto", actor!.ConjuntoId),
            ("cat", dto.CategoriaId),
            ("desc", dto.Descripcion.Trim()),
            ("cant", dto.Cantidad),
            ("val", dto.ValorUnitario),
            ("est", estado),
            ("ubic", dto.Ubicacion.Trim()),
            ("obs", string.IsNullOrWhiteSpace(dto.Observacion) ? null : dto.Observacion.Trim()));
        return updated is null ? NotFound(new { detail = "Bien activo no encontrado." }) : Ok(updated);
    }

    [HttpPost("bienes/{id:int}/baja")]
    public async Task<IActionResult> DarDeBajaBien(int id, [FromBody] BajaBienDto dto, CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "TESORERO");
        if (err != null) return err;
        if (string.IsNullOrWhiteSpace(dto.MotivoBaja) || dto.MotivoBaja.Trim().Length < 5)
            return BadRequest(new { detail = "Indique el motivo de baja (mínimo 5 caracteres, RN-17)." });

        var updated = await PgQueryHelper.QueryJsonSingleAsync(db, """
            UPDATE bienes_inventario SET
                activo = false,
                estado = 'DE_BAJA',
                fecha_baja = CURRENT_DATE,
                motivo_baja = @motivo,
                baja_por = @actor
            WHERE id = @id AND conjunto_id = @conjunto AND activo = true
            RETURNING jsonb_build_object('id', id, 'codigo', codigo, 'activo', activo, 'estado', estado, 'motivoBaja', motivo_baja)::text
            """, ct, ("id", id), ("conjunto", actor!.ConjuntoId), ("motivo", dto.MotivoBaja.Trim()), ("actor", actor.Username));
        return updated is null ? NotFound(new { detail = "Bien activo no encontrado." }) : Ok(updated);
    }

    [HttpGet("reporte")]
    public async Task<IActionResult> ReportePorCategoria(CancellationToken ct)
    {
        var (actor, err) = await auth.RequireActorAsync(Request, ct, "ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
        if (err != null) return err;

        var categorias = await PgQueryHelper.QueryJsonListAsync(db, """
            SELECT jsonb_build_object(
                'categoriaId', c.id,
                'codigo', c.codigo,
                'nombre', c.nombre,
                'cantidadItems', COALESCE(COUNT(b.id), 0),
                'unidadesTotales', COALESCE(SUM(b.cantidad), 0),
                'valorTotal', COALESCE(SUM(b.cantidad * b.valor_unitario), 0),
                'bienes', COALESCE(jsonb_agg(jsonb_build_object(
                    'id', b.id, 'codigo', b.codigo, 'descripcion', b.descripcion,
                    'cantidad', b.cantidad, 'valorUnitario', b.valor_unitario,
                    'valorTotal', b.cantidad * b.valor_unitario, 'estado', b.estado, 'ubicacion', b.ubicacion
                ) ORDER BY b.codigo) FILTER (WHERE b.id IS NOT NULL), '[]'::jsonb)
            )::text
            FROM categorias_inventario c
            LEFT JOIN bienes_inventario b ON b.categoria_id = c.id AND b.activo = true
            WHERE c.conjunto_id = @conjunto
            GROUP BY c.id
            ORDER BY c.codigo
            """, ct, ("conjunto", actor!.ConjuntoId));
        return Ok(categorias);
    }
}
