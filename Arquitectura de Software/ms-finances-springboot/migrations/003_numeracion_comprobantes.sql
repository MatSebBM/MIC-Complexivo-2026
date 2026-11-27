-- La secuencia es independiente por conjunto y tipo; no modifica recibos heredados.
CREATE TABLE comprobante_secuencias (
    conjunto_id integer NOT NULL,
    tipo varchar(20) NOT NULL CHECK (tipo IN ('RECIBO','EGRESO','CHEQUE')),
    siguiente bigint NOT NULL CHECK (siguiente > 0),
    PRIMARY KEY (conjunto_id, tipo)
);
