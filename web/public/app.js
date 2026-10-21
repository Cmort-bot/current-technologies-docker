const list = document.getElementById('tasks');
const form = document.getElementById('task-form');
const statusBadge = document.getElementById('status');
const errorBox = document.getElementById('error');
const emptyHint = document.getElementById('empty');

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = !message;
}

function formatDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}.${m}.${y}`;
}

function render(tasks) {
  list.replaceChildren();
  emptyHint.hidden = tasks.length > 0;

  for (const task of tasks) {
    const item = document.createElement('li');
    item.className = task.done ? 'done' : '';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = task.done;
    checkbox.addEventListener('change', () => toggle(task.id, checkbox.checked));

    const text = document.createElement('div');
    text.className = 'text';
    const title = document.createElement('strong');
    title.textContent = task.title;
    const meta = document.createElement('small');
    meta.textContent = [task.course, task.due_date && `fällig ${formatDate(task.due_date)}`]
      .filter(Boolean)
      .join(' · ');
    text.append(title, meta);

    const remove = document.createElement('button');
    remove.className = 'delete';
    remove.textContent = 'Löschen';
    remove.addEventListener('click', () => removeTask(task.id));

    item.append(checkbox, text, remove);
    list.append(item);
  }
}

async function load() {
  try {
    render(await api('/tasks'));
    showError('');
  } catch (err) {
    showError(`Laden fehlgeschlagen: ${err.message}`);
  }
}

async function toggle(id, done) {
  try {
    await api(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ done }) });
  } catch (err) {
    showError(err.message);
  }
  load();
}

async function removeTask(id) {
  try {
    await api(`/tasks/${id}`, { method: 'DELETE' });
  } catch (err) {
    showError(err.message);
  }
  load();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  try {
    await api('/tasks', { method: 'POST', body: JSON.stringify(data) });
    form.reset();
    showError('');
  } catch (err) {
    showError(err.message);
  }
  load();
});

async function checkHealth() {
  try {
    const health = await api('/health');
    statusBadge.textContent = `API ok, Datenbank ${health.database}`;
    statusBadge.classList.add('ok');
  } catch {
    statusBadge.textContent = 'API nicht erreichbar';
    statusBadge.classList.remove('ok');
  }
}

checkHealth();
load();
