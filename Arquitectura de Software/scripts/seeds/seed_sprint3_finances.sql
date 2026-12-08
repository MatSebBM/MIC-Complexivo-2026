-- Semilla contextual Sprint 3 (HU-09: Multas y Sanciones) para finances_db (Los Pinos, conjunto_id = 1)
BEGIN;

-- Rubros adicionales del SRS Tabla 19 necesarios para Sprint 3/4
INSERT INTO rubros (conjunto_id, codigo, nombre, tipo, base_reglamentaria, activo) VALUES
  (1, 'ING-05', 'Multas por Infracciones Reglamentarias', 'INGRESO', 'LP Art. 14 / Art. 27', true),
  (1, 'ING-06', 'Multa por Inasistencia a Asamblea', 'INGRESO', 'LP Funcional Art. 10', true),
  (1, 'ING-07', 'Alquiler de Espacios Comunales', 'INGRESO', 'LP Funcional Art. 18', true),
  (1, 'ING-08', 'Cobro por Daños a Bienes Comunes', 'INGRESO', 'LP Art. 18 (RN-05)', true)
ON CONFLICT (conjunto_id, codigo) DO NOTHING;

-- Catalogo reglamentario de multas (RF-59)
INSERT INTO catalogo_multas (conjunto_id, codigo, nombre, articulo_reglamento, tipo_calculo, valor, requiere_amonestacion, activo) VALUES
  (1, 'MUL-ASAM', 'Inasistencia injustificada a Asamblea General', 'LP Funcional Art. 10', 'NUMERO_EXPENSAS', 1.00, false, true),
  (1, 'MUL-MASC', 'Mascotas sin correa o sin recolección de desechos', 'LP Art. 27 lit. b', 'VALOR_FIJO', 50.00, true, true),
  (1, 'MUL-BASU', 'Basura depositada fuera de horario autorizado', 'LP Art. 27 lit. d', 'VALOR_FIJO', 35.00, true, true),
  (1, 'MUL-RUID', 'Ruido excesivo o fiesta no autorizada en horario nocturno', 'LP Art. 14 lit. f', 'VALOR_FIJO', 80.00, false, true),
  (1, 'MUL-PARQ', 'Uso indebido de parqueadero de visitas o ajeno', 'LP Art. 10 lit. o-q', 'PORCENTAJE_ALICUOTA', 50.00, true, true)
ON CONFLICT (conjunto_id, codigo) DO NOTHING;

COMMIT;
