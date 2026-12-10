const express = require('express');
const db = require('./db');

const router = express.Router();
const ID_MAXIMO = 2147483647;
const ROLES = ['TITULAR', 'RELEVO'];
const FECHA_HORA = /^\d{4}-\d{2}-\d{2} (?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

function enteroPositivo(valor) {
  return Number.isInteger(valor) && valor >= 1 && valor <= ID_MAXIMO;
}

function idCorridaValido(id) {
  return /^\d+$/.test(id) && enteroPositivo(Number(id));
}

function fechaLocal(valor) {
  if (typeof valor !== 'string') return null;
  const fecha = valor.trim().replace('T', ' ');
  if (!FECHA_HORA.test(fecha)) return null;
  return fecha.length === 16 ? fecha + ':00' : fecha;
}

router.post('/:id/asignar-conductor', async (req, res) => {
  if (!idCorridaValido(req.params.id)) {
    return res.status(400).json({ error: 'El ID de la corrida debe ser un entero positivo' });
  }

  const { id_conductor: idConductor, rol } = req.body || {};
  if (!enteroPositivo(idConductor)) {
    return res.status(400).json({ error: 'El ID del conductor debe ser un entero positivo' });
  }
  if (!ROLES.includes(rol)) {
    return res.status(400).json({ error: 'El rol debe ser TITULAR o RELEVO' });
  }

  const { rows: [asignacion] } = await db.query(
    `INSERT INTO asignacion_conductor (id_corrida, id_conductor, rol)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [Number(req.params.id), idConductor, rol]
  );
  res.status(201).json(asignacion);
});

router.post('/:id/asignar-anden', async (req, res) => {
  if (!idCorridaValido(req.params.id)) {
    return res.status(400).json({ error: 'El ID de la corrida debe ser un entero positivo' });
  }

  const { id_anden: idAnden, orden_escala: ordenEscala, hora_inicio_prog, hora_fin_prog } = req.body || {};
  if (!enteroPositivo(idAnden) || !enteroPositivo(ordenEscala)) {
    return res.status(400).json({ error: 'El ID del andén y el número de escala deben ser enteros positivos' });
  }

  const inicio = fechaLocal(hora_inicio_prog);
  const fin = fechaLocal(hora_fin_prog);
  if (!inicio || !fin) {
    return res.status(400).json({ error: 'Indica la fecha y hora local de inicio y fin de la reserva' });
  }
  if (inicio >= fin) {
    return res.status(400).json({ error: 'La hora de fin debe ser posterior a la hora de inicio' });
  }

  const { rows: [asignacion] } = await db.query(
    `INSERT INTO asignacion_anden (id_corrida, orden_escala, id_anden, hora_inicio_prog, hora_fin_prog)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [Number(req.params.id), ordenEscala, idAnden, inicio, fin]
  );
  res.status(201).json(asignacion);
});

router.use((err, _req, res, next) => {
  if (err.code === 'P0002') return res.status(404).json({ error: err.message });
  if (err.code === '23503') {
    return res.status(404).json({ error: 'Uno de los registros de la asignación ya no existe' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ error: 'Ya hay una asignación activa con esos datos' });
  }
  if (err.code === '42P01') {
    return res.status(503).json({ error: 'Primero instala las tablas de conductores y andenes en PostgreSQL' });
  }
  next(err);
});

module.exports = router;
