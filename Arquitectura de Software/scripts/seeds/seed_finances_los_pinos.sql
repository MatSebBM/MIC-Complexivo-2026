-- Limpieza y carga contextual para finances_db (Conjunto Residencial Los Pinos, conjunto_id = 1)
-- Sincronizado con los UUIDs y codigos oficiales (CAS-001..CAS-011, DEP-001..DEP-009) de properties_db.

BEGIN;

-- 1. Limpiar registros de demostracion y heredados
DELETE FROM payment_allocations;
DELETE FROM payment_proofs;
DELETE FROM acuerdo_cuotas;
DELETE FROM acuerdos_pago;
DELETE FROM ingresos;
DELETE FROM restricciones_mora;
DELETE FROM cuotas_extraordinarias;
DELETE FROM fondo_reserva_movimientos;
DELETE FROM presupuesto_lineas;
DELETE FROM presupuestos_anuales;
DELETE FROM cierres_mensuales;
DELETE FROM alicuota_obligations;
DELETE FROM expenses;
DELETE FROM rubros;

-- 2. Rubros reales del conjunto
INSERT INTO rubros (conjunto_id, codigo, nombre, tipo, base_reglamentaria, activo) VALUES
  (1, 'ING-ALI', 'Expensas Ordinarias Mensuales', 'INGRESO', 'Art. 14 Reglamento Interno - Cuota mensual ordinaria', true),
  (1, 'ING-EXT', 'Cuota Extraordinaria de Mejoras', 'INGRESO', 'Art. 18 Reglamento Interno - Aprobación de Asamblea', true),
  (1, 'ING-MUL', 'Multas e Intereses por Mora', 'INGRESO', 'Art. 21 Reglamento Interno - Recargo por pago tardío', true),
  (1, 'EGR-SEG', 'Seguridad y Vigilancia 24/7', 'EGRESO', 'Presupuesto anual - Partida Seguridad', true),
  (1, 'EGR-MNT', 'Mantenimiento de Infraestructura y Cisterna', 'EGRESO', 'Presupuesto anual - Partida Mantenimiento', true),
  (1, 'EGR-JRD', 'Jardinería y Áreas Verdes', 'EGRESO', 'Presupuesto anual - Partida Áreas Comunes', true),
  (1, 'EGR-SB', 'Servicios Básicos Comunes', 'EGRESO', 'Presupuesto anual - Energía y agua comunal', true);

-- 3. Obligaciones de alicuotas alineadas a CAS-001..CAS-009 y DEP-001..DEP-007
INSERT INTO alicuota_obligations (
  unit_id, conjunto_id, vivienda_id, unit_code, resident_name, period, type,
  issue_date, due_date, base_amount, late_fee, total_amount, status, created_at, updated_at, rubro_id
)
SELECT
  0, 1, v.vivienda_id, v.unit_code, v.resident_name, v.period, 'ORDINARIA',
  v.issue_date, v.due_date, v.base_amount, v.late_fee, v.base_amount + v.late_fee,
  v.status, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP,
  (SELECT id FROM rubros WHERE conjunto_id = 1 AND codigo = 'ING-ALI')
FROM (VALUES
  ('10000000-0000-4000-8000-000000000501'::uuid, 'CAS-001', 'Luis Alberto Castro Molina', '2026-11', DATE '2026-11-01', DATE '2026-11-10', 80.00::numeric, 0.00::numeric, 'PAGADO'),
  ('10000000-0000-4000-8000-000000000502'::uuid, 'CAS-002', 'Ana Lucía Paredes Villacís', '2026-11', DATE '2026-11-01', DATE '2026-11-10', 80.00::numeric, 8.00::numeric, 'VENCIDO'),
  ('10000000-0000-4000-8000-000000000505'::uuid, 'CAS-005', 'Carlos Andrés Mendoza Silva', '2026-11', DATE '2026-11-01', DATE '2026-11-10', 80.00::numeric, 0.00::numeric, 'PAGADO'),
  ('10000000-0000-4000-8000-000000000601'::uuid, 'DEP-001', 'Sofía Elena Villacís Andrade', '2026-11', DATE '2026-11-01', DATE '2026-11-10', 56.00::numeric, 0.00::numeric, 'PAGADO'),
  ('10000000-0000-4000-8000-000000000607'::uuid, 'DEP-007', 'Roberto Xavier Herrera León', '2026-11', DATE '2026-11-01', DATE '2026-11-10', 58.00::numeric, 0.00::numeric, 'PENDIENTE'),
  ('10000000-0000-4000-8000-000000000501'::uuid, 'CAS-001', 'Luis Alberto Castro Molina', '2026-12', DATE '2026-12-01', DATE '2026-12-10', 80.00::numeric, 0.00::numeric, 'PENDIENTE'),
  ('10000000-0000-4000-8000-000000000502'::uuid, 'CAS-002', 'Ana Lucía Paredes Villacís', '2026-12', DATE '2026-12-01', DATE '2026-12-10', 80.00::numeric, 0.00::numeric, 'PENDIENTE'),
  ('10000000-0000-4000-8000-000000000505'::uuid, 'CAS-005', 'Carlos Andrés Mendoza Silva', '2026-12', DATE '2026-12-01', DATE '2026-12-10', 80.00::numeric, 0.00::numeric, 'PENDIENTE'),
  ('10000000-0000-4000-8000-000000000509'::uuid, 'CAS-009', 'Diego Fernando Torres Proaño', '2026-12', DATE '2026-12-01', DATE '2026-12-10', 76.00::numeric, 0.00::numeric, 'PENDIENTE'),
  ('10000000-0000-4000-8000-000000000601'::uuid, 'DEP-001', 'Sofía Elena Villacís Andrade', '2026-12', DATE '2026-12-01', DATE '2026-12-10', 56.00::numeric, 0.00::numeric, 'PENDIENTE')
) AS v(vivienda_id, unit_code, resident_name, period, issue_date, due_date, base_amount, late_fee, status);

-- 4. Comprobantes aprobados para las alicuotas pagadas
INSERT INTO payment_proofs (
  alicuota_id, amount, reference_number, bank_name, payment_date, status,
  payment_method, concepto, official_receipt_number, reviewed_by, reviewed_at, created_at
)
SELECT
  id, total_amount, 'TRF-202611-' || unit_code, 'Banco Pichincha', DATE '2026-11-05', 'APROBADO',
  'TRANSFERENCIA', 'Pago expensa ordinaria ' || period || ' - ' || unit_code,
  'REC-100' || ROW_NUMBER() OVER (ORDER BY id), 'Jordan Guamán', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM alicuota_obligations
WHERE conjunto_id = 1 AND status = 'PAGADO';

-- 5. Egresos reales vinculados a conjunto_id = 1 y sus rubros
INSERT INTO expenses (
  conjunto_id, amount, authorized_by, category, description, expense_date,
  invoice_number, receipt_url, supplier, approval_status, payment_method,
  rubro_id, es_fondo_reserva, created_at
) VALUES
  (
    1, 1450.00, 'Administración', 'SEGURIDAD',
    'Servicio de vigilancia y control de garita 24/7 (Noviembre 2026)',
    DATE '2026-11-30', 'FAC-001-009281', '/invoices/fac_seguridad_nov.pdf',
    'Seguridad Privada Andina Cía. Ltda.', 'APROBADO', 'TRANSFERENCIA',
    (SELECT id FROM rubros WHERE conjunto_id = 1 AND codigo = 'EGR-SEG'), false, CURRENT_TIMESTAMP
  ),
  (
    1, 280.00, 'Administración', 'MANTENIMIENTO',
    'Mantenimiento preventivo y cloración de cisterna principal',
    DATE '2026-11-18', 'FAC-002-003341', '/invoices/fac_cisterna_nov.pdf',
    'HidroServicios del Valle S.A.', 'APROBADO', 'TRANSFERENCIA',
    (SELECT id FROM rubros WHERE conjunto_id = 1 AND codigo = 'EGR-MNT'), false, CURRENT_TIMESTAMP
  ),
  (
    1, 195.00, 'Administración', 'LIMPIEZA',
    'Poda, fertilización y mantenimiento de áreas verdes en Etapas 1 y 2',
    DATE '2026-12-03', 'FAC-001-001120', '/invoices/fac_jardineria_dic.pdf',
    'Jardines & Paisajismo Quito', 'PENDIENTE', 'TRANSFERENCIA',
    (SELECT id FROM rubros WHERE conjunto_id = 1 AND codigo = 'EGR-JRD'), false, CURRENT_TIMESTAMP
  );

COMMIT;
