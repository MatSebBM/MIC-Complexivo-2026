namespace MaintenanceService.Models;

public class Amenity
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public int MaxCapacity { get; set; } = 30;
    public bool RequiresDeposit { get; set; } = true;
    public decimal DepositAmount { get; set; } = 25.00m;
    public decimal HourlyRate { get; set; } = 0.00m;
    public string Status { get; set; } = "DISPONIBLE"; // DISPONIBLE, EN_MANTENIMIENTO
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Reservation
{
    public int Id { get; set; }
    public int AmenityId { get; set; }
    public string AmenityName { get; set; } = string.Empty;
    public long ResidentId { get; set; }
    public string ResidentName { get; set; } = string.Empty;
    public string ResidentType { get; set; } = "PROPIETARIO"; // PROPIETARIO, ARRENDATARIO
    public string UnitCode { get; set; } = string.Empty;
    public DateTime ReservationDate { get; set; }
    public string StartTime { get; set; } = "14:00";
    public string EndTime { get; set; } = "18:00";
    public string Status { get; set; } = "SOLICITADA"; // SOLICITADA, APROBADA, RECHAZADA, EN_CURSO, FINALIZADA, CANCELADA
    public bool DepositPaid { get; set; } = false;
    public string? CheckInNotes { get; set; } // Inspección al recibir
    public string? CheckOutNotes { get; set; } // Inspección al entregar
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

