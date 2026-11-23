const { Pool } = require('pg');

const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'pedecampus',
  password: 'SUASENHAAQUI', // coloque a senha do seu postgres
  port: 5432,
});

module.exports = pool;
