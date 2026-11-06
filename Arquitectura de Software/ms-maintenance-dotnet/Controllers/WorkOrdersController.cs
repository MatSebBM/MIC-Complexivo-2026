using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MaintenanceService.Data;
using MaintenanceService.Models;

namespace MaintenanceService.Controllers;

[ApiController]
[Route("api/v1/work-orders")]
public class WorkOrdersController : ControllerBase
{
    private readonly MaintenanceDbContext _context;

    public WorkOrdersController(MaintenanceDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<WorkOrder>>> GetWorkOrders([FromQuery] string? status)
    {
        var query = _context.WorkOrders.AsQueryable();
        if (!string.IsNullOrEmpty(status))
        {
            query = query.Where(w => w.Status == status);
        }
        return await query.OrderByDescending(w => w.ScheduledDate).ToListAsync();
    }

    [HttpPost]
    public async Task<ActionResult<WorkOrder>> CreateWorkOrder([FromBody] WorkOrder order)
    {
        var count = await _context.WorkOrders.CountAsync();
        order.Code = $"OT-{DateTime.UtcNow.Year}-{(count + 1):D3}";
        order.CreatedAt = DateTime.UtcNow;
        _context.WorkOrders.Add(order);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetWorkOrders), new { id = order.Id }, order);
    }

    public record UpdateStatusDto(string Status, decimal? FinalCost, string? Notes);

    [HttpPatch("{id}/status")]
    public async Task<ActionResult<WorkOrder>> UpdateStatus(int id, [FromBody] UpdateStatusDto dto)
    {
        var order = await _context.WorkOrders.FindAsync(id);
        if (order == null) return NotFound();

        order.Status = dto.Status;
        if (dto.FinalCost.HasValue) order.FinalCost = dto.FinalCost.Value;
        if (!string.IsNullOrEmpty(dto.Notes)) order.Notes += $"\n[Actualización]: {dto.Notes}";
        if (dto.Status == "COMPLETADA") order.CompletedDate = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(order);
    }
}

