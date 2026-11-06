using Microsoft.EntityFrameworkCore;
using MaintenanceService.Models;

namespace MaintenanceService.Data;

public class MaintenanceDbContext : DbContext
{
    public MaintenanceDbContext(DbContextOptions<MaintenanceDbContext> options) : base(options)
    {
    }

    public DbSet<Incident> Incidents => Set<Incident>();
    public DbSet<IncidentComment> IncidentComments => Set<IncidentComment>();
    public DbSet<WorkOrder> WorkOrders => Set<WorkOrder>();
    public DbSet<Amenity> Amenities => Set<Amenity>();
    public DbSet<Reservation> Reservations => Set<Reservation>();
    public DbSet<DailyLog> DailyLogs => Set<DailyLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Incident>(entity =>
        {
            entity.ToTable("incidents");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Code).HasMaxLength(50).IsRequired();
            entity.Property(e => e.Title).HasMaxLength(200).IsRequired();
            entity.Property(e => e.Priority).HasMaxLength(30).IsRequired();
            entity.Property(e => e.Status).HasMaxLength(30).IsRequired();
            entity.HasMany(e => e.Comments)
                  .WithOne()
                  .HasForeignKey(c => c.IncidentId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<IncidentComment>(entity =>
        {
            entity.ToTable("incident_comments");
            entity.HasKey(e => e.Id);
        });

        modelBuilder.Entity<WorkOrder>(entity =>
        {
            entity.ToTable("work_orders");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Code).HasMaxLength(50).IsRequired();
            entity.Property(e => e.Status).HasMaxLength(30).IsRequired();
            entity.Property(e => e.EstimatedCost).HasPrecision(10, 2);
            entity.Property(e => e.FinalCost).HasPrecision(10, 2);
        });

        modelBuilder.Entity<Amenity>(entity =>
        {
            entity.ToTable("amenities");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.DepositAmount).HasPrecision(10, 2);
            entity.Property(e => e.HourlyRate).HasPrecision(10, 2);
        });

        modelBuilder.Entity<Reservation>(entity =>
        {
            entity.ToTable("reservations");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Status).HasMaxLength(30).IsRequired();
        });

        modelBuilder.Entity<DailyLog>(entity =>
        {
            entity.ToTable("daily_logs");
            entity.HasKey(e => e.Id);
        });
    }
}

