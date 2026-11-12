-- Sistema de Gestion de Conjuntos - MER Sprint 1 (HU-01, HU-02, HU-13)
-- PowerDesigner: File > Reverse Engineer > Database > Using script files

CREATE TABLE proyecto_habitacional (
   id                    INTEGER        NOT NULL,
   nombre                VARCHAR(150)   NOT NULL,
   tipo_proyecto         VARCHAR(30)    NOT NULL,
   tipo_desarrollo       VARCHAR(12)    NOT NULL,
   regimen_propiedad     VARCHAR(50)    NOT NULL,
   PRIMARY KEY (id)
);

CREATE TABLE etapa (
   id                    INTEGER        NOT NULL,
   proyecto_id           INTEGER        NOT NULL,
   codigo                VARCHAR(20)    NOT NULL,
   nombre                VARCHAR(100)   NOT NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (proyecto_id) REFERENCES proyecto_habitacional (id)
);

CREATE TABLE manzana (
   id                    INTEGER        NOT NULL,
   proyecto_id           INTEGER        NOT NULL,
   etapa_id              INTEGER        NULL,
   codigo                VARCHAR(20)    NOT NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (proyecto_id) REFERENCES proyecto_habitacional (id),
   FOREIGN KEY (etapa_id) REFERENCES etapa (id)
);

CREATE TABLE bloque_torre (
   id                    INTEGER        NOT NULL,
   proyecto_id           INTEGER        NOT NULL,
   etapa_id              INTEGER        NULL,
   manzana_id            INTEGER        NULL,
   codigo                VARCHAR(20)    NOT NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (proyecto_id) REFERENCES proyecto_habitacional (id),
   FOREIGN KEY (etapa_id) REFERENCES etapa (id),
   FOREIGN KEY (manzana_id) REFERENCES manzana (id)
);

CREATE TABLE piso_nivel (
   id                    INTEGER        NOT NULL,
   bloque_id             INTEGER        NOT NULL,
   numero_nivel          INTEGER        NOT NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (bloque_id) REFERENCES bloque_torre (id)
);

CREATE TABLE unidad_inmobiliaria (
   id                    INTEGER        NOT NULL,
   proyecto_id           INTEGER        NOT NULL,
   etapa_id              INTEGER        NULL,
   manzana_id            INTEGER        NULL,
   piso_id               INTEGER        NULL,
   codigo                VARCHAR(20)    NOT NULL,
   tipo_unidad           VARCHAR(15)    NOT NULL,
   area_m2               DECIMAL(10,2)  NOT NULL,
   alicuota_pct          DECIMAL(7,4)   NOT NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (proyecto_id) REFERENCES proyecto_habitacional (id),
   FOREIGN KEY (etapa_id) REFERENCES etapa (id),
   FOREIGN KEY (manzana_id) REFERENCES manzana (id),
   FOREIGN KEY (piso_id) REFERENCES piso_nivel (id)
);

CREATE TABLE persona (
   id                    INTEGER        NOT NULL,
   identificacion        VARCHAR(13)    NOT NULL,
   nombres               VARCHAR(150)   NOT NULL,
   correo                VARCHAR(120)   NOT NULL,
   PRIMARY KEY (id),
   UNIQUE (identificacion)
);

CREATE TABLE titularidad (
   id                    INTEGER        NOT NULL,
   persona_id            INTEGER        NOT NULL,
   unidad_id             INTEGER        NOT NULL,
   porcentaje            DECIMAL(5,2)   NOT NULL,
   fecha_inicio          DATE           NOT NULL,
   fecha_fin             DATE           NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (persona_id) REFERENCES persona (id),
   FOREIGN KEY (unidad_id) REFERENCES unidad_inmobiliaria (id)
);

CREATE TABLE ocupacion (
   id                    INTEGER        NOT NULL,
   persona_id            INTEGER        NOT NULL,
   unidad_id             INTEGER        NOT NULL,
   tipo_ocupacion        VARCHAR(15)    NOT NULL,
   fecha_inicio          DATE           NOT NULL,
   fecha_fin             DATE           NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (persona_id) REFERENCES persona (id),
   FOREIGN KEY (unidad_id) REFERENCES unidad_inmobiliaria (id)
);

CREATE TABLE anexo (
   id                    INTEGER        NOT NULL,
   proyecto_id           INTEGER        NOT NULL,
   codigo                VARCHAR(20)    NOT NULL,
   tipo                  VARCHAR(15)    NOT NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (proyecto_id) REFERENCES proyecto_habitacional (id)
);

CREATE TABLE asignacion_anexo (
   id                    INTEGER        NOT NULL,
   anexo_id              INTEGER        NOT NULL,
   unidad_id             INTEGER        NOT NULL,
   inicio                DATE           NOT NULL,
   fin                   DATE           NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (anexo_id) REFERENCES anexo (id),
   FOREIGN KEY (unidad_id) REFERENCES unidad_inmobiliaria (id)
);

CREATE TABLE area_comun (
   id                    INTEGER        NOT NULL,
   proyecto_id           INTEGER        NOT NULL,
   nombre                VARCHAR(100)   NOT NULL,
   tipo                  VARCHAR(30)    NOT NULL,
   PRIMARY KEY (id),
   FOREIGN KEY (proyecto_id) REFERENCES proyecto_habitacional (id)
);
