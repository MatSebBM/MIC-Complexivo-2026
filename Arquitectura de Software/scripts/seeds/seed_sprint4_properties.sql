-- Semilla contextual Sprint 4 (HU-10 Asambleas y HU-11 Directorio) para properties_db (Los Pinos, proyecto_id = 1)
BEGIN;

-- 1. Asamblea historica finalizada con acta aprobada y una proxima convocada
INSERT INTO asamblea (id, proyecto_id, tipo, titulo, fecha_hora, lugar, modalidad, orden_del_dia, estado, quorum_regla_pct, forma_voto, recordatorios_enviados, creado_por)
VALUES
  ('20000000-0000-4000-8000-000000000101', 1, 'ORDINARIA', 'Asamblea General Ordinaria 2026', '2026-09-15 18:00:00-05', 'Casa Club y Salón Comunal', 'PRESENCIAL',
   '["1. Constatación de quórum","2. Informe económico trimestral","3. Elección del Directorio 2026-2027","4. Aprobación del reglamento actualizado"]'::jsonb,
   'FINALIZADA', 50.00, 'ALICUOTA', 2, 'jordanoguaman'),
  ('20000000-0000-4000-8000-000000000102', 1, 'ORDINARIA', 'Asamblea General Ordinaria — Cierre 2026', '2026-12-20 18:30:00-05', 'Casa Club y Salón Comunal', 'MIXTA',
   '["1. Constatación de quórum","2. Aprobación del acta anterior","3. Presupuesto anual 2027","4. Plan de mantenimiento de bombas y piscina"]'::jsonb,
   'CONVOCADA', 50.00, 'ALICUOTA', 1, 'jordanoguaman')
ON CONFLICT (id) DO NOTHING;

INSERT INTO asamblea_asistencia (proyecto_id, asamblea_id, vivienda_id, vivienda_codigo, asistente_nombre, tipo_asistencia, alicuota_pct, al_dia)
VALUES
  (1, '20000000-0000-4000-8000-000000000101', '10000000-0000-4000-8000-000000000501', 'CAS-001', 'Luis Alberto Castro Molina', 'TITULAR', 4.0000, true),
  (1, '20000000-0000-4000-8000-000000000101', '10000000-0000-4000-8000-000000000505', 'CAS-005', 'Carlos Andrés Mendoza Silva', 'TITULAR', 4.0000, true),
  (1, '20000000-0000-4000-8000-000000000101', '10000000-0000-4000-8000-000000000601', 'DEP-001', 'Sofía Elena Villacís Andrade', 'TITULAR', 2.8000, true)
ON CONFLICT (asamblea_id, vivienda_id) DO NOTHING;

INSERT INTO asamblea_resolucion (proyecto_id, asamblea_id, numero, descripcion, responsable, fecha_cumplimiento, estado)
SELECT 1, '20000000-0000-4000-8000-000000000101', 1, 'Aprobar el presupuesto operativo y fondo de reserva del 10% para el período 2026-2027.', 'Tesorero y Administración', DATE '2026-12-31', 'VIGENTE'
WHERE NOT EXISTS (SELECT 1 FROM asamblea_resolucion WHERE asamblea_id = '20000000-0000-4000-8000-000000000101' AND numero = 1);

INSERT INTO asamblea_acta (proyecto_id, asamblea_id, numero_acta, resumen, observaciones, estado, firma_presidente, firma_presidente_en, firma_secretario, firma_secretario_en, creado_por)
VALUES
  (1, '20000000-0000-4000-8000-000000000101', 'ACTA-2026-001',
   'Constatado el quórum reglamentario, la Asamblea aprobó el informe económico 2026, designó al Directorio vigente y ratificó el reglamento interno.',
   'Pendiente de ratificación formal en la siguiente Asamblea Ordinaria (RN-10).',
   'PENDIENTE_APROBACION', 'mcreamer', now(), 'cvega', now(), 'cvega')
ON CONFLICT (asamblea_id) DO NOTHING;

-- 2. Periodo vigente de Directorio 2026-2027 (RF-72)
INSERT INTO directorio_periodo (id, proyecto_id, anio, fecha_inicio, fecha_fin, estado, acta_eleccion, observaciones, creado_por)
VALUES
  ('20000000-0000-4000-8000-000000000201', 1, 2026, DATE '2026-09-15', DATE '2027-09-14', 'VIGENTE', 'ACTA-2026-001', 'Directorio elegido en Asamblea General Ordinaria 2026', 'jordanoguaman')
ON CONFLICT (id) DO NOTHING;

INSERT INTO directorio_miembro (id, proyecto_id, periodo_id, persona_id, vivienda_id, cargo, tipo_asignacion, estado, fecha_inicio, registrado_por)
VALUES
  ('20000000-0000-4000-8000-000000000301', 1, '20000000-0000-4000-8000-000000000201', '10000000-0000-4000-8000-000000000701', '10000000-0000-4000-8000-000000000501', 'Presidente', 'ELECCION', 'ACTIVO', DATE '2026-09-15', 'jordanoguaman'),
  ('20000000-0000-4000-8000-000000000302', 1, '20000000-0000-4000-8000-000000000201', '10000000-0000-4000-8000-000000000703', '10000000-0000-4000-8000-000000000505', 'Tesorero', 'ELECCION', 'ACTIVO', DATE '2026-09-15', 'jordanoguaman')
ON CONFLICT (id) DO NOTHING;

-- 3. Sesion del Directorio (RF-74)
INSERT INTO directorio_sesion (id, proyecto_id, periodo_id, tipo, fecha_hora, lugar, convocatoria, asistentes, resoluciones, estado, creado_por)
VALUES
  ('20000000-0000-4000-8000-000000000401', 1, '20000000-0000-4000-8000-000000000201', 'ORDINARIA', '2026-11-20 19:00:00-05', 'Casa Club',
   'Revisión de cartera vencida, mantenimiento de cisterna y convocatoria de Asamblea de cierre.',
   '["Presidente (CAS-001)","Tesorero (CAS-005)","Administrador"]'::jsonb,
   '["Aprobar mantenimiento preventivo de bombas hidroneumáticas","Convocar Asamblea General de cierre para diciembre"]'::jsonb,
   'REALIZADA', 'jordanoguaman')
ON CONFLICT (id) DO NOTHING;

-- 4. Administrador titular vigente (RF-75)
INSERT INTO administrador_conjunto (id, proyecto_id, persona_nombre, identificacion, correo, telefono, es_reemplazo_temporal, fecha_inicio, estado, registrado_por)
VALUES
  ('20000000-0000-4000-8000-000000000501', 1, 'Jordan Guamán', '1755998822', 'jordanoguaman09@gmail.com', '0991234567', false, DATE '2026-01-01', 'VIGENTE', 'jordanoguaman')
ON CONFLICT (id) DO NOTHING;

COMMIT;
