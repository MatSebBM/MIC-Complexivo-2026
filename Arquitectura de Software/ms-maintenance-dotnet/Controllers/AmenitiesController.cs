using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MaintenanceService.Data;
using MaintenanceService.Models;

namespace MaintenanceService.Controllers;

[ApiController]
[Route("api/v1/amenities")]
public class AmenitiesController : ControllerBase
{
    private readonly MaintenanceDbContext _context;

    public AmenitiesController(MaintenanceDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Amenity>>> GetAmenities()
    {
        return await _context.Amenities.OrderBy(a => a.Name).ToListAsync();
    }
}

