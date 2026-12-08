const express = require('express');
const db = require('./db');

const router = express.Router();
const SERVICIOS = ['ECONOMICO', 'PRIMERA_CLASE', 'EJECUTIVO'];
const FECHA_HORA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/;

// POST /api/corridas
router.post('/', async (req, res, next) => {
  const { id_ruta, tipo_servicio, fecha_hora_salida_prog: salida } = req.body || {};
  if (!Number.isInteger(id_ruta) || !SERVICIOS.includes(tipo_servicio) || !FECHA_HORA.test(salida)) {
    return res.status(400).json({
      error: `Se requiere id_ruta (entero), tipo_servicio (${SERVICIOS.join(', ')}) y fecha_hora_salida_prog (AAAA-MM-DD HH:MM)`,
    });
  }

  let con;
  try {
    con = await db.getConnection();
    const [escalas] = await con.query(
      'SELECT orden_escala, minutos_estimados FROM escala_ruta WHERE id_ruta = ? ORDER BY orden_escala',
      [id_ruta]
    );
    if (escalas.length < 2) {
      return res.status(400).json({ error: `La ruta ${id_ruta} no existe o tiene menos de 2 escalas` });
    }

    // minutos_estimados = minutos desde la escala anterior (la primera no suma)
    let minutos = 0;
    const acumulados = escalas.map((e, i) => (minutos += i === 0 ? 0 : e.minutos_estimados));

    await con.beginTransaction();
    const [alta] = await con.query(
      `INSERT INTO corrida (id_ruta, tipo_servicio, estado, fecha_hora_salida_prog, fecha_hora_llegada_prog)
       VALUES (?, ?, 'PROGRAMADA', ?, DATE_ADD(?, INTERVAL ? MINUTE))`,
      [id_ruta, tipo_servicio, salida, salida, minutos]
    );
    for (const [i, e] of escalas.entries()) {
      // Sin tiempo de espera: en las escalas intermedias llega y sale a la misma hora
      const llegada = i === 0 ? null : acumulados[i];
      const sale = i === escalas.length - 1 ? null : acumulados[i];
      await con.query(
        `INSERT INTO corrida_escala (id_corrida, orden_escala, llegada_prog, salida_prog)
         VALUES (?, ?, DATE_ADD(?, INTERVAL ? MINUTE), DATE_ADD(?, INTERVAL ? MINUTE))`,
        [alta.insertId, e.orden_escala, salida, llegada, salida, sale]
      );
    }
    await con.commit();

    res.status(201).json(await buscarCorrida(con, alta.insertId));
  } catch (err) {
    if (con) await con.rollback();
    next(err);
  } finally {
    if (con) con.release();
  }
});

// PATCH /api/corridas/:id/cancelar  (el trigger libera lo demás)
router.patch('/:id/cancelar', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'El id debe ser un entero' });
  try {
    const [r] = await db.query("UPDATE corrida SET estado = 'CANCELADA' WHERE id_corrida = ?", [id]);
    if (r.affectedRows === 0) return res.status(404).json({ error: `La corrida ${id} no existe` });
    if (r.changedRows === 0) return res.status(409).json({ error: `La corrida ${id} ya estaba cancelada` });
    res.json(await buscarCorrida(db, id));
  } catch (err) {
    next(err);
  }
});

// Corrida con sus horas programadas por escala
async function buscarCorrida(con, id) {
  const [[corrida]] = await con.query('SELECT * FROM corrida WHERE id_corrida = ?', [id]);
  const [escalas] = await con.query(
    'SELECT orden_escala, llegada_prog, salida_prog FROM corrida_escala WHERE id_corrida = ? ORDER BY orden_escala',
    [id]
  );
  return { ...corrida, escalas };
}

module.exports = router;
