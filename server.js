const express = require('express');

const app = express();
app.use(express.json());
app.use('/api/corridas', require('./corridas'));
app.use('/api/corridas', require('./operacion'));
app.use('/api', require('./boletos'));
app.use('/api', require('./equipaje'));

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Esta operación todavía no está disponible en la API' });
});

// Convierte los errores en respuestas que la pantalla puede mostrar
app.use((err, req, res, next) => {
  // P0001 = RAISE EXCEPTION de PL/pgSQL; 22007 y 22008 = fecha u hora inválida.
  if (err.code === 'P0001') return res.status(409).json({ error: err.message });
  if (err.code === '22007' || err.code === '22008') {
    return res.status(400).json({ error: 'Fecha u hora no válida' });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON no válido' });
  console.error(err);
  res.status(500).json({ error: 'Error interno' });
});

app.listen(3001, (err) => {
  if (err) throw err; // p. ej. puerto ocupado
  console.log('API en http://localhost:3001');
});
