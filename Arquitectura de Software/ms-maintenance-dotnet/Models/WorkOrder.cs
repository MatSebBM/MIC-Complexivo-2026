namespace MaintenanceService.Models;

public class WorkOrder
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Type { get; set; } = "PREVENTIVO"; // PREVENTIVO, CORRECTIVO
    public string Area { get; set; } = string.Empty;
    public string Status { get; set; } = "PROGRAMADA"; // PROGRAMADA, EN_PROCESO, COMPLETADA, CANCELADA
    public DateTime ScheduledDate { get; set; }
    public DateTime? CompletedDate { get; set; }
    public decimal EstimatedCost { get; set; }
    public decimal? FinalCost { get; set; }
    public string Responsible { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

