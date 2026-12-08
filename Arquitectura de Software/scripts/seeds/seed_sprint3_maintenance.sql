-- Semilla contextual Sprint 3 (HU-07, HU-08, HU-12) para maintenance_db (Los Pinos, conjunto_id = 1)
BEGIN;

-- Reglas completas para espacios comunes (RF-47)
UPDATE amenities
SET conjunto_id = 1,
    tipo_espacio = 'RESERVABLE',
    dias_permitidos = 'Lunes a Domingo',
    horario_inicio = '08:00',
    horario_fin = '22:00',
    anticipacion_horas = 24,
    requiere_autorizacion = true,
    activo = true
WHERE conjunto_id = 1 OR conjunto_id IS NULL;

INSERT INTO amenities ("Name", "Description", "MaxCapacity", "RequiresDeposit", "DepositAmount", "HourlyRate", "Status", "CreatedAt", conjunto_id, tipo_espacio, dias_permitidos, horario_inicio, horario_fin, anticipacion_horas, requiere_autorizacion, activo)
SELECT 'Cuarto de Bombas y Cisterna', 'Infraestructura crítica de agua potable del conjunto.', 4, false, 0, 0, 'DISPONIBLE', CURRENT_TIMESTAMP, 1, 'INFRAESTRUCTURA', 'Solo personal técnico', '00:00', '23:59', 0, true, true
WHERE NOT EXISTS (SELECT 1 FROM amenities WHERE conjunto_id = 1 AND "Name" = 'Cuarto de Bombas y Cisterna');

-- Categorias de inventario (RF-55)
INSERT INTO categorias_inventario (conjunto_id, codigo, nombre, descripcion, activa) VALUES
  (1, 'ADMIN', 'Oficina de Administración', 'Equipos de cómputo, mobiliario y archivo administrativo', true),
  (1, 'SEDE', 'Casa Club y Sede Social', 'Mesas, sillas, equipos de audio y menaje del salón comunal', true),
  (1, 'BOMBAS', 'Equipos e Infraestructura', 'Bombas de presión, generador, portones eléctricos y cámaras', true),
  (1, 'BODEGA', 'Herramientas y Jardinería', 'Podadoras, escaleras y herramientas de mantenimiento', true)
ON CONFLICT (conjunto_id, codigo) DO NOTHING;

-- Bienes de inventario iniciales (RF-56)
INSERT INTO bienes_inventario (conjunto_id, categoria_id, codigo, descripcion, cantidad, valor_unitario, estado, ubicacion, observacion, activo)
SELECT 1, c.id, v.codigo, v.descripcion, v.cantidad, v.valor, v.estado, v.ubicacion, v.obs, true
FROM (VALUES
  ('SEDE', 'INV-001', 'Mesas plegables de eventos 2.4m', 12, 85.00::numeric, 'BUENO', 'Casa Club / Salón Comunal', 'En uso habitual para eventos'),
  ('SEDE', 'INV-002', 'Sillas plásticas reforzadas', 80, 14.50::numeric, 'BUENO', 'Casa Club / Bodega', 'Verificadas en inventario 2026'),
  ('BOMBAS', 'INV-003', 'Bomba hidroneumática principal 5HP', 2, 1250.00::numeric, 'BUENO', 'Cuarto de Bombas', 'Mantenimiento semestral vigente'),
  ('BOMBAS', 'INV-004', 'Cámaras de videovigilancia IP perimetrales', 16, 140.00::numeric, 'BUENO', 'Garita y perímetro', 'Conectadas a NVR central'),
  ('BODEGA', 'INV-005', 'Podadora a gasolina para áreas verdes', 1, 420.00::numeric, 'REGULAR', 'Bodega de mantenimiento', 'Requiere cambio de cuchillas')
) AS v(cat_cod, codigo, descripcion, cantidad, valor, estado, ubicacion, obs)
JOIN categorias_inventario c ON c.conjunto_id = 1 AND c.codigo = v.cat_cod
ON CONFLICT (conjunto_id, codigo) DO NOTHING;

-- Mantenimiento de ejemplo ligado a bien comun (RF-57)
INSERT INTO mantenimientos_bienes (conjunto_id, bien_id, tipo, fecha, responsable, costo, descripcion, estado, registrado_por)
SELECT 1, b.id, 'PREVENTIVO', DATE '2026-11-18', 'HidroServicios del Valle S.A.', 280.00,
       'Mantenimiento preventivo de bombas hidroneumáticas y cloración de cisterna principal', 'COMPLETADO', 'jordanoguaman'
FROM bienes_inventario b
WHERE b.conjunto_id = 1 AND b.codigo = 'INV-003'
  AND NOT EXISTS (SELECT 1 FROM mantenimientos_bienes WHERE conjunto_id = 1 AND bien_id = b.id AND fecha = DATE '2026-11-18');

-- Sugerencias y quejas de ejemplo (RF-78 a RF-81)
INSERT INTO sugerencias_quejas (conjunto_id, codigo_seguimiento, vivienda_id, vivienda_codigo, usuario_id, autor_nombre, tipo, asunto, descripcion, estado, asignado_a, respuesta, respondido_por, respondido_en)
VALUES
  (1, 'SQ-2026-0001', '10000000-0000-4000-8000-000000000501', 'CAS-001', '7a7c8ac0-34c8-4416-bb55-bf6c61298538', 'Luis Alberto Castro Molina',
   'SUGERENCIA', 'Iluminación LED en sendero de Etapa 1', 'Se sugiere instalar dos reflectores solares junto al parque infantil de Manzana A.',
   'RESPONDIDO', 'ADMINISTRADOR', 'Aprobada la compra en presupuesto de mantenimiento de diciembre; instalación prevista la segunda semana.', 'jordanoguaman', CURRENT_TIMESTAMP),
  (1, 'SQ-2026-0002', '10000000-0000-4000-8000-000000000505', 'CAS-005', '93f244df-1122-4db5-b267-72c6e05abccb', 'Carlos Andrés Mendoza Silva',
   'QUEJA', 'Vehículo estacionado en área verde junto a MZN-002', 'Se reporta estacionamiento recurrente de visitantes fuera de los espacios demarcados.',
   'EN_REVISION', 'DIRECTORIO', NULL, NULL, NULL)
ON CONFLICT (conjunto_id, codigo_seguimiento) DO NOTHING;

COMMIT;
