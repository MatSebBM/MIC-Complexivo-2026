using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MaintenanceService.Data;
using MaintenanceService.Models;

namespace MaintenanceService.Controllers;

[ApiController]
[Route("api/v1/reservations")]
public class ReservationsController : ControllerBase
{
    private readonly MaintenanceDbContext _context;

    public ReservationsController(MaintenanceDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<Reservation>>> GetReservations([FromQuery] long? residentId, [FromQuery] string? status)
    {
        var query = _context.Reservations.AsQueryable();

        if (residentId.HasValue)
        {
            query = query.Where(r => r.ResidentId == residentId.Value);
        }

        if (!string.IsNullOrEmpty(status))
        {
            query = query.Where(r => r.Status == status);
        }

        return await query.OrderByDescending(r => r.ReservationDate).ToListAsync();
    }

    [HttpPost]
    public async Task<ActionResult<Reservation>> CreateReservation([FromBody] Reservation reservation)
    {
        reservation.Status = "SOLICITADA";
        reservation.CreatedAt = DateTime.UtcNow;

        _context.Reservations.Add(reservation);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetReservations), new { id = reservation.Id }, reservation);
    }

    public record ReviewReservationDto(string Status, bool? DepositPaid);

    [HttpPatch("{id}/review")]
    public async Task<ActionResult<Reservation>> ReviewReservation(int id, [FromBody] ReviewReservationDto dto)
    {
        var reservation = await _context.Reservations.FindAsync(id);
        if (reservation == null) return NotFound();

        reservation.Status = dto.Status;
        if (dto.DepositPaid.HasValue) reservation.DepositPaid = dto.DepositPaid.Value;

        await _context.SaveChangesAsync();
        return Ok(reservation);
    }

    public record InspectionDto(string? CheckInNotes, string? CheckOutNotes);

    [HttpPost("{id}/inspection")]
    public async Task<ActionResult<Reservation>> InspectReservation(int id, [FromBody] InspectionDto dto)
    {
        var reservation = await _context.Reservations.FindAsync(id);
        if (reservation == null) return NotFound();

        if (!string.IsNullOrEmpty(dto.CheckInNotes)) reservation.CheckInNotes = dto.CheckInNotes;
        if (!string.IsNullOrEmpty(dto.CheckOutNotes)) reservation.CheckOutNotes = dto.CheckOutNotes;

        await _context.SaveChangesAsync();
        return Ok(reservation);
    }
}

