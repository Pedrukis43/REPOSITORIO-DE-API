-- Adaptación a MySQL del trigger 1 del PDF (el original es PostgreSQL)

DELIMITER $$

CREATE TRIGGER trg_after_cancelar_corrida
AFTER UPDATE ON corrida
FOR EACH ROW
BEGIN
    IF NEW.estado = 'CANCELADA' AND NOT (OLD.estado <=> 'CANCELADA') THEN
        -- 1. Cancelar boletos activos de la corrida (conservando historial)
        UPDATE boleto
        SET estado = 'CANCELADO',
            fecha_cancelacion = CURRENT_TIMESTAMP
        WHERE id_corrida = NEW.id_corrida
          AND estado IN ('EMITIDO', 'CONFIRMADO');

        -- 2. Liberar asignación de conductores de la corrida
        UPDATE asignacion_conductor
        SET estado_asignacion = 'LIBERADO',
            fecha_liberacion = CURRENT_TIMESTAMP
        WHERE id_corrida = NEW.id_corrida
          AND estado_asignacion = 'ASIGNADA';

        -- 3. Liberar asignación de unidad (autobús)
        UPDATE asignacion_unidad
        SET estado_asignacion = 'LIBERADO'
        WHERE id_corrida = NEW.id_corrida
          AND estado_asignacion = 'ASIGNADA';

        -- 4. Liberar cupo/reserva de andén
        UPDATE asignacion_anden
        SET estado_ocupacion = 'CANCELADA'
        WHERE id_corrida = NEW.id_corrida
          AND estado_ocupacion IN ('PROGRAMADA', 'OCUPADA');

        -- 5. Marcar equipaje documentado como pendiente de devolución
        UPDATE equipaje
        SET estado = 'DEVOLUCION_PENDIENTE'
        WHERE id_corrida = NEW.id_corrida
          AND estado = 'DOCUMENTADO';
    END IF;
END$$

DELIMITER ;
