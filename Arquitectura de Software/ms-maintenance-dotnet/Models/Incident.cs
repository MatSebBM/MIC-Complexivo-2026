namespace MaintenanceService.Models;

public class Incident
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public string Priority { get; set; } = "MEDIA"; // BAJA, MEDIA, ALTA, URGENTE
    public string Status { get; set; } = "REPORTADA"; // REPORTADA, EN_REVISION, ASIGNADA, EN_ATENCION, PENDIENTE_VALIDACION, RESUELTA, CERRADA
    
    public long? ReportedByUserId { get; set; }
    public string ReportedByName { get; set; } = string.Empty;
    public string ReportedByRole { get; set; } = "RESIDENT"; // RESIDENT, OPERATOR, ADMIN
    
    public long? AssignedToUserId { get; set; }
    public string AssignedToName { get; set; } = string.Empty;
    
    public string? EvidencePhotoUrl { get; set; }
    public string? ResolutionNotes { get; set; }
    
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedAt { get; set; }

    public List<IncidentComment> Comments { get; set; } = new();
}

public class IncidentComment
{
    public int Id { get; set; }
    public int IncidentId { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string AuthorRole { get; set; } = string.Empty;
    public string Comment { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

