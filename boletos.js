const express = require('express');
const db = require('./db');

const router = express.Router();
const ID_MAXIMO = 2147483647;
const CAMPOS_BOLETO = 'id_boleto, id_corrida, nombre_pasajero, id_asiento, orden_escala_origen, orden_escala_destino, estado';

function idValido(id) {
  return /^\d+$/.test(String(id)) && Number(id) >= 1 && Number(id) <= ID_MAXIMO;
}

function enteroPositivo(valor) {
  return Number.isInteger(valor) && valor >= 1 && valor <= ID_MAXIMO;
}

// POST /api/boletos  (trg_before_boleto_traslape, INSERT)
router.post('/boletos', async (req, res) => {
  const {
    id_corrida: idCorrida,
    nombre_pasajero: nombre,
    id_asiento: idAsiento,
    orden_escala_origen: origen,
    orden_escala_destino: destino,
  } = req.body || {};

  if (![idCorrida, idAsiento, origen, destino].every(enteroPositivo)) {
    return res.status(400).json({
      error: 'Se requiere id_corrida, id_asiento, orden_escala_origen y orden_escala_destino (enteros positivos)',
    });
  }
  if (typeof nombre !== 'string' || !nombre.trim() || nombre.trim().length > 120 || nombre.includes('\0')) {
    return res.status(400).json({ error: 'El nombre del pasajero debe tener entre 1 y 120 caracteres válidos' });
  }
  if (origen >= destino) {
    return res.status(400).json({ error: 'La escala de origen debe ser anterior a la de destino' });
  }

  // La corrida permanece bloqueada mientras se registra la venta.
  const { rows: [boleto] } = await db.query(
    `INSERT INTO boleto (id_corrida, nombre_pasajero, id_asiento, orden_escala_origen, orden_escala_destino, estado)
     SELECT c.id_corrida, $2, $3, $4, $5, 'EMITIDO'
     FROM corrida AS c
     WHERE c.id_corrida = $1
       AND c.estado = 'PROGRAMADA'
       AND (SELECT COUNT(*) FROM corrida_escala AS e
            WHERE e.id_corrida = c.id_corrida AND e.orden_escala IN ($4, $5)) = 2
     FOR SHARE OF c
     RETURNING ${CAMPOS_BOLETO}`,
    [idCorrida, nombre.trim(), idAsiento, origen, destino]
  );
  if (!boleto) {
    const [codigo, cuerpo] = await motivoRechazo(idCorrida, [origen, destino]);
    return res.status(codigo).json(cuerpo);
  }

  res.status(201).json(boleto);
});

// PATCH /api/boletos/:id/cambiar-asiento  (trg_before_boleto_traslape, UPDATE)
router.patch('/boletos/:id/cambiar-asiento', async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ error: 'El ID del boleto debe ser un entero positivo' });
  }
  const {
    id_asiento: idAsiento,
    orden_escala_origen: origen,
    orden_escala_destino: destino,
  } = req.body || {};
  if (!enteroPositivo(idAsiento)) {
    return res.status(400).json({ error: 'Se requiere id_asiento (entero positivo)' });
  }
  for (const orden of [origen, destino]) {
    if (orden != null && !enteroPositivo(orden)) {
      return res.status(400).json({ error: 'Las escalas deben ser enteros positivos' });
    }
  }

  const idBoleto = Number(req.params.id);
  const { rows: [actual] } = await db.query(
    `SELECT b.id_corrida, b.estado, b.orden_escala_origen, b.orden_escala_destino
     FROM boleto AS b WHERE b.id_boleto = $1`,
    [idBoleto]
  );
  if (!actual) return res.status(404).json({ error: 'El boleto no existe' });
  if (actual.estado === 'CANCELADO') {
    return res.status(409).json({ error: 'El boleto está cancelado y no se puede modificar' });
  }

  const nuevoOrigen = origen ?? actual.orden_escala_origen;
  const nuevoDestino = destino ?? actual.orden_escala_destino;
  if (nuevoOrigen >= nuevoDestino) {
    return res.status(400).json({ error: 'La escala de origen debe ser anterior a la de destino' });
  }
  if (origen != null || destino != null) {
    const { rowCount } = await db.query(
      `SELECT 1 FROM corrida_escala WHERE id_corrida = $1 AND orden_escala = ANY($2::int[]) HAVING COUNT(*) = 2`,
      [actual.id_corrida, [nuevoOrigen, nuevoDestino]]
    );
    if (rowCount === 0) return res.status(400).json({ error: 'El tramo no existe en el itinerario de la corrida' });
  }

  const { rows: [boleto] } = await db.query(
    `UPDATE boleto
     SET id_asiento = $2, orden_escala_origen = $3, orden_escala_destino = $4
     WHERE id_boleto = $1 AND estado <> 'CANCELADO'
     RETURNING ${CAMPOS_BOLETO}`,
    [idBoleto, idAsiento, nuevoOrigen, nuevoDestino]
  );
  if (!boleto) return res.status(409).json({ error: 'El boleto está cancelado y no se puede modificar' });

  res.json(boleto);
});

async function motivoRechazo(idCorrida, ordenes) {
  const { rows: [corrida] } = await db.query('SELECT estado FROM corrida WHERE id_corrida = $1', [idCorrida]);
  if (!corrida) return [404, { error: `La corrida ${idCorrida} no existe` }];
  if (corrida.estado !== 'PROGRAMADA') {
    return [409, { error: `La corrida ${idCorrida} no está programada (estado ${corrida.estado})` }];
  }
  return [400, { error: `El tramo ${ordenes.join(' → ')} no existe en el itinerario de la corrida ${idCorrida}` }];
}

module.exports = router;