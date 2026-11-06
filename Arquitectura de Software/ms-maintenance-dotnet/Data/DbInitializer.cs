using MaintenanceService.Models;

namespace MaintenanceService.Data;

public static class DbInitializer
{
    public static void Initialize(MaintenanceDbContext context)
    {
        context.Database.EnsureCreated();

        if (context.Incidents.Any())
        {
            return; // DB ya inicializada
        }

        // 1. Incidencias
        var inc1 = new Incident
        {
            Code = "INC-00042",
            Title = "Fuga de agua en válvula de cisterna principal",
            Description = "Se detectó goteo constante con pérdida de presión en la bomba de impulsión del sector norte.",
            Location = "Cisterna y cuarto de bombas",
            Priority = "ALTA",
            Status = "EN_ATENCION",
            ReportedByUserId = 2,
            ReportedByName = "Operador de Turno",
            ReportedByRole = "OPERATOR",
            AssignedToUserId = 2,
            AssignedToName = "Operador de Mantenimiento",
            EvidencePhotoUrl = "/evidence/fuga_cisterna_042.jpg",
            CreatedAt = DateTime.UtcNow.AddHours(-6),
            UpdatedAt = DateTime.UtcNow.AddMinutes(-30),
            Comments = new List<IncidentComment>
            {
                new() { AuthorName = "Operador de Turno", AuthorRole = "OPERATOR", Comment = "Reporte inicial emitido desde garita durante ronda de las 06:00." },
                new() { AuthorName = "Administrador General", AuthorRole = "ADMIN", Comment = "Incidencia validada y asignada al técnico de turno con orden prioritaria." },
                new() { AuthorName = "Operador de Mantenimiento", AuthorRole = "OPERATOR", Comment = "Se cerró la llave de paso temporal y se está sustituyendo el empaque de jebe." }
            }
        };

        var inc2 = new Incident
        {
            Code = "INC-00043",
            Title = "Luminaria pública parpadeando en Calle 2",
            Description = "El poste frente a la Casa 04 tiene la bombilla LED parpadeando, genera poca visibilidad en la noche.",
            Location = "Manzana 2, Calle 2, frente a Casa 04",
            Priority = "MEDIA",
            Status = "REPORTADA",
            ReportedByUserId = 3,
            ReportedByName = "Carlos Residente (Dueño)",
            ReportedByRole = "RESIDENT",
            CreatedAt = DateTime.UtcNow.AddHours(-2),
            UpdatedAt = DateTime.UtcNow.AddHours(-2)
        };

        var inc3 = new Incident
        {
            Code = "INC-00040",
            Title = "Descalibración en brazo hidráulico de garita",
            Description = "El brazo de acceso vehicular rebotaba al llegar a la horizontal.",
            Location = "Garita de Acceso Principal",
            Priority = "ALTA",
            Status = "CERRADA",
            ReportedByUserId = 2,
            ReportedByName = "Operador Garita",
            ReportedByRole = "OPERATOR",
            AssignedToUserId = 2,
            AssignedToName = "Técnico Automatismos",
            ResolutionNotes = "Se ajustaron los potenciómetros de fin de carrera y se lubricaron los rodamientos. Operativo al 100%.",
            CreatedAt = DateTime.UtcNow.AddDays(-2),
            ResolvedAt = DateTime.UtcNow.AddDays(-1)
        };

        context.Incidents.AddRange(inc1, inc2, inc3);

        // 2. Amenidades / Áreas Comunes
        var am1 = new Amenity
        {
            Name = "Casa Barrial / Salón Comunal",
            Description = "Salón cerrado equipado con mesas, sillas, cocineta y sanitarios para eventos familiares.",
            MaxCapacity = 60,
            RequiresDeposit = true,
            DepositAmount = 35.00m,
            HourlyRate = 5.00m,
            Status = "DISPONIBLE"
        };

        var am2 = new Amenity
        {
            Name = "Área BBQ y Pérgola",
            Description = "Zona de parrilla techada con fregadero y mesones de granito.",
            MaxCapacity = 25,
            RequiresDeposit = true,
            DepositAmount = 20.00m,
            HourlyRate = 0.00m,
            Status = "DISPONIBLE"
        };

        var am3 = new Amenity
        {
            Name = "Cancha de Uso Múltiple",
            Description = "Cancha deportiva con arcos de indor y aros de básquetbol.",
            MaxCapacity = 20,
            RequiresDeposit = false,
            DepositAmount = 0.00m,
            HourlyRate = 0.00m,
            Status = "DISPONIBLE"
        };

        context.Amenities.AddRange(am1, am2, am3);
        context.SaveChanges();

        // 3. Reservas
        var res1 = new Reservation
        {
            AmenityId = am2.Id,
            AmenityName = am2.Name,
            ResidentId = 3,
            ResidentName = "Carlos Residente (Dueño)",
            ResidentType = "PROPIETARIO",
            UnitCode = "MZ1-V01",
            ReservationDate = DateTime.UtcNow.AddDays(2).Date,
            StartTime = "13:00",
            EndTime = "18:00",
            Status = "APROBADA",
            DepositPaid = true,
            CheckInNotes = "Pendiente de ingreso el día del evento"
        };

        var res2 = new Reservation
        {
            AmenityId = am1.Id,
            AmenityName = am1.Name,
            ResidentId = 4,
            ResidentName = "Ana Inquilina",
            ResidentType = "ARRENDATARIO",
            UnitCode = "MZ1-V02",
            ReservationDate = DateTime.UtcNow.AddDays(5).Date,
            StartTime = "17:00",
            EndTime = "22:00",
            Status = "SOLICITADA",
            DepositPaid = false
        };

        context.Reservations.AddRange(res1, res2);

        // 4. Órdenes de Trabajo (Mantenimiento preventivo/correctivo)
        context.WorkOrders.AddRange(
            new WorkOrder
            {
                Code = "OT-2026-001",
                Title = "Mantenimiento Preventivo Cerca Eléctrica Perimetral",
                Type = "PREVENTIVO",
                Area = "Perímetro Manzanas 1 a 4",
                Status = "PROGRAMADA",
                ScheduledDate = DateTime.UtcNow.AddDays(7),
                EstimatedCost = 150.00m,
                Responsible = "Segurimax Ecuador",
                Notes = "Verificación de voltaje en hilos, aisladores y sirenas de advertencia."
            },
            new WorkOrder
            {
                Code = "OT-2026-002",
                Title = "Limpieza y Desinfección de Cisterna",
                Type = "PREVENTIVO",
                Area = "Cuarto de Máquinas",
                Status = "COMPLETADA",
                ScheduledDate = DateTime.UtcNow.AddDays(-5),
                CompletedDate = DateTime.UtcNow.AddDays(-4),
                EstimatedCost = 280.00m,
                FinalCost = 280.00m,
                Responsible = "HidroServicios del Valle",
                Notes = "Drenado, cepillado y cloración semestral obligatoria completada."
            }
        );

        // 5. Bitácora Diaria Garita
        context.DailyLogs.Add(new DailyLog
        {
            OperatorId = 2,
            OperatorName = "Juan Pérez (Conserje / Seguridad)",
            Shift = "MANANA",
            Date = DateTime.UtcNow.Date,
            GaritaNotes = "Recepción de correspondencia normal. Se controló ingreso de 14 vehículos visitantes con registro de cédula y destino.",
            RoundsSummary = "Ronda de las 08:00 y 11:00 sin novedades perimetrales. Iluminación y cerramiento en perfecto estado.",
            IncidentsReportedCount = 1
        });

        context.SaveChanges();
    }
}
