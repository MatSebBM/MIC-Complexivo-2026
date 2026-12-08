-- Actualizacion contextual para maintenance_db (Conjunto Residencial Los Pinos)
-- Alinea ubicaciones y codigos de unidad con ETP-000, MZN-000, BLQ-000, PIS-000, CAS-000, DEP-000.

BEGIN;

UPDATE incidents
SET
  "Location" = 'ETP-001 · MZN-001, frente a CAS-004',
  "Description" = 'El poste frente a la vivienda CAS-004 presenta parpadeo en la luminaria LED nocturna.',
  "ReportedByName" = 'Luis Alberto Castro Molina'
WHERE "Code" = 'INC-00043';

UPDATE reservations
SET
  "ResidentName" = 'Luis Alberto Castro Molina',
  "UnitCode" = 'CAS-001'
WHERE "Id" = 1;

UPDATE reservations
SET
  "ResidentName" = 'Ana Lucía Paredes Villacís',
  "UnitCode" = 'CAS-002'
WHERE "Id" = 2;

COMMIT;
