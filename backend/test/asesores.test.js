const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');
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

const users = new Map([
  [2, { id_usuario: 2, id_rol: 4, nombres: 'Asesor Ejemplo', correo: 'asesor@example.test', cedula: '12345678', activo: 1, puede_editar: 0, version_sesion: 0 }],
]);
let fallaConsulta = false;
let nextId = 3;
const connection = {
  async beginTransaction() {},
  async commit() {},
  async rollback() {},
  release() {},
  async execute(sql, values) {
    if (sql.startsWith('INSERT INTO usuarios')) {
      if ([...users.values()].some((u) => u.correo === values[1] || u.cedula === values[2])) {
        const error = new Error('duplicado'); error.code = 'ER_DUP_ENTRY'; throw error;
      }
      const id = nextId++;
      users.set(id, { id_usuario: id, nombres: values[0], correo: values[1], cedula: values[2], contrasena: values[3], id_rol: 4, activo: 1, primer_ingreso: 1 });
      return [{ insertId: id }];
    }
    if (sql.startsWith('SELECT id_usuario FROM usuarios')) {
      const u = users.get(values[0]); return [[...(u && u.id_rol === 4 ? [{ id_usuario: u.id_usuario }] : [])]];
    }
    if (sql.startsWith('SELECT cedula FROM usuarios')) {
      const u = users.get(values[0]); return [[...(u && u.id_rol === 4 ? [{ cedula: u.cedula }] : [])]];
    }
    if (sql.startsWith('UPDATE usuarios SET activo')) {
      users.get(values[1]).activo = values[0]; return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('UPDATE usuarios SET nombres')) {
      if ([...users.values()].some((u) => u.id_usuario !== values[3] && (u.correo === values[1] || u.cedula === values[2]))) {
        const error = new Error('duplicado'); error.code = 'ER_DUP_ENTRY'; throw error;
      }
      Object.assign(users.get(values[3]), { nombres: values[0], correo: values[1], cedula: values[2] });
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('UPDATE usuarios SET contrasena')) {
      Object.assign(users.get(values[1]), { contrasena: values[0], primer_ingreso: 1 }); return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('INSERT INTO permisos_asesor')) {
      const u = users.get(values[0]);
      u.version_sesion = u.version_sesion == null ? 0 : u.version_sesion + 1;
      u.puede_editar = values[1]; return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('UPDATE permisos_asesor')) {
      users.get(values[0]).version_sesion++; return [{ affectedRows: 1 }];
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  },
};
const dbPath = require.resolve('../db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query(sql, values, callback) {
    if (!sql.includes('permisos_asesor')) throw new Error(`Consulta inesperada: ${sql}`);
    const u = users.get(values[0]);
    setImmediate(() => callback(fallaConsulta ? new Error('fallo simulado') : null, u ? [{ activo: u.activo, puede_editar: u.puede_editar ?? null, version_sesion: u.version_sesion }] : []));
    return { then: () => { throw new Error('No tratar la consulta con callback como promesa'); } };
  },
  promise: () => ({
    getConnection: async () => connection,
    query: async () => [[...users.values()]],
  }),
} };
const { createSession, requireStaffAccess, requireAuthentication } = require('../middleware/auth');
const app = express();
app.use(express.json());
app.use('/api/asesores', require('../routes/asesores'));
app.get('/api/prueba', requireStaffAccess, (req, res) => res.json({ ok: true }));
app.post('/api/prueba', requireStaffAccess, (req, res) => res.json({ ok: true }));
const usuarios = express.Router();
usuarios.put('/:id/contrasena', requireAuthentication, (req, res) => res.json({ ok: true }));
usuarios.delete('/sesion', requireAuthentication, (req, res) => res.json({ ok: true }));
app.use('/api/usuarios', usuarios);

test('gestión exclusiva de coordinación y permisos verificados por solicitud', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const coordinator = createSession({ id_usuario: 1, id_rol: 1 });
  const adviser = () => createSession({ ...users.get(2) });
  const req = (url, token, method = 'GET', body) => fetch(base + url, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  try {
    let token = adviser();
    assert.equal((await req('/prueba', token)).status, 200);
    assert.equal((await req('/prueba', token, 'POST')).status, 403);
    assert.equal((await req('/asesores', token)).status, 403);
    assert.equal((await req('/usuarios/2/contrasena', token, 'PUT')).status, 403);
    assert.equal((await req('/usuarios/sesion', token, 'DELETE')).status, 200);
    fallaConsulta = true;
    assert.equal((await req('/prueba', token)).status, 503);
    fallaConsulta = false;
    const datosAnteriores = { ...users.get(2) };
    assert.equal((await req('/asesores/2', coordinator, 'PATCH', { activo: true, puede_editar: true })).status, 200);
    assert.equal((await req('/prueba', token)).status, 401);
    assert.equal((await req('/prueba', createSession(datosAnteriores))).status, 401);
    token = adviser();
    assert.equal((await req('/prueba', token, 'POST')).status, 200);
    assert.equal((await req('/asesores', token)).status, 403);
    assert.equal((await req('/usuarios/2/contrasena', token, 'PUT')).status, 403);
    assert.equal((await req('/asesores/2', coordinator, 'PATCH', { activo: false, puede_editar: true })).status, 200);
    assert.equal((await req('/prueba', token)).status, 401);
    token = adviser();
    assert.equal((await req('/prueba', token)).status, 401);
    assert.equal((await req('/asesores/2', coordinator, 'PATCH', { activo: true, puede_editar: false })).status, 200);
    token = createSession({ ...users.get(2), primer_ingreso: true });
    assert.equal((await req('/usuarios/2/contrasena', token, 'PUT')).status, 200);
    assert.equal((await req('/prueba', token)).status, 403);
    assert.equal((await req('/asesores/2/restablecer', coordinator, 'POST')).status, 200);
    assert.equal((await req('/prueba', token)).status, 401);
    assert.equal(await bcrypt.compare('12345678', users.get(2).contrasena), true);
    assert.equal(users.get(2).primer_ingreso, 1);
    assert.equal((await req('/asesores', coordinator, 'POST', { nombres: 'Asesora Prueba', correo: 'nueva@example.test', cedula: '87654321', puede_editar: false })).status, 201);
    assert.equal(await bcrypt.compare('87654321', users.get(3).contrasena), true);
    assert.equal(users.get(3).primer_ingreso, 1);
    assert.equal(users.get(3).puede_editar, 0);
    assert.equal((await req('/asesores', coordinator, 'POST', { nombres: 'Asesora Prueba', correo: 'nueva@example.test', cedula: '87654321', puede_editar: false })).status, 409);
    assert.equal((await req('/asesores', coordinator, 'POST', { nombres: '', correo: 'no', cedula: '1', puede_editar: false })).status, 400);
    token = adviser();
    assert.equal((await req('/asesores/2/datos', coordinator, 'PATCH', { nombres: 'Asesor Ejemplo', correo: 'asesor@example.test', cedula: '98765432' })).status, 200);
    assert.equal((await req('/prueba', token)).status, 401);
    assert.equal(users.get(2).cedula, '98765432');
    assert.equal(await bcrypt.compare('12345678', users.get(2).contrasena), true);
    assert.equal((await req('/asesores/2/datos', coordinator, 'PATCH', { nombres: 'Asesor Ejemplo', correo: 'nueva@example.test', cedula: '98765432' })).status, 409);
    assert.equal((await req('/asesores/2/restablecer', coordinator, 'POST')).status, 200);
    assert.equal(await bcrypt.compare('98765432', users.get(2).contrasena), true);
    users.get(2).puede_editar = null;
    assert.equal((await req('/prueba', adviser())).status, 401);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    fs.readFileSync = originalRead;
    fs.writeFileSync = originalWrite;
  }
});
