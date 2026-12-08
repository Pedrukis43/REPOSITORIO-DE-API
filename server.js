const express = require('express');

const app = express();
app.use(express.json());
app.use('/api/corridas', require('./corridas'));

// Convierte los errores en respuestas que la pantalla puede mostrar
app.use((err, req, res, next) => {
  // 1644 = SIGNAL de un trigger; 1292 = fecha que no existe
  if (err.errno === 1644) return res.status(409).json({ error: err.sqlMessage });
  if (err.errno === 1292) return res.status(400).json({ error: 'Fecha u hora no válida' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON no válido' });
  console.error(err);
  res.status(500).json({ error: 'Error interno' });
});

app.listen(3001, (err) => {
  if (err) throw err; // p. ej. puerto ocupado
  console.log('API en http://localhost:3001');
});
