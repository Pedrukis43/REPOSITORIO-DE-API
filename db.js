const { Pool, types } = require('pg');

// Valores por defecto: los del docker-compose.yml
const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'secret',
  database: process.env.DB_NAME || 'rutamaya',
  options: '-c DateStyle=ISO,YMD',
  types: {
    getTypeParser(oid, format = 'text') {
      // Mantiene las horas locales de las corridas como texto en la API.
      if (oid === types.builtins.TIMESTAMP && format === 'text') return String;
      return types.getTypeParser(oid, format);
    },
  },
});

// El pool descarta la conexión inactiva si PostgreSQL se reinicia.
pool.on('error', (err) => console.error('Conexión inactiva de PostgreSQL:', err));

module.exports = pool;
