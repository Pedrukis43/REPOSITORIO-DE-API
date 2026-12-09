import { mostrarMensaje, solicitarApi } from './api.js';

const venta = document.querySelector('#form-venta');
const cambio = document.querySelector('#form-cambio');
const mensajeVenta = document.querySelector('#mensaje-venta');
const mensajeCambio = document.querySelector('#mensaje-cambio');
const resultadoVenta = document.querySelector('#resultado-boleto');
const resultadoCambio = document.querySelector('#resultado-cambio');

function prepararEnvio(formulario, mensaje, guardar) {
  const boton = formulario.querySelector('button[type="submit"]');
  formulario.addEventListener('submit', async (event) => {
    event.preventDefault();
    boton.disabled = true;
    mostrarMensaje(mensaje, 'Guardando…');
    try {
      await guardar(new FormData(formulario));
    } catch (error) {
      // Aquí se muestran también los bloqueos del trigger (traslape de tramo)
      mostrarMensaje(mensaje, error.message, 'error');
    } finally {
      boton.disabled = false;
    }
  });
}

function numeroOpcional(valor) {
  return valor === null || String(valor).trim() === '' ? undefined : Number(valor);
}

function mostrarBoleto(boleto, prefijo, contenedor) {
  document.querySelector('#' + prefijo + '-id').textContent = boleto.id_boleto;
  document.querySelector('#' + prefijo + '-corrida').textContent = boleto.id_corrida;
  document.querySelector('#' + prefijo + '-asiento').textContent = boleto.id_asiento;
  document.querySelector('#' + prefijo + '-tramo').textContent =
    boleto.orden_escala_origen + ' → ' + boleto.orden_escala_destino;
  document.querySelector('#' + prefijo + '-estado').textContent = boleto.estado;
  contenedor.hidden = false;
}

// POST /api/boletos  (trg_before_boleto_traslape, INSERT)
prepararEnvio(venta, mensajeVenta, async (campos) => {
  resultadoVenta.hidden = true;
  const datos = {
    id_corrida: Number(campos.get('id_corrida')),
    id_pasajero: Number(campos.get('id_pasajero')),
    id_asiento: Number(campos.get('id_asiento')),
    orden_escala_origen: Number(campos.get('orden_escala_origen')),
    orden_escala_destino: Number(campos.get('orden_escala_destino')),
  };
  const descuento = numeroOpcional(campos.get('id_descuento'));
  if (descuento !== undefined) datos.id_descuento = descuento;

  const boleto = await solicitarApi('/boletos', { metodo: 'POST', datos });

  mostrarBoleto(boleto, 'boleto', resultadoVenta);
  if (!cambio.elements.id_boleto.value) cambio.elements.id_boleto.value = boleto.id_boleto;
  mostrarMensaje(mensajeVenta,
    'Boleto ' + boleto.id_boleto + ' emitido: asiento ' + boleto.id_asiento
    + ', tramo ' + boleto.orden_escala_origen + ' → ' + boleto.orden_escala_destino + '.',
    'exito');
});

// PATCH /api/boletos/{id}/cambiar-asiento  (trg_before_boleto_traslape, UPDATE)
prepararEnvio(cambio, mensajeCambio, async (campos) => {
  resultadoCambio.hidden = true;
  const id = campos.get('id_boleto');
  const datos = { id_asiento: Number(campos.get('id_asiento')) };
  const origen = numeroOpcional(campos.get('orden_escala_origen'));
  const destino = numeroOpcional(campos.get('orden_escala_destino'));
  if (origen !== undefined) datos.orden_escala_origen = origen;
  if (destino !== undefined) datos.orden_escala_destino = destino;

  const boleto = await solicitarApi('/boletos/' + id + '/cambiar-asiento', {
    metodo: 'PATCH',
    datos,
  });

  mostrarBoleto(boleto, 'cambio', resultadoCambio);
  mostrarMensaje(mensajeCambio,
    'Boleto ' + boleto.id_boleto + ' reubicado al asiento ' + boleto.id_asiento + '.',
    'exito');
});
