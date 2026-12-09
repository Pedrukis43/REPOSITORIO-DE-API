const express = require('express');
const db = require('./db');

const router = express.Router();
const ESTADOS = ['EN_TRANSITO', 'DESCARGADO', 'ENTREGADO'];
const FECHA_HORA = /^\d{4}-\d{2}-\d{2}[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const CAMPOS_EQUIPAJE = 'id_equipaje, id_boleto, id_corrida, descripcion, peso, estado, fecha_entrega';

function idValido(id) {
  return /^\d+$/.test(id) && Number(id) >= 1 && Number(id) <= 2147483647;
}

router.post('/boletos/:id/equipaje', async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ error: 'El ID del boleto debe ser un entero positivo' });
  }

  const { descripcion, peso } = req.body || {};
  if (typeof descripcion !== 'string' || !descripcion.trim()
      || descripcion.trim().length > 255 || descripcion.includes('\0')) {
    return res.status(400).json({ error: 'La descripción debe tener entre 1 y 255 caracteres válidos' });
  }
  if ((typeof peso !== 'number' && typeof peso !== 'string')
      || !/^\d{1,6}(\.\d{1,2})?$/.test(String(peso)) || Number(peso) <= 0) {
    return res.status(400).json({ error: 'El peso debe ser mayor que cero y tener hasta dos decimales' });
  }

  const idBoleto = Number(req.params.id);
  // La corrida permanece bloqueada hasta que termine el registro o la cancelación.
  const { rows: [equipaje] } = await db.query(
    `INSERT INTO equipaje (id_boleto, id_corrida, descripcion, peso)
     SELECT b.id_boleto, c.id_corrida, $2, $3
     FROM boleto AS b
     JOIN corrida AS c ON c.id_corrida = b.id_corrida
     WHERE b.id_boleto = $1
       AND b.estado <> 'CANCELADO'
       AND c.estado <> 'CANCELADA'
     FOR SHARE OF c
     RETURNING ${CAMPOS_EQUIPAJE}, talon`,
    [idBoleto, descripcion.trim(), peso]
  );
  if (!equipaje) {
    const { rowCount } = await db.query('SELECT 1 FROM boleto WHERE id_boleto = $1', [idBoleto]);
    if (rowCount === 0) return res.status(404).json({ error: 'El boleto no existe' });
    return res.status(409).json({ error: 'El boleto o su corrida están cancelados' });
  }

  res.status(201).json(equipaje);
});

router.patch('/equipaje/:id/estado', async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ error: 'El ID del equipaje debe ser un entero positivo' });
  }

  const { estado, talon, fecha_entrega: fechaEntrega, observacion } = req.body || {};
  if (!ESTADOS.includes(estado)) {
    return res.status(400).json({ error: `El estado debe ser ${ESTADOS.join(', ')}` });
  }
  if (observacion != null && (typeof observacion !== 'string'
      || observacion.trim().length > 255 || observacion.includes('\0'))) {
    return res.status(400).json({ error: 'La observación debe tener hasta 255 caracteres válidos' });
  }

  const esEntrega = estado === 'ENTREGADO';
  if (esEntrega && talon != null && (typeof talon !== 'string' || talon.includes('\0'))) {
    return res.status(400).json({ error: 'El talón debe enviarse como texto válido' });
  }
  if (esEntrega && fechaEntrega != null && fechaEntrega !== ''
      && (typeof fechaEntrega !== 'string' || !FECHA_HORA.test(fechaEntrega))) {
    return res.status(400).json({ error: 'Fecha u hora de entrega no válida' });
  }

  const codigoTalon = esEntrega ? talon?.trim().toLowerCase() : null;
  const fecha = esEntrega && fechaEntrega ? fechaEntrega : null;
  const { rows: [equipaje] } = await db.query(
    `UPDATE equipaje
     SET estado = $2,
         validado_por_talon = COALESCE(talon::text = $3, FALSE),
         fecha_entrega = $4,
         observacion_estado = $5
     WHERE id_equipaje = $1 AND estado <> 'DEVOLUCION_PENDIENTE'
     RETURNING ${CAMPOS_EQUIPAJE}`,
    [Number(req.params.id), estado, codigoTalon ?? null, fecha, observacion?.trim() || null]
  );
  if (!equipaje) {
    const { rowCount } = await db.query('SELECT 1 FROM equipaje WHERE id_equipaje = $1', [Number(req.params.id)]);
    if (rowCount === 0) return res.status(404).json({ error: 'El equipaje no existe' });
    return res.status(409).json({ error: 'El equipaje está pendiente de devolución por cancelación' });
  }
  res.json(equipaje);
});

router.use(async (err, _req, res, next) => {
  if (err.code === '42P01') {
    const { rows: [{ instalado }] } = await db.query(
      `SELECT to_regclass('boleto') IS NOT NULL
              AND to_regclass('equipaje') IS NOT NULL AS instalado`
    );
    if (!instalado) {
      return res.status(503).json({ error: 'Equipaje requiere integrar la base de boletos y aplicar 90_equipaje.sql' });
    }
  }
  next(err);
});

module.exports = router;
