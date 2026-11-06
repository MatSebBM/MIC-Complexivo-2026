using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MaintenanceService.Data;
using MaintenanceService.Models;

namespace MaintenanceService.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
public class IncidentsController : ControllerBase
{
    private readonly MaintenanceDbContext _context;

    public IncidentsController(MaintenanceDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Incident>>> GetIncidents(
        [FromQuery] string? status,
        [FromQuery] long? residentId,
        [FromQuery] long? assignedToUserId)
    {
        var query = _context.Incidents.Include(i => i.Comments).AsQueryable();

        if (!string.IsNullOrEmpty(status))
        {
            query = query.Where(i => i.Status == status);
        }

        if (residentId.HasValue)
        {
            query = query.Where(i => i.ReportedByUserId == residentId.Value);
        }

        if (assignedToUserId.HasValue)
        {
            query = query.Where(i => i.AssignedToUserId == assignedToUserId.Value);
        }

        return await query.OrderByDescending(i => i.CreatedAt).ToListAsync();
    }

    [HttpGet("{id}")]
    public async Task<ActionResult<Incident>> GetIncident(int id)
    {
        var incident = await _context.Incidents.Include(i => i.Comments).FirstOrDefaultAsync(i => i.Id == id);
        if (incident == null) return NotFound(new { message = "Incidencia no encontrada" });
        return incident;
    }

    public record CreateIncidentDto(
        string Title,
        string Description,
        string Location,
        string Priority,
        long? ReportedByUserId,
        string ReportedByName,
        string ReportedByRole,
        string? EvidencePhotoUrl
    );

    [HttpPost]
    public async Task<ActionResult<Incident>> CreateIncident([FromBody] CreateIncidentDto dto)
    {
        var count = await _context.Incidents.CountAsync();
        var code = $"INC-{(count + 1):D5}";

        var incident = new Incident
        {
            Code = code,
            Title = dto.Title,
            Description = dto.Description,
            Location = dto.Location,
            Priority = string.IsNullOrEmpty(dto.Priority) ? "MEDIA" : dto.Priority,
            Status = "REPORTADA",
            ReportedByUserId = dto.ReportedByUserId,
            ReportedByName = dto.ReportedByName,
            ReportedByRole = string.IsNullOrEmpty(dto.ReportedByRole) ? "RESIDENT" : dto.ReportedByRole,
            EvidencePhotoUrl = dto.EvidencePhotoUrl,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _context.Incidents.Add(incident);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetIncident), new { id = incident.Id }, incident);
    }

    public record AssignIncidentDto(long AssignedToUserId, string AssignedToName, string? Note);

    [HttpPatch("{id}/assign")]
    public async Task<ActionResult<Incident>> AssignIncident(int id, [FromBody] AssignIncidentDto dto)
    {
        var incident = await _context.Incidents.Include(i => i.Comments).FirstOrDefaultAsync(i => i.Id == id);
        if (incident == null) return NotFound();

        incident.AssignedToUserId = dto.AssignedToUserId;
        incident.AssignedToName = dto.AssignedToName;
        incident.Status = "ASIGNADA";
        incident.UpdatedAt = DateTime.UtcNow;

        if (!string.IsNullOrEmpty(dto.Note))
        {
            incident.Comments.Add(new IncidentComment
            {
                IncidentId = id,
                AuthorName = "Administrador",
                AuthorRole = "ADMIN",
                Comment = dto.Note,
                CreatedAt = DateTime.UtcNow
            });
        }

        await _context.SaveChangesAsync();
        return Ok(incident);
    }

    public record AttendIncidentDto(string ResolutionNotes, string? PhotoUrl, string OperatorName);

    [HttpPost("{id}/attend")]
    public async Task<ActionResult<Incident>> AttendIncident(int id, [FromBody] AttendIncidentDto dto)
    {
        var incident = await _context.Incidents.Include(i => i.Comments).FirstOrDefaultAsync(i => i.Id == id);
        if (incident == null) return NotFound();

        incident.Status = "ATENDIDA";
        incident.ResolutionNotes = dto.ResolutionNotes;
        incident.UpdatedAt = DateTime.UtcNow;

        incident.Comments.Add(new IncidentComment
        {
            IncidentId = id,
            AuthorName = dto.OperatorName,
            AuthorRole = "OPERATOR",
            Comment = $"Atendida en campo: {dto.ResolutionNotes}",
            CreatedAt = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(incident);
    }

    [HttpPatch("{id}/close")]
    public async Task<ActionResult<Incident>> CloseIncident(int id)
    {
        var incident = await _context.Incidents.Include(i => i.Comments).FirstOrDefaultAsync(i => i.Id == id);
        if (incident == null) return NotFound();

        incident.Status = "CERRADA";
        incident.ResolvedAt = DateTime.UtcNow;
        incident.UpdatedAt = DateTime.UtcNow;

        incident.Comments.Add(new IncidentComment
        {
            IncidentId = id,
            AuthorName = "Administración",
            AuthorRole = "ADMIN",
            Comment = "Incidencia validada y cerrada satisfactoriamente.",
            CreatedAt = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(incident);
    }

    public record AddCommentDto(string AuthorName, string AuthorRole, string Comment);

    [HttpPost("{id}/comments")]
    public async Task<ActionResult<IncidentComment>> AddComment(int id, [FromBody] AddCommentDto dto)
    {
        var exists = await _context.Incidents.AnyAsync(i => i.Id == id);
        if (!exists) return NotFound();

        var comment = new IncidentComment
        {
            IncidentId = id,
            AuthorName = dto.AuthorName,
            AuthorRole = dto.AuthorRole,
            Comment = dto.Comment,
            CreatedAt = DateTime.UtcNow
        };

        _context.IncidentComments.Add(comment);
        await _context.SaveChangesAsync();
        return Ok(comment);
    }
}
