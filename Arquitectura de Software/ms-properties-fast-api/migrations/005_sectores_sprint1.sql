-- Las viviendas previas conservan su ubicación y quedan sin sector hasta revisión.
CREATE TABLE sector_sprint1 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    proyecto_id INTEGER NOT NULL REFERENCES proyecto_habitacional(id) ON DELETE RESTRICT,
    tipo VARCHAR(15) NOT NULL CHECK (tipo IN ('ETAPA','MANZANA','BLOQUE')),
    codigo VARCHAR(50) NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    padre_id UUID,
    UNIQUE (id, proyecto_id),
    UNIQUE (proyecto_id, tipo, codigo),
    FOREIGN KEY (padre_id, proyecto_id) REFERENCES sector_sprint1(id, proyecto_id) ON DELETE RESTRICT,
    CHECK (padre_id IS NULL OR padre_id <> id)
);
ALTER TABLE vivienda_sprint1 ADD COLUMN sector_id UUID;
ALTER TABLE vivienda_sprint1 ADD CONSTRAINT fk_vivienda_sector
    FOREIGN KEY (sector_id, proyecto_id) REFERENCES sector_sprint1(id, proyecto_id) ON DELETE RESTRICT;
CREATE INDEX ix_vivienda_sector ON vivienda_sprint1(proyecto_id, sector_id);
