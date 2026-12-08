using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace MaintenanceService.Services;

public sealed record ActorContext(
    int ConjuntoId,
    string UserId,
    string Username,
    HashSet<string> Roles,
    string BearerToken)
{
    public bool HasAnyRole(params string[] allowed) =>
        allowed.Length == 0 || allowed.Any(r => Roles.Contains(r.ToUpperInvariant()));

    public bool IsAdminStaff =>
        HasAnyRole("ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO");
}

public sealed record ElegibilidadResult(
    bool PuedeReservar,
    bool AlDia,
    decimal SaldoPendiente,
    int RestriccionesActivas);

public sealed class ConjuntoAuthService(IHttpClientFactory clients, IConfiguration configuration)
{
    public async Task<(ActorContext? Actor, IActionResult? Error)> RequireActorAsync(
        HttpRequest req,
        CancellationToken ct,
        params string[] allowedRoles)
    {
        var header = req.Headers.Authorization.ToString();
        if (!AuthenticationHeaderValue.TryParse(header, out var bearer) ||
            !string.Equals(bearer.Scheme, "Bearer", StringComparison.OrdinalIgnoreCase) ||
            string.IsNullOrWhiteSpace(bearer.Parameter))
        {
            return (null, new UnauthorizedObjectResult(new { detail = "Se requiere autenticación." }));
        }

        try
        {
            var client = clients.CreateClient("users");
            var baseUrl = configuration["UsersServiceUrl"] ?? "http://users-service:3001";
            using var msg = new HttpRequestMessage(HttpMethod.Get, new Uri(new Uri(baseUrl), "/api/v1/auth/me"));
            msg.Headers.Authorization = bearer;
            using var resp = await client.SendAsync(msg, ct);
            if (!resp.IsSuccessStatusCode)
            {
                return (null, new ObjectResult(new { detail = "No se pudo verificar la sesión vigente." }) { StatusCode = 401 });
            }

            using var doc = await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var root = doc.RootElement;
            if (!root.TryGetProperty("activeConjunto", out var conj) ||
                conj.ValueKind != JsonValueKind.Object ||
                !conj.TryGetProperty("id", out var idEl) ||
                !idEl.TryGetInt32(out var conjuntoId))
            {
                return (null, new ObjectResult(new { detail = "No hay un conjunto activo en la sesión." }) { StatusCode = 403 });
            }

            var roles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (root.TryGetProperty("roles", out var rolesEl) && rolesEl.ValueKind == JsonValueKind.Array)
            {
                foreach (var r in rolesEl.EnumerateArray())
                {
                    if (r.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(r.GetString()))
                        roles.Add(r.GetString()!.ToUpperInvariant());
                }
            }

            var userId = root.TryGetProperty("userId", out var uid) ? uid.GetString() ?? "" : "";
            var username = root.TryGetProperty("username", out var uname) ? uname.GetString() ?? "usuario" : "usuario";
            var actor = new ActorContext(conjuntoId, userId, username, roles, bearer.Parameter);

            if (!actor.HasAnyRole(allowedRoles))
            {
                return (null, new ObjectResult(new { detail = "No tiene permisos para esta operación." }) { StatusCode = 403 });
            }

            return (actor, null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            return (null, new ObjectResult(new { detail = "Servicio de autenticación no disponible." }) { StatusCode = 503 });
        }
    }

    public async Task<ElegibilidadResult?> CheckElegibilidadAsync(ActorContext actor, Guid viviendaId, CancellationToken ct)
    {
        try
        {
            var client = clients.CreateClient("finances");
            var baseUrl = configuration["FinancesServiceUrl"] ?? "http://finances-service:8082";
            using var msg = new HttpRequestMessage(HttpMethod.Get, new Uri(new Uri(baseUrl), $"/api/v1/sprint2/cartera/{viviendaId}/elegibilidad"));
            msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", actor.BearerToken);
            using var resp = await client.SendAsync(msg, ct);
            if (!resp.IsSuccessStatusCode) return null;

            using var doc = await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var root = doc.RootElement;
            return new ElegibilidadResult(
                root.TryGetProperty("puedeReservar", out var pr) && pr.GetBoolean(),
                root.TryGetProperty("alDia", out var ad) && ad.GetBoolean(),
                root.TryGetProperty("saldoPendiente", out var sp) && sp.TryGetDecimal(out var dec) ? dec : 0m,
                root.TryGetProperty("restriccionesActivas", out var ra) && ra.TryGetInt32(out var cnt) ? cnt : 0
            );
        }
        catch
        {
            return null;
        }
    }

    public async Task<long?> CreateFinancialChargeAsync(
        ActorContext actor,
        Guid viviendaId,
        string unitCode,
        string residentName,
        string tipo,
        decimal monto,
        string rubroCodigo,
        CancellationToken ct)
    {
        try
        {
            var client = clients.CreateClient("finances");
            var baseUrl = configuration["FinancesServiceUrl"] ?? "http://finances-service:8082";
            using var msg = new HttpRequestMessage(HttpMethod.Post, new Uri(new Uri(baseUrl), "/api/v1/sprint2/cargos-externos"));
            msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", actor.BearerToken);
            var payload = JsonSerializer.Serialize(new
            {
                viviendaId = viviendaId.ToString(),
                unitCode,
                residentName,
                tipo,
                monto,
                rubroCodigo
            });
            msg.Content = new StringContent(payload, Encoding.UTF8, "application/json");
            using var resp = await client.SendAsync(msg, ct);
            if (!resp.IsSuccessStatusCode) return null;
            using var doc = await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            return doc.RootElement.TryGetProperty("id", out var idEl) && idEl.TryGetInt64(out var id) ? id : null;
        }
        catch
        {
            return null;
        }
    }

    public async Task<HashSet<Guid>> GetMyHomeIdsAsync(ActorContext actor, CancellationToken ct)
    {
        var ids = new HashSet<Guid>();
        try
        {
            var client = clients.CreateClient("properties");
            var baseUrl = configuration["PropertiesServiceUrl"] ?? "http://properties-service:8080";
            using var msg = new HttpRequestMessage(HttpMethod.Get, new Uri(new Uri(baseUrl), "/api/v1/catastro/viviendas?solo_mios=true"));
            msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", actor.BearerToken);
            using var resp = await client.SendAsync(msg, ct);
            if (!resp.IsSuccessStatusCode) return ids;
            using var doc = await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            if (doc.RootElement.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in doc.RootElement.EnumerateArray())
                {
                    if (item.TryGetProperty("id", out var idEl) && Guid.TryParse(idEl.GetString(), out var g))
                        ids.Add(g);
                }
            }
        }
        catch
        {
            // fail closed -> empty set
        }
        return ids;
    }
}
