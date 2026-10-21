const express = require('express');
const { pool, migrate } = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const app = express();
app.use(express.json());

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

app.get('/api/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', database: 'verbunden' });
});

app.get('/api/tasks', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, title, course, due_date, done, created_at
       FROM tasks
      ORDER BY done, due_date NULLS LAST, id`
  );
  res.json(rows);
});

app.post('/api/tasks', async (req, res) => {
  const title = String(req.body?.title ?? '').trim();
  const course = String(req.body?.course ?? '').trim();
  const dueDate = req.body?.due_date || null;

  if (!title) {
    return res.status(400).json({ error: 'Titel ist ein Pflichtfeld' });
  }
  if (dueDate !== null && !DATE_PATTERN.test(dueDate)) {
    return res.status(400).json({ error: 'Datum muss im Format YYYY-MM-DD sein' });
  }

  const { rows } = await pool.query(
    `INSERT INTO tasks (title, course, due_date)
     VALUES ($1, $2, $3)
     RETURNING id, title, course, due_date, done, created_at`,
    [title, course, dueDate]
  );
  res.status(201).json(rows[0]);
});

app.patch('/api/tasks/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'Ungültige ID' });
  }
  if (typeof req.body?.done !== 'boolean') {
    return res.status(400).json({ error: '"done" muss true oder false sein' });
  }

  const { rows } = await pool.query(
    `UPDATE tasks SET done = $1 WHERE id = $2
     RETURNING id, title, course, due_date, done, created_at`,
    [req.body.done, id]
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
  }
  res.json(rows[0]);
});

app.delete('/api/tasks/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'Ungültige ID' });
  }

  const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [id]);
  if (rowCount === 0) {
    return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
  }
  res.status(204).end();
});

// Express 5 leitet Fehler aus async-Handlern automatisch hierher weiter
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Interner Serverfehler' });
});

async function start() {
  await migrate();
  const server = app.listen(PORT, () => {
    console.log(`API läuft auf Port ${PORT}`);
  });

  // "docker compose stop" schickt SIGTERM: Verbindungen sauber schließen
  process.on('SIGTERM', () => {
    server.close(() => pool.end().then(() => process.exit(0)));
  });
}

start().catch((err) => {
  console.error('Start fehlgeschlagen:', err);
  process.exit(1);
});
