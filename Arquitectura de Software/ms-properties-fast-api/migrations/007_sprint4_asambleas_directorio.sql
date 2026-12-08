-- Sprint 4 (HU-10 Asambleas y HU-11 Directorio y Administración): RF-64 a RF-77.
-- Reglas clave: RN-04, RN-09, RN-10, RN-11, RN-17 (sin borrado físico).

CREATE TABLE IF NOT EXISTS asamblea (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    tipo varchar(20) NOT NULL CHECK (tipo IN ('ORDINARIA', 'EXTRAORDINARIA')),
    titulo varchar(200) NOT NULL,
    fecha_hora timestamptz NOT NULL,
    lugar varchar(200) NOT NULL,
    modalidad varchar(20) NOT NULL DEFAULT 'PRESENCIAL' CHECK (modalidad IN ('PRESENCIAL', 'VIRTUAL', 'MIXTA')),
    orden_del_dia jsonb NOT NULL DEFAULT '[]'::jsonb,
    estado varchar(30) NOT NULL DEFAULT 'CONVOCADA'
        CHECK (estado IN ('CONVOCADA', 'EN_CURSO', 'SEGUNDA_CONVOCATORIA', 'FINALIZADA', 'CANCELADA')),
    motivo_cambio text,
    quorum_regla_pct numeric(5,2) NOT NULL DEFAULT 50.00,
    forma_voto varchar(15) NOT NULL DEFAULT 'ALICUOTA' CHECK (forma_voto IN ('ALICUOTA', 'PERSONA')),
    convocatoria_enviada_en timestamptz NOT NULL DEFAULT now(),
    recordatorios_enviados integer NOT NULL DEFAULT 0,
    creado_por varchar(150) NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS asamblea_representacion (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    asamblea_id uuid NOT NULL REFERENCES asamblea(id) ON DELETE CASCADE,
    vivienda_id uuid NOT NULL REFERENCES vivienda_sprint1(id) ON DELETE RESTRICT,
    poderdante_nombre varchar(150) NOT NULL,
    representante_identificacion varchar(30) NOT NULL,
    representante_nombre varchar(150) NOT NULL,
    documento_ref varchar(250) NOT NULL,
    fecha_recepcion timestamptz NOT NULL DEFAULT now(),
    activa boolean NOT NULL DEFAULT true
);
-- RF-66: cada persona lleva una sola representación por asamblea
CREATE UNIQUE INDEX IF NOT EXISTS uq_asamblea_representante_unico
    ON asamblea_representacion (asamblea_id, upper(representante_identificacion))
    WHERE activa;
CREATE UNIQUE INDEX IF NOT EXISTS uq_asamblea_vivienda_delegacion
    ON asamblea_representacion (asamblea_id, vivienda_id)
    WHERE activa;

CREATE TABLE IF NOT EXISTS asamblea_asistencia (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    asamblea_id uuid NOT NULL REFERENCES asamblea(id) ON DELETE CASCADE,
    vivienda_id uuid NOT NULL REFERENCES vivienda_sprint1(id) ON DELETE RESTRICT,
    vivienda_codigo varchar(50) NOT NULL,
    asistente_nombre varchar(150) NOT NULL,
    tipo_asistencia varchar(20) NOT NULL CHECK (tipo_asistencia IN ('TITULAR', 'REPRESENTANTE', 'AUSENTE', 'JUSTIFICADO')),
    representacion_id uuid REFERENCES asamblea_representacion(id),
    alicuota_pct numeric(7,4) NOT NULL DEFAULT 0,
    al_dia boolean NOT NULL DEFAULT true,
    justificacion_motivo text,
    hora_registro timestamptz NOT NULL DEFAULT now(),
    UNIQUE (asamblea_id, vivienda_id)
);

CREATE TABLE IF NOT EXISTS asamblea_votacion (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    asamblea_id uuid NOT NULL REFERENCES asamblea(id) ON DELETE CASCADE,
    mocion varchar(300) NOT NULL,
    tipo_votacion varchar(15) NOT NULL DEFAULT 'SIMPLE' CHECK (tipo_votacion IN ('SIMPLE', 'NOMINAL', 'SECRETA')),
    mayoria_requerida_pct numeric(5,2) NOT NULL DEFAULT 50.01,
    estado varchar(15) NOT NULL DEFAULT 'ABIERTA' CHECK (estado IN ('ABIERTA', 'CERRADA')),
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS asamblea_voto (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    votacion_id uuid NOT NULL REFERENCES asamblea_votacion(id) ON DELETE CASCADE,
    vivienda_id uuid NOT NULL REFERENCES vivienda_sprint1(id) ON DELETE RESTRICT,
    vivienda_codigo varchar(50) NOT NULL,
    votante_nombre varchar(150) NOT NULL,
    opcion varchar(15) NOT NULL CHECK (opcion IN ('A_FAVOR', 'EN_CONTRA', 'ABSTENCION')),
    peso numeric(10,4) NOT NULL DEFAULT 1,
    registrado_en timestamptz NOT NULL DEFAULT now(),
    UNIQUE (votacion_id, vivienda_id)
);

CREATE TABLE IF NOT EXISTS asamblea_resolucion (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    asamblea_id uuid NOT NULL REFERENCES asamblea(id) ON DELETE CASCADE,
    numero integer NOT NULL,
    descripcion text NOT NULL,
    responsable varchar(150) NOT NULL,
    fecha_cumplimiento date,
    estado varchar(20) NOT NULL DEFAULT 'VIGENTE' CHECK (estado IN ('VIGENTE', 'CUMPLIDA', 'ANULADA')),
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS asamblea_acta (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    asamblea_id uuid NOT NULL REFERENCES asamblea(id) ON DELETE CASCADE UNIQUE,
    numero_acta varchar(40) NOT NULL,
    resumen text NOT NULL,
    observaciones text,
    estado varchar(30) NOT NULL DEFAULT 'PENDIENTE_APROBACION'
        CHECK (estado IN ('PENDIENTE_APROBACION', 'APROBADA', 'ANULADA')),
    firma_presidente varchar(150),
    firma_presidente_en timestamptz,
    firma_secretario varchar(150),
    firma_secretario_en timestamptz,
    aprobada_en_asamblea_id uuid REFERENCES asamblea(id),
    aprobada_en timestamptz,
    creado_por varchar(150) NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS asamblea_notificacion (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    asamblea_id uuid NOT NULL REFERENCES asamblea(id) ON DELETE CASCADE,
    tipo varchar(30) NOT NULL CHECK (tipo IN ('CONVOCATORIA', 'CAMBIO', 'CANCELACION', 'RECORDATORIO')),
    asunto varchar(250) NOT NULL,
    destinatarios_count integer NOT NULL DEFAULT 0,
    detalle text,
    enviado_por varchar(150) NOT NULL,
    enviado_en timestamptz NOT NULL DEFAULT now()
);

-- ==================== HU-11: Directorio y Administración ====================

CREATE TABLE IF NOT EXISTS directorio_periodo (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    anio integer NOT NULL CHECK (anio BETWEEN 2000 AND 2200),
    fecha_inicio date NOT NULL,
    fecha_fin date NOT NULL,
    estado varchar(20) NOT NULL DEFAULT 'VIGENTE' CHECK (estado IN ('VIGENTE', 'FINALIZADO')),
    acta_eleccion varchar(200),
    observaciones text,
    creado_por varchar(150) NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT now(),
    CHECK (fecha_fin > fecha_inicio)
);

CREATE TABLE IF NOT EXISTS directorio_miembro (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    periodo_id uuid NOT NULL REFERENCES directorio_periodo(id) ON DELETE CASCADE,
    persona_id uuid NOT NULL REFERENCES persona_conjunto(id) ON DELETE RESTRICT,
    vivienda_id uuid NOT NULL REFERENCES vivienda_sprint1(id) ON DELETE RESTRICT,
    cargo varchar(100) NOT NULL,
    tipo_asignacion varchar(15) NOT NULL DEFAULT 'ELECCION' CHECK (tipo_asignacion IN ('ELECCION', 'TURNO')),
    estado varchar(20) NOT NULL DEFAULT 'ACTIVO'
        CHECK (estado IN ('ACTIVO', 'SUSPENDIDO', 'RENUNCIA', 'REEMPLAZADO', 'FINALIZADO')),
    fecha_inicio date NOT NULL,
    fecha_fin date,
    motivo_cambio text,
    reemplaza_a_id uuid REFERENCES directorio_miembro(id),
    registrado_por varchar(150) NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS directorio_sesion (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    periodo_id uuid NOT NULL REFERENCES directorio_periodo(id) ON DELETE CASCADE,
    tipo varchar(20) NOT NULL CHECK (tipo IN ('ORDINARIA', 'EXTRAORDINARIA')),
    fecha_hora timestamptz NOT NULL,
    lugar varchar(200) NOT NULL,
    convocatoria text NOT NULL,
    asistentes jsonb NOT NULL DEFAULT '[]'::jsonb,
    resoluciones jsonb NOT NULL DEFAULT '[]'::jsonb,
    estado varchar(20) NOT NULL DEFAULT 'REALIZADA' CHECK (estado IN ('CONVOCADA', 'REALIZADA', 'CANCELADA')),
    creado_por varchar(150) NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS administrador_conjunto (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id integer NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    persona_nombre varchar(150) NOT NULL,
    identificacion varchar(30) NOT NULL,
    correo varchar(150) NOT NULL,
    telefono varchar(30) NOT NULL,
    es_reemplazo_temporal boolean NOT NULL DEFAULT false,
    reemplaza_a_id uuid REFERENCES administrador_conjunto(id),
    fecha_inicio date NOT NULL,
    fecha_fin date,
    estado varchar(20) NOT NULL DEFAULT 'VIGENTE' CHECK (estado IN ('VIGENTE', 'FINALIZADO', 'SUSPENDIDO')),
    motivo_fin text,
    registrado_por varchar(150) NOT NULL,
    creado_en timestamptz NOT NULL DEFAULT now()
);
-- RF-75: solo existe un Administrador titular vigente por conjunto
CREATE UNIQUE INDEX IF NOT EXISTS uq_admin_titular_vigente
    ON administrador_conjunto (proyecto_id)
    WHERE estado = 'VIGENTE' AND NOT es_reemplazo_temporal;

CREATE INDEX IF NOT EXISTS ix_asamblea_proyecto ON asamblea(proyecto_id, fecha_hora DESC);
CREATE INDEX IF NOT EXISTS ix_directorio_periodo_proy ON directorio_periodo(proyecto_id, anio DESC);
CREATE INDEX IF NOT EXISTS ix_directorio_miembro_periodo ON directorio_miembro(periodo_id, estado);
