using System.Text.Json;
using MaintenanceService.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace MaintenanceService.Services;

public static class PgQueryHelper
{
    public static async Task<List<JsonElement>> QueryJsonListAsync(
        MaintenanceDbContext db,
        string sql,
        CancellationToken ct,
        params (string Name, object? Value)[] parameters)
    {
        await db.Database.OpenConnectionAsync(ct);
        var conn = (NpgsqlConnection)db.Database.GetDbConnection();
        await using var cmd = new NpgsqlCommand(sql, conn);
        foreach (var (name, value) in parameters)
            cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);

        var list = new List<JsonElement>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            if (reader.IsDBNull(0)) continue;
            using var doc = JsonDocument.Parse(reader.GetString(0));
            list.Add(doc.RootElement.Clone());
        }
        return list;
    }

    public static async Task<JsonElement?> QueryJsonSingleAsync(
        MaintenanceDbContext db,
        string sql,
        CancellationToken ct,
        params (string Name, object? Value)[] parameters)
    {
        var list = await QueryJsonListAsync(db, sql, ct, parameters);
        return list.Count > 0 ? list[0] : null;
    }

    public static async Task<object?> ExecuteScalarAsync(
        MaintenanceDbContext db,
        string sql,
        CancellationToken ct,
        params (string Name, object? Value)[] parameters)
    {
        await db.Database.OpenConnectionAsync(ct);
        var conn = (NpgsqlConnection)db.Database.GetDbConnection();
        await using var cmd = new NpgsqlCommand(sql, conn);
        foreach (var (name, value) in parameters)
            cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
        var val = await cmd.ExecuteScalarAsync(ct);
        return val == DBNull.Value ? null : val;
    }

    public static async Task<int> ExecuteNonQueryAsync(
        MaintenanceDbContext db,
        string sql,
        CancellationToken ct,
        params (string Name, object? Value)[] parameters)
    {
        await db.Database.OpenConnectionAsync(ct);
        var conn = (NpgsqlConnection)db.Database.GetDbConnection();
        await using var cmd = new NpgsqlCommand(sql, conn);
        foreach (var (name, value) in parameters)
            cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
        return await cmd.ExecuteNonQueryAsync(ct);
    }
}
