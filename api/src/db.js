const { Pool, types } = require('pg');

// DATE-Spalten als "YYYY-MM-DD" zurückgeben statt als JS-Date (sonst Zeitzonen-Verschiebung)
types.setTypeParser(1082, (value) => value);

// Verbindungsdaten kommen aus PGHOST, PGUSER, PGPASSWORD, ... (siehe docker-compose.yml)
const pool = new Pool();

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id         SERIAL PRIMARY KEY,
      title      TEXT NOT NULL,
      course     TEXT NOT NULL DEFAULT '',
      due_date   DATE,
      done       BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

module.exports = { pool, migrate };
