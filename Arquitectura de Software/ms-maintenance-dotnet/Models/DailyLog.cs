namespace MaintenanceService.Models;

public class DailyLog
{
    public int Id { get; set; }
    public long OperatorId { get; set; }
    public string OperatorName { get; set; } = string.Empty;
    public string Shift { get; set; } = "MANANA"; // MANANA, TARDE, NOCHE
    public DateTime Date { get; set; } = DateTime.UtcNow.Date;
    public string GaritaNotes { get; set; } = string.Empty;
    public string RoundsSummary { get; set; } = string.Empty;
    public int IncidentsReportedCount { get; set; } = 0;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

