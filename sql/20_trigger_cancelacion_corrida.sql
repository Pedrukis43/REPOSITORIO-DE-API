-- Cancela los boletos, libera las asignaciones y deja el equipaje para devolución.

CREATE FUNCTION fn_al_cancelar_corrida()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    -- Aplica cada cambio cuando la tabla del módulo ya está integrada.
    IF to_regclass('boleto') IS NOT NULL THEN
        UPDATE boleto
        SET estado = 'CANCELADO',
            fecha_cancelacion = CURRENT_TIMESTAMP
        WHERE id_corrida = NEW.id_corrida
            AND estado IN ('EMITIDO', 'CONFIRMADO');
    END IF;

    IF to_regclass('asignacion_conductor') IS NOT NULL THEN
        UPDATE asignacion_conductor
        SET estado_asignacion = 'LIBERADO',
            fecha_liberacion = CURRENT_TIMESTAMP
        WHERE id_corrida = NEW.id_corrida
            AND estado_asignacion = 'ASIGNADA';
    END IF;

    IF to_regclass('asignacion_unidad') IS NOT NULL THEN
        UPDATE asignacion_unidad
        SET estado_asignacion = 'LIBERADO'
        WHERE id_corrida = NEW.id_corrida
            AND estado_asignacion = 'ASIGNADA';
    END IF;

    IF to_regclass('asignacion_anden') IS NOT NULL THEN
        UPDATE asignacion_anden
        SET estado_ocupacion = 'CANCELADA'
        WHERE id_corrida = NEW.id_corrida
            AND estado_ocupacion IN ('PROGRAMADA', 'OCUPADA');
    END IF;

    IF to_regclass('equipaje') IS NOT NULL THEN
        UPDATE equipaje
        SET estado = 'DEVOLUCION_PENDIENTE'
        WHERE id_corrida = NEW.id_corrida
            AND estado = 'DOCUMENTADO';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_after_cancelar_corrida
AFTER UPDATE ON corrida
FOR EACH ROW
WHEN (OLD.estado IS DISTINCT FROM 'CANCELADA' AND NEW.estado = 'CANCELADA')
EXECUTE FUNCTION fn_al_cancelar_corrida();
