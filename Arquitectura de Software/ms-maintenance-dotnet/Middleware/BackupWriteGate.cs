using Npgsql;

namespace MaintenanceService.Middleware;

public sealed class BackupWriteGate(RequestDelegate next, IConfiguration configuration, ILogger<BackupWriteGate> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        if (!HttpMethods.IsPost(context.Request.Method) && !HttpMethods.IsPut(context.Request.Method)
            && !HttpMethods.IsPatch(context.Request.Method) && !HttpMethods.IsDelete(context.Request.Method)
            || context.Request.Path == "/api/v1/interno/exportar-respaldo")
        {
            await next(context);
            return;
        }
        var cs = configuration.GetConnectionString("DefaultConnection");
        if (string.IsNullOrWhiteSpace(cs)) { context.Response.StatusCode = 503; return; }
        await using var connection = new NpgsqlConnection(cs);
        try
        {
            await connection.OpenAsync(context.RequestAborted);
            await using var command = new NpgsqlCommand("SELECT pg_try_advisory_lock_shared(hashtext('sgc_backup_write_gate'))", connection);
            if (await command.ExecuteScalarAsync(context.RequestAborted) is not true)
            {
                context.Response.StatusCode = 503;
                await context.Response.WriteAsync("Las escrituras están pausadas por un respaldo");
                return;
            }
        }
        catch (NpgsqlException ex)
        {
            logger.LogWarning(ex, "No se pudo verificar la pausa de escrituras");
            context.Response.StatusCode = 503;
            return;
        }
        try { await next(context); }
        finally
        {
            try
            {
                await using var unlock = new NpgsqlCommand("SELECT pg_advisory_unlock_shared(hashtext('sgc_backup_write_gate'))", connection);
                await unlock.ExecuteScalarAsync(CancellationToken.None);
            }
            catch (NpgsqlException ex)
            {
                logger.LogWarning(ex, "No se pudo liberar el bloqueo de mantenimiento");
                NpgsqlConnection.ClearPool(connection);
            }
        }
    }
}
