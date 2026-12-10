-- Valida la licencia y agenda del conductor.
CREATE FUNCTION fn_validar_asignacion_conductor()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    viaje corrida%ROWTYPE;
    conductor_activo BOOLEAN;
    tipo_licencia_requerido VARCHAR(10);
    id_anterior INTEGER;
    hay_traslape BOOLEAN;
    falta_descanso BOOLEAN;
BEGIN
    IF NEW.estado_asignacion <> 'ASIGNADA' THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        id_anterior := OLD.id_asignacion_conductor;
    END IF;

    -- Bloquea primero la corrida, como al cancelarla.
    SELECT * INTO viaje
    FROM corrida
    WHERE id_corrida = NEW.id_corrida
    FOR NO KEY UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La corrida % no existe', NEW.id_corrida USING ERRCODE = 'P0002';
    END IF;
    IF viaje.estado = 'CANCELADA' THEN
        RAISE EXCEPTION 'La corrida % está cancelada', NEW.id_corrida;
    END IF;

    -- Serializa las asignaciones del mismo conductor.
    SELECT activo INTO conductor_activo
    FROM conductor
    WHERE id_conductor = NEW.id_conductor
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El conductor % no existe', NEW.id_conductor USING ERRCODE = 'P0002';
    END IF;
    IF NOT conductor_activo THEN
        RAISE EXCEPTION 'El conductor % está inactivo', NEW.id_conductor;
    END IF;

    SELECT a.tipo_licencia_requerida INTO tipo_licencia_requerido
    FROM asignacion_unidad AS u
    JOIN autobus AS a ON a.id_autobus = u.id_autobus
    WHERE u.id_corrida = NEW.id_corrida AND u.estado_asignacion = 'ASIGNADA';

    IF NOT EXISTS (
        SELECT 1
        FROM licencia AS l
        WHERE l.id_conductor = NEW.id_conductor
            AND l.federal
            AND l.vigencia_inicio <= viaje.fecha_hora_salida_prog::DATE
            AND l.vigencia_fin >= viaje.fecha_hora_llegada_prog::DATE
            AND (tipo_licencia_requerido IS NULL OR l.tipo_licencia = tipo_licencia_requerido)
    ) THEN
        RAISE EXCEPTION 'El conductor % no tiene una licencia federal vigente y compatible para toda la corrida',
            NEW.id_conductor;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM asignacion_conductor AS a
        WHERE a.id_corrida = NEW.id_corrida
            AND a.estado_asignacion = 'ASIGNADA'
            AND a.id_asignacion_conductor IS DISTINCT FROM id_anterior
            AND (a.rol = NEW.rol OR a.id_conductor = NEW.id_conductor)
    ) THEN
        RAISE EXCEPTION 'La corrida % ya tiene ese conductor o ese rol asignado', NEW.id_corrida;
    END IF;

    SELECT
        BOOL_OR(c.fecha_hora_salida_prog < viaje.fecha_hora_llegada_prog
            AND c.fecha_hora_llegada_prog > viaje.fecha_hora_salida_prog),
        BOOL_OR(c.fecha_hora_salida_prog < viaje.fecha_hora_llegada_prog + INTERVAL '8 hours'
            AND c.fecha_hora_llegada_prog + INTERVAL '8 hours' > viaje.fecha_hora_salida_prog)
    INTO hay_traslape, falta_descanso
    FROM asignacion_conductor AS a
    JOIN corrida AS c ON c.id_corrida = a.id_corrida
    WHERE a.id_conductor = NEW.id_conductor
        AND a.estado_asignacion = 'ASIGNADA'
        AND a.id_asignacion_conductor IS DISTINCT FROM id_anterior
        AND c.estado <> 'CANCELADA';

    IF hay_traslape THEN
        RAISE EXCEPTION 'El conductor % ya tiene una corrida asignada en ese horario', NEW.id_conductor;
    END IF;
    IF falta_descanso THEN
        RAISE EXCEPTION 'El conductor % necesita al menos 8 horas de descanso entre corridas', NEW.id_conductor;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_before_asignar_conductor
BEFORE INSERT OR UPDATE OF id_corrida, id_conductor, rol, estado_asignacion ON asignacion_conductor
FOR EACH ROW
EXECUTE FUNCTION fn_validar_asignacion_conductor();

-- Valida que el andén pertenezca a la escala y tenga cupo simultáneo.
CREATE FUNCTION fn_validar_asignacion_anden()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    viaje corrida%ROWTYPE;
    terminal_escala INTEGER;
    terminal_anden INTEGER;
    cupo INTEGER;
    id_anterior INTEGER;
BEGIN
    IF NEW.estado_ocupacion NOT IN ('PROGRAMADA', 'OCUPADA') THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        id_anterior := OLD.id_asignacion_anden;
    END IF;

    SELECT * INTO viaje
    FROM corrida
    WHERE id_corrida = NEW.id_corrida
    FOR NO KEY UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La corrida % no existe', NEW.id_corrida USING ERRCODE = 'P0002';
    END IF;
    IF viaje.estado = 'CANCELADA' THEN
        RAISE EXCEPTION 'La corrida % está cancelada', NEW.id_corrida;
    END IF;

    SELECT r.id_terminal INTO terminal_escala
    FROM corrida_escala AS e
    JOIN escala_ruta AS r ON r.id_ruta = viaje.id_ruta AND r.orden_escala = e.orden_escala
    WHERE e.id_corrida = NEW.id_corrida AND e.orden_escala = NEW.orden_escala;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La escala % no existe en la corrida %', NEW.orden_escala, NEW.id_corrida
            USING ERRCODE = 'P0002';
    END IF;

    -- Serializa las reservas del mismo andén.
    SELECT id_terminal, cupo_maximo INTO terminal_anden, cupo
    FROM anden
    WHERE id_anden = NEW.id_anden
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El andén % no existe', NEW.id_anden USING ERRCODE = 'P0002';
    END IF;
    IF terminal_escala <> terminal_anden THEN
        RAISE EXCEPTION 'El andén % no pertenece a la terminal de esa escala', NEW.id_anden;
    END IF;

    -- La ocupación solo aumenta al iniciar una reserva. Los finales no ocupan cupo.
    IF EXISTS (
        WITH solapadas AS (
            SELECT a.hora_inicio_prog, a.hora_fin_prog
            FROM asignacion_anden AS a
            WHERE a.id_anden = NEW.id_anden
                AND a.estado_ocupacion IN ('PROGRAMADA', 'OCUPADA')
                AND a.id_asignacion_anden IS DISTINCT FROM id_anterior
                AND a.hora_inicio_prog < NEW.hora_fin_prog
                AND a.hora_fin_prog > NEW.hora_inicio_prog
        ), instantes AS (
            SELECT NEW.hora_inicio_prog AS hora
            UNION
            SELECT hora_inicio_prog FROM solapadas WHERE hora_inicio_prog > NEW.hora_inicio_prog
        )
        SELECT 1
        FROM instantes AS i
        JOIN solapadas AS s ON s.hora_inicio_prog <= i.hora AND i.hora < s.hora_fin_prog
        GROUP BY i.hora
        HAVING COUNT(*) >= cupo
    ) THEN
        RAISE EXCEPTION 'El andén % ya alcanzó su cupo de % en esa ventana', NEW.id_anden, cupo;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_before_asignar_anden
BEFORE INSERT OR UPDATE OF id_corrida, orden_escala, id_anden, hora_inicio_prog, hora_fin_prog, estado_ocupacion
ON asignacion_anden
FOR EACH ROW
EXECUTE FUNCTION fn_validar_asignacion_anden();
