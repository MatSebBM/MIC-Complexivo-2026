using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MaintenanceService.Data;
using MaintenanceService.Models;

namespace MaintenanceService.Controllers;

[ApiController]
[Route("api/v1/daily-logs")]
public class DailyLogsController : ControllerBase
{
    private readonly MaintenanceDbContext _context;

    public DailyLogsController(MaintenanceDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<DailyLog>>> GetDailyLogs()
    {
        return await _context.DailyLogs.OrderByDescending(d => d.Date).ToListAsync();
    }

    [HttpPost]
    public async Task<ActionResult<DailyLog>> CreateDailyLog([FromBody] DailyLog log)
    {
        log.CreatedAt = DateTime.UtcNow;
        _context.DailyLogs.Add(log);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetDailyLogs), new { id = log.Id }, log);
    }
}

