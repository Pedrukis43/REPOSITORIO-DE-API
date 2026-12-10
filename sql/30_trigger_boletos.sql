-- Trigger 2 del PDF: validar asiento por tramo (sin sobreventa)
CREATE OR REPLACE FUNCTION fn_validar_asiento_por_tramo()
RETURNS TRIGGER AS $$
DECLARE
  v_conflicto INTEGER;
BEGIN
  IF NEW.estado IN ('EMITIDO', 'CONFIRMADO') THEN
    SELECT COUNT(*)
    INTO v_conflicto
    FROM boleto b
    WHERE b.id_corrida = NEW.id_corrida
      AND b.id_asiento = NEW.id_asiento
      AND b.estado IN ('EMITIDO', 'CONFIRMADO')
      AND b.id_boleto <> COALESCE(NEW.id_boleto, -1)
      AND NEW.orden_escala_origen < b.orden_escala_destino
      AND NEW.orden_escala_destino > b.orden_escala_origen;

    IF v_conflicto > 0 THEN
      RAISE EXCEPTION 'El asiento % ya se encuentra ocupado en uno o más tramos solicitados de la corrida %.',
        NEW.id_asiento, NEW.id_corrida;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_before_boleto_traslape
BEFORE INSERT OR UPDATE OF id_corrida, id_asiento, orden_escala_origen, orden_escala_destino, estado
ON boleto
FOR EACH ROW
EXECUTE FUNCTION fn_validar_asiento_por_tramo();