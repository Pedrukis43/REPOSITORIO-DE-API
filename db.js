const mysql = require('mysql2/promise');

// Valores por defecto: los del docker-compose.yml
module.exports = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'secret',
  database: process.env.DB_NAME || 'rutamaya',
  dateStrings: true,
});
