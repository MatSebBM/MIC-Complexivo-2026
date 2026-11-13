CREATE EXTENSION IF NOT EXISTS btree_gist;
-- Modelo incremental de HU-02. Las tablas anteriores quedan intactas hasta
-- que se apruebe un mapeo explícito; las claves compuestas aíslan cada conjunto.
CREATE TABLE vivienda_sprint1 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id INTEGER NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    codigo VARCHAR(50) NOT NULL,
    tipo VARCHAR(15) NOT NULL CHECK (tipo IN ('CASA','DEPARTAMENTO')),
    ubicacion VARCHAR(200) NOT NULL,
    area_m2 NUMERIC(10,2) NOT NULL CHECK (area_m2 > 0),
    alicuota_pct NUMERIC(7,4) NOT NULL CHECK (alicuota_pct >= 0 AND alicuota_pct <= 100),
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_baja TIMESTAMPTZ, motivo_baja TEXT, baja_por UUID,
    UNIQUE (id, proyecto_id), UNIQUE (proyecto_id, codigo),
    CHECK (activa OR (fecha_baja IS NOT NULL AND motivo_baja IS NOT NULL AND baja_por IS NOT NULL))
);
CREATE TABLE persona_conjunto (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id INTEGER NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    identificacion VARCHAR(20) NOT NULL,
    nombres VARCHAR(150) NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    correo VARCHAR(150) NOT NULL,
    usuario_id UUID,
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_baja TIMESTAMPTZ, motivo_baja TEXT, baja_por UUID,
    UNIQUE (id, proyecto_id), UNIQUE (proyecto_id, identificacion), UNIQUE (proyecto_id, usuario_id),
    CHECK (activa OR (fecha_baja IS NOT NULL AND motivo_baja IS NOT NULL AND baja_por IS NOT NULL))
);
CREATE TABLE titularidad_sprint1 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id INTEGER NOT NULL,
    vivienda_id UUID NOT NULL,
    persona_id UUID NOT NULL,
    porcentaje NUMERIC(5,2) NOT NULL CHECK (porcentaje > 0 AND porcentaje <= 100),
    mandatario BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    motivo_fin TEXT, finalizado_por UUID,
    FOREIGN KEY (vivienda_id, proyecto_id) REFERENCES vivienda_sprint1(id, proyecto_id) ON DELETE RESTRICT,
    FOREIGN KEY (persona_id, proyecto_id) REFERENCES persona_conjunto(id, proyecto_id) ON DELETE RESTRICT,
    CHECK (fecha_fin IS NULL OR (fecha_fin >= fecha_inicio AND motivo_fin IS NOT NULL AND finalizado_por IS NOT NULL))
);
CREATE UNIQUE INDEX uq_titularidad_vigente ON titularidad_sprint1(vivienda_id, persona_id) WHERE fecha_fin IS NULL;
CREATE UNIQUE INDEX uq_mandatario_vigente ON titularidad_sprint1(vivienda_id) WHERE fecha_fin IS NULL AND mandatario;
CREATE TABLE ocupacion_sprint1 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id INTEGER NOT NULL,
    vivienda_id UUID NOT NULL,
    persona_id UUID NOT NULL,
    tipo VARCHAR(15) NOT NULL CHECK (tipo IN ('PROPIETARIO','ARRENDATARIO')),
    contrato TEXT,
    responsable_expensas VARCHAR(15) CHECK (responsable_expensas IN ('PROPIETARIO','ARRENDATARIO')),
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    motivo_fin TEXT, finalizado_por UUID,
    FOREIGN KEY (vivienda_id, proyecto_id) REFERENCES vivienda_sprint1(id, proyecto_id) ON DELETE RESTRICT,
    FOREIGN KEY (persona_id, proyecto_id) REFERENCES persona_conjunto(id, proyecto_id) ON DELETE RESTRICT,
    CHECK (tipo <> 'ARRENDATARIO' OR (contrato IS NOT NULL AND responsable_expensas IS NOT NULL)),
    CHECK (fecha_fin IS NULL OR (fecha_fin >= fecha_inicio AND motivo_fin IS NOT NULL AND finalizado_por IS NOT NULL))
);
ALTER TABLE ocupacion_sprint1 ADD CONSTRAINT ex_arriendos_sin_solapamiento
  EXCLUDE USING gist (vivienda_id WITH =, daterange(fecha_inicio, fecha_fin + 1, '[)') WITH &&)
  WHERE (tipo = 'ARRENDATARIO');
ALTER TABLE anexo ADD CONSTRAINT uq_anexo_proyecto UNIQUE (id, proyecto_habitacional_id);
CREATE TABLE asignacion_anexo_sprint1 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id INTEGER NOT NULL, vivienda_id UUID NOT NULL, anexo_id INTEGER NOT NULL,
    fecha_inicio DATE NOT NULL, fecha_fin DATE, motivo_fin TEXT, finalizado_por UUID,
    FOREIGN KEY (vivienda_id, proyecto_id) REFERENCES vivienda_sprint1(id, proyecto_id) ON DELETE RESTRICT,
    FOREIGN KEY (anexo_id, proyecto_id) REFERENCES anexo(id, proyecto_habitacional_id) ON DELETE RESTRICT,
    CHECK (fecha_fin IS NULL OR (fecha_fin >= fecha_inicio AND motivo_fin IS NOT NULL AND finalizado_por IS NOT NULL))
);
CREATE UNIQUE INDEX uq_anexo_vigente ON asignacion_anexo_sprint1(anexo_id) WHERE fecha_fin IS NULL;
CREATE TABLE vehiculo_sprint1 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id INTEGER NOT NULL, vivienda_id UUID NOT NULL, persona_id UUID NOT NULL,
    placa VARCHAR(20) NOT NULL, marca VARCHAR(50) NOT NULL, color VARCHAR(30) NOT NULL, tipo VARCHAR(30) NOT NULL,
    fecha_inicio DATE NOT NULL, fecha_fin DATE, motivo_fin TEXT, finalizado_por UUID,
    FOREIGN KEY (vivienda_id, proyecto_id) REFERENCES vivienda_sprint1(id, proyecto_id) ON DELETE RESTRICT,
    FOREIGN KEY (persona_id, proyecto_id) REFERENCES persona_conjunto(id, proyecto_id) ON DELETE RESTRICT,
    CHECK (fecha_fin IS NULL OR (fecha_fin >= fecha_inicio AND motivo_fin IS NOT NULL AND finalizado_por IS NOT NULL))
);
CREATE UNIQUE INDEX uq_vehiculo_placa_vigente ON vehiculo_sprint1(upper(placa)) WHERE fecha_fin IS NULL;
CREATE TABLE autorizacion_visita_sprint1 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id INTEGER NOT NULL, vivienda_id UUID NOT NULL, placa VARCHAR(20) NOT NULL,
    inicio TIMESTAMPTZ NOT NULL, fin TIMESTAMPTZ NOT NULL, autorizado_por UUID NOT NULL,
    cancelada_en TIMESTAMPTZ, motivo_cancelacion TEXT, cancelado_por UUID,
    FOREIGN KEY (vivienda_id, proyecto_id) REFERENCES vivienda_sprint1(id, proyecto_id) ON DELETE RESTRICT,
    CHECK (fin > inicio),
    CHECK (cancelada_en IS NULL OR (motivo_cancelacion IS NOT NULL AND cancelado_por IS NOT NULL))
);

ALTER TABLE autorizacion_visita_sprint1 ADD CONSTRAINT ex_visitas_sin_solapamiento
  EXCLUDE USING gist (vivienda_id WITH =, tstzrange(inicio, fin, '[)') WITH &&)
  WHERE (cancelada_en IS NULL);
