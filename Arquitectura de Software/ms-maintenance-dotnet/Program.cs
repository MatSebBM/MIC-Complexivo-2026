using Microsoft.EntityFrameworkCore;
using MaintenanceService.Data;
using MaintenanceService.Middleware;
using MaintenanceService.Services;

var builder = WebApplication.CreateBuilder(args);

// Configuración de PostgreSQL
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection") 
    ?? "Host=localhost;Port=5436;Database=maintenance_db;Username=maintenance_user;Password=Maintenance_DB_2026.Change.This.Password";

builder.Services.AddDbContext<MaintenanceDbContext>(options =>
    options.UseNpgsql(connectionString));

// Controladores y JSON
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
    });

// CORS permisivo para desarrollo y API Gateway
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddHttpClient("users", client => client.Timeout = TimeSpan.FromSeconds(5));
builder.Services.AddHttpClient("properties", client => client.Timeout = TimeSpan.FromSeconds(5));
builder.Services.AddHttpClient("finances", client => client.Timeout = TimeSpan.FromSeconds(5));
builder.Services.AddScoped<ConjuntoAuthService>();
builder.Services.AddSwaggerGen();

var app = builder.Build();

// Migración y Seed automático
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<MaintenanceDbContext>();
        var enableSeed = builder.Configuration.GetValue<bool>("AppConfig:EnableSeed", false);
        if (enableSeed)
        {
            DbInitializer.Initialize(context);
        }
    }
    catch (Exception ex)
    {
        var logger = services.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "Ocurrió un error al inicializar la base de datos de mantenimiento.");
    }
}

if (app.Environment.IsDevelopment() || true)
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors();
app.UseMiddleware<BackupWriteGate>();
app.UseAuthorization();
app.MapControllers();

app.MapGet("/", () => Results.Ok(new { service = "ms-maintenance-dotnet", status = "ONLINE", timestamp = DateTime.UtcNow }));

app.Run();

