-- Tabla de boletos (debe ejecutarse antes de 90_equipaje.sql)
CREATE TABLE IF NOT EXISTS boleto (
  id_boleto            SERIAL PRIMARY KEY,
  id_corrida           INTEGER      NOT NULL REFERENCES corrida (id_corrida),
  nombre_pasajero      VARCHAR(120) NOT NULL,
  id_asiento           INTEGER      NOT NULL CHECK (id_asiento > 0),
  orden_escala_origen  INTEGER      NOT NULL,
  orden_escala_destino INTEGER      NOT NULL,
  estado               VARCHAR(20)  NOT NULL DEFAULT 'EMITIDO'
                       CHECK (estado IN ('EMITIDO', 'CONFIRMADO', 'CANCELADO')),
  fecha_compra         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_cancelacion    TIMESTAMP,
  CHECK (orden_escala_origen < orden_escala_destino)
);

CREATE INDEX IF NOT EXISTS idx_boleto_corrida_asiento
  ON boleto (id_corrida, id_asiento, estado);