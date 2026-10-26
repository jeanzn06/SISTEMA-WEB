const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const fs = require('node:fs');

const originalRead = fs.readFileSync;
const originalWrite = fs.writeFileSync;
fs.readFileSync = (file, ...args) => {
  if (String(file).endsWith('.sessions.json')) {
    const error = new Error('No existe'); error.code = 'ENOENT'; throw error;
  }
  return originalRead(file, ...args);
};
fs.writeFileSync = (file, ...args) => {
  if (String(file).endsWith('.sessions.json')) return;
  return originalWrite(file, ...args);
};
let activo = true;
let dbError = false;
const dbPath = require.resolve('../db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query: (sql, values, callback) => {
    setImmediate(() => callback(dbError ? new Error('fallo simulado') : null, activo ? [{ activo: 1 }] : [{ activo: 0 }]));
    return { then: () => { throw new Error('No se debe tratar la consulta con callback como promesa.'); } };
  },
} };
const { createSession, requireAuthentication, destroyUserSessions } = require('../middleware/auth');
const app = express();
app.get('/', requireAuthentication, (req, res) => res.json({ ok: true }));

test('una sesión de estudiante deja de ser válida al desactivar la cuenta', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const token = createSession({ id_usuario: 1, id_rol: 3, correo: 'prueba@example.test' });
    const get = () => fetch(`http://127.0.0.1:${server.address().port}/`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal((await get()).status, 200);
    activo = false;
    assert.equal((await get()).status, 401);
    activo = true;
    dbError = true;
    assert.equal((await get()).status, 503);
    dbError = false;
    destroyUserSessions(1);
    assert.equal((await get()).status, 401);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    fs.readFileSync = originalRead;
    fs.writeFileSync = originalWrite;
  }
});
