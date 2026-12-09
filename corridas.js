const express = require('express');
const db = require('./db');

const router = express.Router();
const SERVICIOS = ['ECONOMICO', 'PRIMERA_CLASE', 'EJECUTIVO'];
const FECHA_HORA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/;
const ID_MINIMO = -2147483648;
const ID_MAXIMO = 2147483647;

// POST /api/corridas
router.post('/', async (req, res) => {
  const { id_ruta, tipo_servicio, fecha_hora_salida_prog: salida } = req.body || {};
  if (!Number.isInteger(id_ruta) || !SERVICIOS.includes(tipo_servicio) ||
      typeof salida !== 'string' || !FECHA_HORA.test(salida)) {
    return res.status(400).json({
      error: `Se requiere id_ruta (entero), tipo_servicio (${SERVICIOS.join(', ')}) y fecha_hora_salida_prog (AAAA-MM-DD HH:MM)`,
    });
  }

  const rutaInvalida = `La ruta ${id_ruta} no existe o tiene menos de 2 escalas`;
  if (id_ruta < ID_MINIMO || id_ruta > ID_MAXIMO) {
    return res.status(400).json({ error: rutaInvalida });
  }

  const con = await db.connect();
  let transaccionActiva = false;
  let errorRollback;
  try {
    const { rows: escalas } = await con.query(
      'SELECT orden_escala, minutos_estimados FROM escala_ruta WHERE id_ruta = $1 ORDER BY orden_escala',
      [id_ruta]
    );
    if (escalas.length < 2) {
      return res.status(400).json({ error: rutaInvalida });
    }
    const [hora, minuto, segundo = 0] = salida.slice(11).split(':').map(Number);
    if (hora >= 24 || minuto >= 60 || segundo >= 60) {
      return res.status(400).json({ error: 'Fecha u hora no válida' });
    }

    // minutos_estimados = minutos desde la escala anterior (la primera no suma)
    let minutos = 0;
    const acumulados = escalas.map((e, i) => (minutos += i === 0 ? 0 : e.minutos_estimados));

    await con.query('BEGIN');
    transaccionActiva = true;
    const { rows: [corrida] } = await con.query(
      `INSERT INTO corrida (id_ruta, tipo_servicio, estado, fecha_hora_salida_prog, fecha_hora_llegada_prog)
       VALUES ($1, $2, 'PROGRAMADA', $3::timestamp, $3::timestamp + $4::integer * INTERVAL '1 minute')
       RETURNING *`,
      [id_ruta, tipo_servicio, salida, minutos]
    );
    for (const [i, e] of escalas.entries()) {
      // Sin tiempo de espera: en las escalas intermedias llega y sale a la misma hora
      const llegada = i === 0 ? null : acumulados[i];
      const sale = i === escalas.length - 1 ? null : acumulados[i];
      await con.query(
        `INSERT INTO corrida_escala (id_corrida, orden_escala, llegada_prog, salida_prog)
         VALUES ($1, $2, $3::timestamp + $4::integer * INTERVAL '1 minute',
                         $3::timestamp + $5::integer * INTERVAL '1 minute')`,
        [corrida.id_corrida, e.orden_escala, salida, llegada, sale]
      );
    }
    const escalasProgramadas = await buscarEscalas(con, corrida.id_corrida);
    await con.query('COMMIT');
    transaccionActiva = false;
    res.status(201).json({ ...corrida, escalas: escalasProgramadas });
  } catch (err) {
    if (transaccionActiva) {
      await con.query('ROLLBACK').catch((error) => { errorRollback = error; });
    }
    throw err;
  } finally {
    con.release(errorRollback);
  }
});

// PATCH /api/corridas/:id/cancelar  (el trigger libera lo demás)
router.patch('/:id/cancelar', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'El id debe ser un entero' });
  const corridaInexistente = `La corrida ${id} no existe`;
  if (id < ID_MINIMO || id > ID_MAXIMO) {
    return res.status(404).json({ error: corridaInexistente });
  }

  const { rows: [corrida] } = await db.query(
    `UPDATE corrida SET estado = 'CANCELADA'
     WHERE id_corrida = $1 AND estado <> 'CANCELADA'
     RETURNING *`,
    [id]
  );
  if (!corrida) {
    const { rowCount } = await db.query('SELECT 1 FROM corrida WHERE id_corrida = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ error: corridaInexistente });
    return res.status(409).json({ error: `La corrida ${id} ya estaba cancelada` });
  }

  res.json({ ...corrida, escalas: await buscarEscalas(db, id) });
});

async function buscarEscalas(con, id) {
  const { rows } = await con.query(
    'SELECT orden_escala, llegada_prog, salida_prog FROM corrida_escala WHERE id_corrida = $1 ORDER BY orden_escala',
    [id]
  );
  return rows;
}

module.exports = router;
