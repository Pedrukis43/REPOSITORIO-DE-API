-- Módulo: rutas y corridas (Pedro)

CREATE TABLE terminal (
    id_terminal INT AUTO_INCREMENT PRIMARY KEY,
    nombre      VARCHAR(100) NOT NULL
);

CREATE TABLE ruta (
    id_ruta INT AUTO_INCREMENT PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL
);

CREATE TABLE escala_ruta (
    id_ruta           INT NOT NULL,
    orden_escala      INT NOT NULL,
    id_terminal       INT NOT NULL,
    distancia_km      DECIMAL(7,2) NOT NULL,
    minutos_estimados INT NOT NULL,
    PRIMARY KEY (id_ruta, orden_escala),
    FOREIGN KEY (id_ruta) REFERENCES ruta (id_ruta),
    FOREIGN KEY (id_terminal) REFERENCES terminal (id_terminal)
);

CREATE TABLE corrida (
    id_corrida              INT AUTO_INCREMENT PRIMARY KEY,
    id_ruta                 INT NOT NULL,
    tipo_servicio           ENUM('ECONOMICO', 'PRIMERA_CLASE', 'EJECUTIVO') NOT NULL,
    estado                  VARCHAR(20) NOT NULL,
    fecha_hora_salida_prog  DATETIME NOT NULL,
    fecha_hora_llegada_prog DATETIME NOT NULL,
    FOREIGN KEY (id_ruta) REFERENCES ruta (id_ruta),
    CHECK (fecha_hora_llegada_prog > fecha_hora_salida_prog)
);

-- Horas programadas contra reales en cada escala de la corrida
CREATE TABLE corrida_escala (
    id_corrida   INT NOT NULL,
    orden_escala INT NOT NULL,
    llegada_prog DATETIME,
    salida_prog  DATETIME,
    llegada_real DATETIME,
    salida_real  DATETIME,
    PRIMARY KEY (id_corrida, orden_escala),
    FOREIGN KEY (id_corrida) REFERENCES corrida (id_corrida)
);
