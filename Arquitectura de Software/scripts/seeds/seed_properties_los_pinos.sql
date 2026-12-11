-- Limpieza y carga contextual para properties_db (Conjunto Residencial Los Pinos)
-- Aplica reglas oficiales de codificacion secuencial:
--   ETP-000 -> ETAPA | MZN-000 -> MANZANA | BLQ-000 -> BLOQUE | PIS-000 -> PISO | CAS-000 -> CASA | DEP-000 -> DEPARTAMENTO
-- Exclusividad (XOR) por manzana: MZN-001, MZN-002, MZN-004 solo CASAS; MZN-003 solo BLOQUES.

BEGIN;

-- 1. Limpiar tablas operativas de catastro y configuracion del proyecto 1
DELETE FROM asignacion_anexo_sprint1 WHERE proyecto_id = 1;
DELETE FROM autorizacion_visita_sprint1 WHERE proyecto_id = 1;
DELETE FROM vehiculo_sprint1 WHERE proyecto_id = 1;
DELETE FROM ocupacion_sprint1 WHERE proyecto_id = 1;
DELETE FROM titularidad_sprint1 WHERE proyecto_id = 1;
DELETE FROM vivienda_sprint1 WHERE proyecto_id = 1;
DELETE FROM sector_sprint1 WHERE proyecto_id = 1;
DELETE FROM persona_conjunto WHERE proyecto_id = 1;
DELETE FROM configuracion_conjunto WHERE proyecto_id = 1;
DELETE FROM anexo WHERE proyecto_habitacional_id = 1;
DELETE FROM area_comun WHERE proyecto_habitacional_id = 1;

-- 1b. Limpiar tablas heredadas previas a multitenancy para permitir respaldos íntegros
DELETE FROM legacy_vehicles;
DELETE FROM legacy_occupancies;
DELETE FROM vehicles;
DELETE FROM occupancies;
DELETE FROM housing_units;
DELETE FROM blocks;
DELETE FROM persona p WHERE NOT EXISTS (SELECT 1 FROM titularidad t WHERE t.persona_id = p.id);

-- 2. Actualizar metadatos institucionales del proyecto 1 (sin textos DEMO)
UPDATE proyecto_habitacional
SET
  nombre = 'Conjunto Residencial Los Pinos',
  tipo_proyecto = 'CONJUNTO',
  tipo_desarrollo = 'MIXTO',
  regimen_propiedad = 'Propiedad horizontal',
  direccion = 'Av. Interoceánica Km 12.5 y Calle Los Pinos, Tumbaco, Quito',
  representante_legal = 'Jordan Guamán',
  reglamento = 'Reglamento Interno del Conjunto Residencial Los Pinos (aprobado en Asamblea General Ordinaria 2026). Regula la convivencia vecinal, uso de áreas comunes, pago de expensas hasta el día 10 de cada mes y control de accesos en garita.'
WHERE id = 1;

-- 3. Corregir tildes en tabla persona heredada si existen
UPDATE persona SET nombres = 'Jordan Guamán' WHERE correo = 'jordanoguaman09@gmail.com';
UPDATE persona SET nombres = 'Carlos Andrés Mendoza Silva' WHERE correo = 'amendoza@example.com';

-- 4. Configuracion vigente (version inicial limpia)
INSERT INTO configuracion_conjunto (proyecto_id, vigente_desde, datos, creado_por)
VALUES (
  1,
  '2026-11-01',
  '{
    "cobro": {
      "dia_limite": 10,
      "tipo_mora": "PORCENTAJE",
      "valor_mora": 10,
      "fondo_reserva_pct": 10
    },
    "asamblea": {
      "periodicidad_meses": 12,
      "plazo_convocatoria_dias": 8,
      "quorum_pct": 50,
      "segunda_convocatoria_minutos": 30,
      "voto": "ALICUOTA"
    },
    "cargos": [
      {"nombre": "Administrador", "asignacion": "ELECCION", "limite_gasto": 5, "unidad_limite": "SALARIOS_BASICOS"},
      {"nombre": "Presidente", "asignacion": "ELECCION", "limite_gasto": 10, "unidad_limite": "SALARIOS_BASICOS"},
      {"nombre": "Tesorero", "asignacion": "ELECCION", "limite_gasto": 5, "unidad_limite": "SALARIOS_BASICOS"}
    ],
    "numero_inicial_recibo": 1001,
    "numero_inicial_egreso": 1001,
    "numero_inicial_cheque": 101
  }'::jsonb,
  'f30b6e1f-bc0c-4233-8413-8b5266c64c05'
);

-- 5. Jerarquia oficial en sector_sprint1: Etapas -> Manzanas -> Bloques -> Pisos
INSERT INTO sector_sprint1 (id, proyecto_id, tipo, codigo, nombre, padre_id, descripcion, numero_nivel) VALUES
  -- Etapas
  ('10000000-0000-4000-8000-000000000101', 1, 'ETAPA', 'ETP-001', 'Etapa 1', NULL, 'Sector norte de viviendas unifamiliares', NULL),
  ('10000000-0000-4000-8000-000000000102', 1, 'ETAPA', 'ETP-002', 'Etapa 2', NULL, 'Sector sur mixto con edificios y casas', NULL),

  -- Manzanas
  ('10000000-0000-4000-8000-000000000201', 1, 'MANZANA', 'MZN-001', 'Manzana A', '10000000-0000-4000-8000-000000000101', 'Desarrollo horizontal - Casas unifamiliares', NULL),
  ('10000000-0000-4000-8000-000000000202', 1, 'MANZANA', 'MZN-002', 'Manzana B', '10000000-0000-4000-8000-000000000101', 'Desarrollo horizontal - Casas unifamiliares', NULL),
  ('10000000-0000-4000-8000-000000000203', 1, 'MANZANA', 'MZN-003', 'Manzana C', '10000000-0000-4000-8000-000000000102', 'Desarrollo vertical - Torres de departamentos', NULL),
  ('10000000-0000-4000-8000-000000000204', 1, 'MANZANA', 'MZN-004', 'Manzana D', '10000000-0000-4000-8000-000000000102', 'Desarrollo horizontal - Casas unifamiliares', NULL),

  -- Bloques (exclusivos en Manzana C)
  ('10000000-0000-4000-8000-000000000301', 1, 'BLOQUE', 'BLQ-001', 'Bloque A', '10000000-0000-4000-8000-000000000203', 'Torre residencial de 3 niveles', NULL),
  ('10000000-0000-4000-8000-000000000302', 1, 'BLOQUE', 'BLQ-002', 'Bloque B', '10000000-0000-4000-8000-000000000203', 'Torre residencial de 4 niveles', NULL),

  -- Pisos en Bloque A (1:N)
  ('10000000-0000-4000-8000-000000000401', 1, 'PISO', 'PIS-001', 'Piso 1', '10000000-0000-4000-8000-000000000301', 'Planta baja Bloque A', 1),
  ('10000000-0000-4000-8000-000000000402', 1, 'PISO', 'PIS-002', 'Piso 2', '10000000-0000-4000-8000-000000000301', 'Segundo nivel Bloque A', 2),
  ('10000000-0000-4000-8000-000000000403', 1, 'PISO', 'PIS-003', 'Piso 3', '10000000-0000-4000-8000-000000000301', 'Tercer nivel Bloque A', 3),

  -- Pisos en Bloque B (1:N)
  ('10000000-0000-4000-8000-000000000404', 1, 'PISO', 'PIS-004', 'Piso 1', '10000000-0000-4000-8000-000000000302', 'Planta baja Bloque B', 1),
  ('10000000-0000-4000-8000-000000000405', 1, 'PISO', 'PIS-005', 'Piso 2', '10000000-0000-4000-8000-000000000302', 'Segundo nivel Bloque B', 2),
  ('10000000-0000-4000-8000-000000000406', 1, 'PISO', 'PIS-006', 'Piso 3', '10000000-0000-4000-8000-000000000302', 'Tercer nivel Bloque B', 3),
  ('10000000-0000-4000-8000-000000000407', 1, 'PISO', 'PIS-007', 'Piso 4', '10000000-0000-4000-8000-000000000302', 'Cuarto nivel Bloque B', 4);

-- 6. Viviendas (Casas y Departamentos) - Alícuota acumulada = 70.0000% (30% disponible para pruebas)
INSERT INTO vivienda_sprint1 (id, proyecto_id, codigo, tipo, ubicacion, area_m2, alicuota_pct, activa, sector_id) VALUES
  -- Manzana A (Etapa 1) - Casas
  ('10000000-0000-4000-8000-000000000501', 1, 'CAS-001', 'CASA', 'Etapa 1 · Manzana A · Lote 1', 120.00, 4.0000, true, '10000000-0000-4000-8000-000000000201'),
  ('10000000-0000-4000-8000-000000000502', 1, 'CAS-002', 'CASA', 'Etapa 1 · Manzana A · Lote 2', 120.00, 4.0000, true, '10000000-0000-4000-8000-000000000201'),
  ('10000000-0000-4000-8000-000000000503', 1, 'CAS-003', 'CASA', 'Etapa 1 · Manzana A · Lote 3', 120.00, 4.0000, true, '10000000-0000-4000-8000-000000000201'),
  ('10000000-0000-4000-8000-000000000504', 1, 'CAS-004', 'CASA', 'Etapa 1 · Manzana A · Lote 4', 120.00, 4.0000, true, '10000000-0000-4000-8000-000000000201'),

  -- Manzana B (Etapa 1) - Casas
  ('10000000-0000-4000-8000-000000000505', 1, 'CAS-005', 'CASA', 'Etapa 1 · Manzana B · Lote 1', 120.00, 4.0000, true, '10000000-0000-4000-8000-000000000202'),
  ('10000000-0000-4000-8000-000000000506', 1, 'CAS-006', 'CASA', 'Etapa 1 · Manzana B · Lote 2', 120.00, 4.0000, true, '10000000-0000-4000-8000-000000000202'),
  ('10000000-0000-4000-8000-000000000507', 1, 'CAS-007', 'CASA', 'Etapa 1 · Manzana B · Lote 3', 120.00, 4.0000, true, '10000000-0000-4000-8000-000000000202'),
  ('10000000-0000-4000-8000-000000000508', 1, 'CAS-008', 'CASA', 'Etapa 1 · Manzana B · Lote 4', 120.00, 4.0000, true, '10000000-0000-4000-8000-000000000202'),

  -- Manzana D (Etapa 2) - Casas
  ('10000000-0000-4000-8000-000000000509', 1, 'CAS-009', 'CASA', 'Etapa 2 · Manzana D · Lote 1', 115.00, 3.8000, true, '10000000-0000-4000-8000-000000000204'),
  ('10000000-0000-4000-8000-000000000510', 1, 'CAS-010', 'CASA', 'Etapa 2 · Manzana D · Lote 2', 115.00, 3.8000, true, '10000000-0000-4000-8000-000000000204'),
  ('10000000-0000-4000-8000-000000000511', 1, 'CAS-011', 'CASA', 'Etapa 2 · Manzana D · Lote 3', 115.00, 3.8000, true, '10000000-0000-4000-8000-000000000204'),

  -- Manzana C -> Bloque A -> Pisos 1-3 - Departamentos
  ('10000000-0000-4000-8000-000000000601', 1, 'DEP-001', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque A · Piso 1', 82.00, 2.8000, true, '10000000-0000-4000-8000-000000000401'),
  ('10000000-0000-4000-8000-000000000602', 1, 'DEP-002', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque A · Piso 1', 82.00, 2.8000, true, '10000000-0000-4000-8000-000000000401'),
  ('10000000-0000-4000-8000-000000000603', 1, 'DEP-003', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque A · Piso 2', 85.00, 2.9000, true, '10000000-0000-4000-8000-000000000402'),
  ('10000000-0000-4000-8000-000000000604', 1, 'DEP-004', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque A · Piso 3', 90.00, 3.1000, true, '10000000-0000-4000-8000-000000000403'),

  -- Manzana C -> Bloque B -> Pisos 1-4 - Departamentos
  ('10000000-0000-4000-8000-000000000605', 1, 'DEP-005', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque B · Piso 1', 85.00, 2.9000, true, '10000000-0000-4000-8000-000000000404'),
  ('10000000-0000-4000-8000-000000000606', 1, 'DEP-006', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque B · Piso 2', 85.00, 2.9000, true, '10000000-0000-4000-8000-000000000405'),
  ('10000000-0000-4000-8000-000000000607', 1, 'DEP-007', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque B · Piso 3', 85.00, 2.9000, true, '10000000-0000-4000-8000-000000000406'),
  ('10000000-0000-4000-8000-000000000608', 1, 'DEP-008', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque B · Piso 3', 85.00, 2.9000, true, '10000000-0000-4000-8000-000000000406'),
  ('10000000-0000-4000-8000-000000000609', 1, 'DEP-009', 'DEPARTAMENTO', 'Etapa 2 · Manzana C · Bloque B · Piso 4', 95.00, 3.4000, true, '10000000-0000-4000-8000-000000000407');

-- 7. Personas del conjunto (propietarios y residentes reales)
INSERT INTO persona_conjunto (id, proyecto_id, identificacion, nombres, telefono, correo, usuario_id, activa) VALUES
  ('10000000-0000-4000-8000-000000000701', 1, '1718452301', 'Luis Alberto Castro Molina', '0991245678', 'lcastro@example.com', '7a7c8ac0-34c8-4416-bb55-bf6c61298538', true),
  ('10000000-0000-4000-8000-000000000702', 1, '1721349821', 'María Fernanda Cevallos Ríos', '0984512390', 'mcevallos@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000703', 1, '1715678234', 'Carlos Andrés Mendoza Silva', '0998765412', 'amendoza@example.com', '93f244df-1122-4db5-b267-72c6e05abccb', true),
  ('10000000-0000-4000-8000-000000000704', 1, '1719234560', 'Ana Lucía Paredes Villacís', '0987612345', 'aparedes@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000705', 1, '1714889923', 'Diego Fernando Torres Proaño', '0995543210', 'dtorres@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000706', 1, '1722901145', 'Sofía Elena Villacís Andrade', '0983321987', 'svillacis@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000707', 1, '1716772309', 'Roberto Xavier Herrera León', '0994411223', 'rherrera@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000708', 1, '1723445678', 'Gabriela Estefanía Morales Paz', '0989988776', 'gmorales@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000709', 1, '1713445511', 'Patricia Alexandra Romero Vega', '0991234509', 'promero@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000710', 1, '1716882233', 'Jorge Eduardo Salazar Pinto', '0991234510', 'jsalazar@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000711', 1, '1720554412', 'Valeria Cristina Núñez Ortega', '0991234511', 'vnunez@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000712', 1, '1714773399', 'Esteban Mauricio Cárdenas León', '0991234512', 'ecardenas@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000713', 1, '1718990044', 'Mónica Isabel Guerrero Tapia', '0991234513', 'mguerrero@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000714', 1, '1722116677', 'Andrés Felipe Benítez Mora', '0991234514', 'abenitez@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000715', 1, '1715337788', 'Verónica Lucía Zambrano Cruz', '0991234515', 'vzambrano@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000716', 1, '1719665522', 'Ricardo Javier Ponce Delgado', '0991234516', 'rponce@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000717', 1, '1721884433', 'Camila Andrea Espinoza Jaramillo', '0991234517', 'cespinoza@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000718', 1, '1717229900', 'Fernando Gabriel Almeida Reyes', '0991234518', 'falmeida@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000719', 1, '1723001122', 'Daniela Paola Figueroa Soto', '0991234519', 'dfigueroa@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000720', 1, '1716112299', 'Sebastián Alejandro Viteri Paredes', '0991234520', 'sviteri@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000721', 1, '1720778899', 'Paola Cristina Carrillo Mena', '0991234521', 'pcarrillo@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000722', 1, '1718334455', 'Mateo Nicolás Ortiz Valencia', '0991234522', 'mortiz@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000723', 1, '1714998877', 'Lorena Beatriz Guzmán Cordero', '0991234523', 'lguzman@lospinos.ec', NULL, true),
  ('10000000-0000-4000-8000-000000000724', 1, '1722665544', 'Cristian David López Arias', '0991234524', 'clopez@lospinos.ec', NULL, true);

-- 8. Titularidades vigentes
INSERT INTO titularidad_sprint1 (id, proyecto_id, vivienda_id, persona_id, porcentaje, mandatario, fecha_inicio) VALUES
  ('10000000-0000-4000-8000-000000000801', 1, '10000000-0000-4000-8000-000000000501', '10000000-0000-4000-8000-000000000701', 100.00, false, '2026-01-15'),
  ('10000000-0000-4000-8000-000000000802', 1, '10000000-0000-4000-8000-000000000502', '10000000-0000-4000-8000-000000000702', 100.00, false, '2026-02-01'),
  ('10000000-0000-4000-8000-000000000803', 1, '10000000-0000-4000-8000-000000000505', '10000000-0000-4000-8000-000000000703', 100.00, false, '2026-02-10'),
  ('10000000-0000-4000-8000-000000000804', 1, '10000000-0000-4000-8000-000000000509', '10000000-0000-4000-8000-000000000705', 100.00, false, '2026-03-01'),
  ('10000000-0000-4000-8000-000000000805', 1, '10000000-0000-4000-8000-000000000601', '10000000-0000-4000-8000-000000000706', 100.00, false, '2026-04-01'),
  ('10000000-0000-4000-8000-000000000806', 1, '10000000-0000-4000-8000-000000000607', '10000000-0000-4000-8000-000000000707', 100.00, false, '2026-05-01'),
  ('10000000-0000-4000-8000-000000000807', 1, '10000000-0000-4000-8000-000000000503', '10000000-0000-4000-8000-000000000709', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000808', 1, '10000000-0000-4000-8000-000000000504', '10000000-0000-4000-8000-000000000710', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000809', 1, '10000000-0000-4000-8000-000000000506', '10000000-0000-4000-8000-000000000712', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000810', 1, '10000000-0000-4000-8000-000000000507', '10000000-0000-4000-8000-000000000713', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000811', 1, '10000000-0000-4000-8000-000000000508', '10000000-0000-4000-8000-000000000714', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000812', 1, '10000000-0000-4000-8000-000000000510', '10000000-0000-4000-8000-000000000715', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000813', 1, '10000000-0000-4000-8000-000000000511', '10000000-0000-4000-8000-000000000716', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000814', 1, '10000000-0000-4000-8000-000000000602', '10000000-0000-4000-8000-000000000717', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000815', 1, '10000000-0000-4000-8000-000000000603', '10000000-0000-4000-8000-000000000718', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000816', 1, '10000000-0000-4000-8000-000000000604', '10000000-0000-4000-8000-000000000719', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000817', 1, '10000000-0000-4000-8000-000000000605', '10000000-0000-4000-8000-000000000720', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000818', 1, '10000000-0000-4000-8000-000000000606', '10000000-0000-4000-8000-000000000721', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000819', 1, '10000000-0000-4000-8000-000000000608', '10000000-0000-4000-8000-000000000722', 100.00, true, '2025-01-15'),
  ('10000000-0000-4000-8000-000000000820', 1, '10000000-0000-4000-8000-000000000609', '10000000-0000-4000-8000-000000000723', 100.00, true, '2025-01-15');

-- 9. Ocupaciones vigentes (propietarios residentes y arrendatarios)
INSERT INTO ocupacion_sprint1 (id, proyecto_id, vivienda_id, persona_id, tipo, contrato, responsable_expensas, fecha_inicio) VALUES
  ('10000000-0000-4000-8000-000000000901', 1, '10000000-0000-4000-8000-000000000501', '10000000-0000-4000-8000-000000000701', 'PROPIETARIO', NULL, 'PROPIETARIO', '2026-01-15'),
  ('10000000-0000-4000-8000-000000000902', 1, '10000000-0000-4000-8000-000000000502', '10000000-0000-4000-8000-000000000704', 'ARRENDATARIO', 'Contrato de arrendamiento #2026-014 (12 meses)', 'ARRENDATARIO', '2026-06-01'),
  ('10000000-0000-4000-8000-000000000903', 1, '10000000-0000-4000-8000-000000000505', '10000000-0000-4000-8000-000000000703', 'PROPIETARIO', NULL, 'PROPIETARIO', '2026-02-10'),
  ('10000000-0000-4000-8000-000000000904', 1, '10000000-0000-4000-8000-000000000607', '10000000-0000-4000-8000-000000000708', 'ARRENDATARIO', 'Contrato de arrendamiento #2026-029 (12 meses)', 'PROPIETARIO', '2026-07-01'),
  ('10000000-0000-4000-8000-000000000905', 1, '10000000-0000-4000-8000-000000000503', '10000000-0000-4000-8000-000000000709', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000906', 1, '10000000-0000-4000-8000-000000000504', '10000000-0000-4000-8000-000000000711', 'ARRENDATARIO', 'ARR-2025-CAS004', 'ARRENDATARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000907', 1, '10000000-0000-4000-8000-000000000506', '10000000-0000-4000-8000-000000000712', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000908', 1, '10000000-0000-4000-8000-000000000507', '10000000-0000-4000-8000-000000000713', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000909', 1, '10000000-0000-4000-8000-000000000508', '10000000-0000-4000-8000-000000000724', 'ARRENDATARIO', 'ARR-2025-CAS008', 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000910', 1, '10000000-0000-4000-8000-000000000509', '10000000-0000-4000-8000-000000000705', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000911', 1, '10000000-0000-4000-8000-000000000510', '10000000-0000-4000-8000-000000000715', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000912', 1, '10000000-0000-4000-8000-000000000511', '10000000-0000-4000-8000-000000000716', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000913', 1, '10000000-0000-4000-8000-000000000601', '10000000-0000-4000-8000-000000000706', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000914', 1, '10000000-0000-4000-8000-000000000602', '10000000-0000-4000-8000-000000000717', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000915', 1, '10000000-0000-4000-8000-000000000603', '10000000-0000-4000-8000-000000000718', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000916', 1, '10000000-0000-4000-8000-000000000604', '10000000-0000-4000-8000-000000000719', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000917', 1, '10000000-0000-4000-8000-000000000605', '10000000-0000-4000-8000-000000000720', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000918', 1, '10000000-0000-4000-8000-000000000606', '10000000-0000-4000-8000-000000000721', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01'),
  ('10000000-0000-4000-8000-000000000919', 1, '10000000-0000-4000-8000-000000000608', '10000000-0000-4000-8000-000000000722', 'PROPIETARIO', NULL, 'PROPIETARIO', '2025-02-01');

-- 10. Vehiculos registrados
INSERT INTO vehiculo_sprint1 (id, proyecto_id, vivienda_id, persona_id, placa, marca, color, tipo, fecha_inicio) VALUES
  ('10000000-0000-4000-8000-000000000a01', 1, '10000000-0000-4000-8000-000000000501', '10000000-0000-4000-8000-000000000701', 'PBA-4521', 'Toyota Corolla Cross', 'Gris', 'SUV', '2026-01-20'),
  ('10000000-0000-4000-8000-000000000a02', 1, '10000000-0000-4000-8000-000000000502', '10000000-0000-4000-8000-000000000704', 'PCH-8834', 'Hyundai Tucson', 'Blanco', 'SUV', '2026-06-05'),
  ('10000000-0000-4000-8000-000000000a03', 1, '10000000-0000-4000-8000-000000000607', '10000000-0000-4000-8000-000000000708', 'PDI-1902', 'Kia Rio', 'Azul', 'Automóvil', '2026-07-03');

-- 11. Anexos y asignaciones vigentes
INSERT INTO anexo (codigo, tipo, proyecto_habitacional_id) VALUES
  ('PARQ-001', 'PARQUEADERO', 1),
  ('PARQ-002', 'PARQUEADERO', 1),
  ('PARQ-003', 'PARQUEADERO', 1),
  ('PARQ-004', 'PARQUEADERO', 1),
  ('BOD-001', 'BODEGA', 1),
  ('BOD-002', 'BODEGA', 1);

INSERT INTO asignacion_anexo_sprint1 (id, proyecto_id, vivienda_id, anexo_id, fecha_inicio)
SELECT '10000000-0000-4000-8000-000000000b01', 1, '10000000-0000-4000-8000-000000000601', id, '2026-04-01'
FROM anexo WHERE proyecto_habitacional_id = 1 AND codigo = 'PARQ-001';

INSERT INTO asignacion_anexo_sprint1 (id, proyecto_id, vivienda_id, anexo_id, fecha_inicio)
SELECT '10000000-0000-4000-8000-000000000b02', 1, '10000000-0000-4000-8000-000000000607', id, '2026-05-01'
FROM anexo WHERE proyecto_habitacional_id = 1 AND codigo = 'PARQ-002';

INSERT INTO asignacion_anexo_sprint1 (id, proyecto_id, vivienda_id, anexo_id, fecha_inicio)
SELECT '10000000-0000-4000-8000-000000000b03', 1, '10000000-0000-4000-8000-000000000607', id, '2026-05-01'
FROM anexo WHERE proyecto_habitacional_id = 1 AND codigo = 'BOD-001';

-- 12. Areas comunes limpias en UTF-8
INSERT INTO area_comun (nombre, tipo, proyecto_habitacional_id) VALUES
  ('Casa Club y Salón Comunal', 'SOCIAL', 1),
  ('Piscina y Zona Húmeda', 'RECREATIVA', 1),
  ('Cancha Polideportiva', 'DEPORTIVA', 1),
  ('Área BBQ y Pérgola', 'RECREATIVA', 1);

COMMIT;
