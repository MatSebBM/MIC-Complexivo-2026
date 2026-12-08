using System.Net.Http.Headers;
using System.Text.Json;
using MaintenanceService.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace MaintenanceService.Controllers;

[ApiController]
[Route("api/v1/interno")]
public sealed class BackupController(MaintenanceDbContext db, IHttpClientFactory clients, IConfiguration configuration) : ControllerBase
{
    private static readonly IReadOnlyDictionary<string, string> Queries = new Dictionary<string, string>
    {
        ["amenities"] = "SELECT to_jsonb(t)::text FROM amenities t WHERE conjunto_id=@scope",
        ["daily_logs"] = "SELECT to_jsonb(t)::text FROM daily_logs t WHERE conjunto_id=@scope",
        ["incidents"] = "SELECT to_jsonb(t)::text FROM incidents t WHERE conjunto_id=@scope",
        ["incident_comments"] = "SELECT to_jsonb(c)::text FROM incident_comments c JOIN incidents i ON i.\"Id\"=c.\"IncidentId\" WHERE i.conjunto_id=@scope",
        ["reservations"] = "SELECT to_jsonb(t)::text FROM reservations t WHERE conjunto_id=@scope",
        ["work_orders"] = "SELECT to_jsonb(t)::text FROM work_orders t WHERE conjunto_id=@scope",
        ["suspensiones_espacios"] = "SELECT to_jsonb(t)::text FROM suspensiones_espacios t WHERE conjunto_id=@scope",
        ["avisos_mudanza"] = "SELECT to_jsonb(t)::text FROM avisos_mudanza t WHERE conjunto_id=@scope",
        ["categorias_inventario"] = "SELECT to_jsonb(t)::text FROM categorias_inventario t WHERE conjunto_id=@scope",
        ["bienes_inventario"] = "SELECT to_jsonb(t)::text FROM bienes_inventario t WHERE conjunto_id=@scope",
        ["mantenimientos_bienes"] = "SELECT to_jsonb(t)::text FROM mantenimientos_bienes t WHERE conjunto_id=@scope",
        ["danos_bienes"] = "SELECT to_jsonb(t)::text FROM danos_bienes t WHERE conjunto_id=@scope",
        ["sugerencias_quejas"] = "SELECT to_jsonb(t)::text FROM sugerencias_quejas t WHERE conjunto_id=@scope",
    };

    [HttpPost("exportar-respaldo")]
    public async Task<IActionResult> Export(CancellationToken cancellationToken)
    {
        var header = Request.Headers.Authorization.ToString();
        if (!AuthenticationHeaderValue.TryParse(header, out var bearer) || !string.Equals(bearer.Scheme, "Bearer", StringComparison.OrdinalIgnoreCase) || string.IsNullOrEmpty(bearer.Parameter))
            return Unauthorized();
        int scope;
        try
        {
            var client = clients.CreateClient("users");
            using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(new Uri(configuration["UsersServiceUrl"] ?? "http://users-service:3001"), "/api/v1/auth/me"));
            request.Headers.Authorization = bearer;
            using var response = await client.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode) return StatusCode(503, "No se pudo verificar la sesión");
            using var user = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
            if (!user.RootElement.TryGetProperty("activeConjunto", out var conjunto) || conjunto.ValueKind != JsonValueKind.Object
                || !conjunto.TryGetProperty("id", out var id) || !id.TryGetInt32(out scope)
                || !user.RootElement.TryGetProperty("roles", out var roles) || roles.ValueKind != JsonValueKind.Array)
                return StatusCode(503, "Contexto de usuario no verificable");
            if (!roles.EnumerateArray().Any(role => role.ValueKind == JsonValueKind.String && role.GetString() == "ADMIN")) return StatusCode(403);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return StatusCode(503, "No se pudo verificar la sesión");
        }

        try
        {
            await db.Database.OpenConnectionAsync(cancellationToken);
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            await db.Database.ExecuteSqlRawAsync("SET LOCAL lock_timeout = '10s'", cancellationToken);
            await db.Database.ExecuteSqlRawAsync("SET LOCAL TIME ZONE 'UTC'", cancellationToken);
            await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(hashtext('sgc_backup_write_gate'))", cancellationToken);
            var connection = (NpgsqlConnection)db.Database.GetDbConnection();
            const string legacySql = "SELECT EXISTS(SELECT 1 FROM amenities WHERE conjunto_id IS NULL) OR EXISTS(SELECT 1 FROM daily_logs WHERE conjunto_id IS NULL) OR EXISTS(SELECT 1 FROM incidents WHERE conjunto_id IS NULL) OR EXISTS(SELECT 1 FROM reservations WHERE conjunto_id IS NULL) OR EXISTS(SELECT 1 FROM work_orders WHERE conjunto_id IS NULL) OR EXISTS(SELECT 1 FROM reservations r LEFT JOIN amenities a ON a.\"Id\"=r.\"AmenityId\" WHERE a.\"Id\" IS NULL OR a.conjunto_id IS DISTINCT FROM r.conjunto_id)";
            await using (var legacy = new NpgsqlCommand(legacySql, connection, (NpgsqlTransaction)transaction.GetDbTransaction()))
                if (await legacy.ExecuteScalarAsync(cancellationToken) is true) return Conflict("Hay registros de mantenimiento sin conjunto o relación verificable");
            var tables = new Dictionary<string, List<JsonElement>>();
            foreach (var (name, sql) in Queries)
            {
                var rows = new List<JsonElement>();
                await using var command = new NpgsqlCommand(sql, connection, (NpgsqlTransaction)transaction.GetDbTransaction());
                command.Parameters.AddWithValue("scope", scope);
                await using var reader = await command.ExecuteReaderAsync(cancellationToken);
                while (await reader.ReadAsync(cancellationToken))
                {
                    using var row = JsonDocument.Parse(reader.GetString(0));
                    rows.Add(row.RootElement.Clone());
                }
                tables[name] = rows;
            }
            return Ok(new { version = 1, conjunto_id = scope, tablas = tables });
        }
        catch (NpgsqlException) { return StatusCode(503, "No se pudo obtener el respaldo de mantenimiento"); }
    }
}
