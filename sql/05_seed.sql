-- Datos iniciales: terminales, rutas y sus escalas.
-- Los IDs los asigna la columna IDENTITY (la ruta 1 queda como id_ruta = 1).

INSERT INTO terminal (nombre) VALUES
  ('Mérida'),
  ('Valladolid'),
  ('Cancún'),
  ('Playa del Carmen');

INSERT INTO ruta (nombre) VALUES
  ('Mérida - Playa del Carmen'),   -- id_ruta 1 (4 escalas)
  ('Mérida - Cancún');             -- id_ruta 2 (3 escalas)

-- minutos_estimados = minutos desde la escala anterior (la primera es 0)
INSERT INTO escala_ruta (id_ruta, orden_escala, id_terminal, distancia_km, minutos_estimados)
SELECT r.id_ruta, v.orden_escala, t.id_terminal, v.distancia_km, v.minutos_estimados
FROM (VALUES
  ('Mérida - Playa del Carmen', 1, 'Mérida',           0.00,   0),
  ('Mérida - Playa del Carmen', 2, 'Valladolid',     160.00, 150),
  ('Mérida - Playa del Carmen', 3, 'Cancún',         160.00, 120),
  ('Mérida - Playa del Carmen', 4, 'Playa del Carmen', 65.00,  60),
  ('Mérida - Cancún',           1, 'Mérida',           0.00,   0),
  ('Mérida - Cancún',           2, 'Valladolid',     160.00, 150),
  ('Mérida - Cancún',           3, 'Cancún',         160.00, 120)
) AS v (ruta, orden_escala, terminal, distancia_km, minutos_estimados)
JOIN ruta     AS r ON r.nombre = v.ruta
JOIN terminal AS t ON t.nombre = v.terminal;