-- Catálogos de prueba de RutaMaya.

BEGIN;

INSERT INTO terminal (nombre)
SELECT datos.nombre
FROM (VALUES
  (1, 'Mérida'),
  (2, 'Valladolid'),
  (3, 'Cancún'),
  (4, 'Playa del Carmen')
) AS datos (orden, nombre)
WHERE NOT EXISTS (SELECT 1 FROM terminal t WHERE t.nombre = datos.nombre)
ORDER BY datos.orden;

-- En una base nueva, la ruta 1 es la de cuatro escalas.
INSERT INTO ruta (nombre)
SELECT datos.nombre
FROM (VALUES
  (1, 'Mérida - Playa del Carmen'),
  (2, 'Mérida - Cancún')
) AS datos (orden, nombre)
WHERE NOT EXISTS (SELECT 1 FROM ruta r WHERE r.nombre = datos.nombre)
ORDER BY datos.orden;

-- Los minutos se cuentan desde la escala anterior.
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
JOIN (SELECT nombre, MIN(id_ruta) AS id_ruta FROM ruta GROUP BY nombre) AS r ON r.nombre = v.ruta
JOIN (SELECT nombre, MIN(id_terminal) AS id_terminal FROM terminal GROUP BY nombre) AS t ON t.nombre = v.terminal
ON CONFLICT (id_ruta, orden_escala) DO NOTHING;

INSERT INTO autobus (numero_economico, placas, capacidad, tipo_servicio, tipo_licencia_requerida) VALUES
  ('RM-01', 'DEMO-001', 44, 'ECONOMICO', 'A'),
  ('RM-02', 'DEMO-002', 40, 'PRIMERA_CLASE', 'A'),
  ('RM-03', 'DEMO-003', 32, 'EJECUTIVO', 'B')
ON CONFLICT DO NOTHING;

-- Los nombres y números de licencia del catálogo son de prueba.
WITH datos (orden, nombre, apellidos, numero_licencia, tipo_licencia, vigencia_fin) AS (VALUES
  (1, 'Elena',  'Cruz',  'DEMO-FED-01', 'A', DATE '2035-12-31'),
  (2, 'Martín', 'Pech',  'DEMO-FED-02', 'A', DATE '2035-12-31'),
  (3, 'Lucía',  'Canul', 'DEMO-FED-03', 'B', DATE '2035-12-31'),
  (4, 'Diego',  'May',   'DEMO-FED-04', 'A', DATE '2025-12-31')
), nuevos AS (
  INSERT INTO conductor (nombre, apellidos)
  SELECT d.nombre, d.apellidos
  FROM datos d
  WHERE NOT EXISTS (SELECT 1 FROM licencia l WHERE l.numero_licencia = d.numero_licencia)
  ORDER BY d.orden
  RETURNING id_conductor, nombre, apellidos
)
INSERT INTO licencia (id_conductor, numero_licencia, tipo_licencia, federal, vigencia_inicio, vigencia_fin)
SELECT n.id_conductor, d.numero_licencia, d.tipo_licencia, TRUE, DATE '2024-01-01', d.vigencia_fin
FROM nuevos n
JOIN datos d USING (nombre, apellidos);

INSERT INTO anden (id_terminal, numero, tipo_operacion, cupo_maximo)
SELECT t.id_terminal, datos.numero, datos.tipo, datos.cupo
FROM (VALUES
  (1, 'Mérida',           'M1', 'ABORDAJE', 1),
  (2, 'Mérida',           'M2', 'ABORDAJE', 2),
  (3, 'Valladolid',       'V1', 'PASO',     1),
  (4, 'Cancún',           'C1', 'PASO',     2),
  (5, 'Cancún',           'C2', 'DESCENSO', 1),
  (6, 'Playa del Carmen', 'P1', 'DESCENSO', 1)
) AS datos (orden, terminal, numero, tipo, cupo)
JOIN (SELECT nombre, MIN(id_terminal) AS id_terminal FROM terminal GROUP BY nombre) AS t ON t.nombre = datos.terminal
ORDER BY datos.orden
ON CONFLICT (id_terminal, numero) DO NOTHING;

COMMIT;
