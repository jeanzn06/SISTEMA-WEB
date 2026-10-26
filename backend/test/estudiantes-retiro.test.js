const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');

const users = [
  { id_usuario: 1, id_estudiante: 11, nombres: 'Estudiante Uno', correo: 'uno@example.test', cedula: '12345678', id_rol: 3, activo: 1, primer_ingreso: 0, semestre: '2026-2', contrasena: bcrypt.hashSync('clave-anterior', 4), hoja: true },
  { id_usuario: 2, id_estudiante: 12, nombres: 'Estudiante Dos', correo: 'dos@example.test', cedula: '87654321', id_rol: 3, activo: 1, primer_ingreso: 0, semestre: '2026-2', contrasena: bcrypt.hashSync('clave-otra', 4), hoja: false },
  { id_usuario: 3, id_estudiante: 13, nombres: 'Otro Semestre', correo: 'tres@example.test', cedula: '12345679', id_rol: 3, activo: 1, semestre: '2026-1', contrasena: 'hash', hoja: true },
];
const sesiones = [];
const recovery = new Set([1, 2]);
let snapshot;
const connection = {
  async beginTransaction() { snapshot = { users: users.map((u) => ({ ...u })), recovery: [...recovery] }; },
  async commit() { snapshot = null; },
  async rollback() { users.splice(0, users.length, ...snapshot.users); recovery.clear(); snapshot.recovery.forEach((id) => recovery.add(id)); },
  release() {},
  async execute(sql, values) {
    if (sql.includes('FROM estudiantes e JOIN usuarios u')) {
      return [users.filter((u) => u.semestre === values[0] && values.slice(1).includes(u.id_estudiante) && u.activo && u.id_rol === 3)];
    }
    if (sql.startsWith('UPDATE usuarios SET activo = 0')) {
      users.filter((u) => values.includes(u.id_usuario)).forEach((u) => { u.activo = 0; });
      return [{ affectedRows: values.length }];
    }
    if (sql.startsWith('DELETE FROM recuperaciones_contrasena')) {
      values.forEach((id) => recovery.delete(id));
      return [{ affectedRows: values.length }];
    }
    if (sql.includes('FROM roles')) return [[{ id_rol: 3 }]];
    if (sql.includes('FROM usuarios u LEFT JOIN estudiantes')) {
      return [users.filter((u) => u.correo === values[0] || u.cedula === values[1] || u.cedula === values[2])];
    }
    if (sql.startsWith('UPDATE usuarios SET nombres')) {
      const reactivacion = sql.includes('primer_ingreso = 1');
      const user = users.find((u) => u.id_usuario === values[reactivacion ? 4 : 3]);
      Object.assign(user, { nombres: values[0], cedula: values[1], correo: values[2], activo: 1 });
      if (reactivacion) Object.assign(user, { contrasena: values[3], primer_ingreso: 1 });
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('INSERT INTO estudiantes')) return [{ affectedRows: 1 }];
    throw new Error(`Consulta inesperada: ${sql}`);
  },
};
const mysqlPath = require.resolve('mysql2/promise');
require.cache[mysqlPath] = { id: mysqlPath, filename: mysqlPath, loaded: true, exports: {
  createPool: () => ({
    getConnection: async () => connection,
    execute: async (sql, values) => {
      if (sql.includes('FROM estudiantes e')) return [users.filter((u) => u.activo && u.semestre === values[0])];
      throw new Error(`Consulta inesperada: ${sql}`);
    },
  }),
} };
const authPath = require.resolve('../middleware/auth');
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: {
  requireStaffAccess: (req, res, next) => req.get('authorization') === 'asesor' && req.method !== 'GET' ? res.status(403).json({ error: 'Sin permiso' }) : next(),
  requireCoordinatorAccess: (req, res, next) => req.get('authorization') === 'coordinador' ? next() : res.status(403).json({ error: 'Sin permiso' }),
  destroyUserSessions: (id) => sesiones.push(id),
  destroyUsersSessions: (ids) => sesiones.push(...ids),
} };
const app = express();
app.use(express.json());
app.use('/estudiantes', require('../routes/estudiantes'));

test('reactiva con la cédula y primer ingreso, pero conserva la contraseña de cuentas activas', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}/estudiantes`;
  const retirar = (ids, semestre = '2026-2', authorization = 'coordinador') => fetch(`${base}/retirar`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', authorization }, body: JSON.stringify({ ids, semestre }),
  });
  try {
    assert.equal((await retirar([11], '2026-2', 'asesor')).status, 403);
    for (const ids of [[], [11, 11], ['11'], [0]]) assert.equal((await retirar(ids)).status, 400);
    assert.equal((await retirar([11, 13])).status, 409);
    assert.equal(users[0].activo, 1);
    assert.equal((await retirar([11, 12])).status, 200);
    assert.deepEqual(users.map((u) => u.activo), [0, 0, 1]);
    assert.equal(users[0].hoja, true);
    assert.equal(await bcrypt.compare('clave-anterior', users[0].contrasena), true);
    assert.deepEqual([...recovery], []);
    assert.deepEqual(sesiones, [1, 2]);
    assert.equal((await retirar([11])).status, 409);

    const form = new FormData();
    form.append('semestre', '2026-2');
    form.append('archivo', new Blob(['Nombre,Correo,Documento,Programa\nEstudiante Uno,uno@example.test,12345678,Ingeniería Informática']), 'lista.csv');
    const response = await fetch(`${base}/listas`, { method: 'POST', body: form });
    const data = await response.json();
    assert.equal(response.status, 200, JSON.stringify(data));
    assert.equal(data.actualizados, 1);
    assert.equal(users[0].activo, 1);
    assert.equal(await bcrypt.compare('12345678', users[0].contrasena), true);
    assert.equal(await bcrypt.compare('clave-anterior', users[0].contrasena), false);
    assert.equal(users[0].primer_ingreso, 1);
    assert.equal(users[0].hoja, true);
    assert.deepEqual(sesiones, [1, 2, 1]);
    assert.equal(users[1].activo, 0);

    users[0].contrasena = await bcrypt.hash('nueva-clave', 4);
    users[0].primer_ingreso = 0;
    const formActiva = new FormData();
    formActiva.append('semestre', '2026-2');
    formActiva.append('archivo', new Blob(['Nombre,Correo,Documento,Programa\nEstudiante Uno,uno@example.test,12345678,Ingeniería Informática']), 'lista.csv');
    const responseActiva = await fetch(`${base}/listas`, { method: 'POST', body: formActiva });
    const dataActiva = await responseActiva.json();
    assert.equal(responseActiva.status, 200, JSON.stringify(dataActiva));
    assert.equal(dataActiva.actualizados, 1);
    assert.equal(dataActiva.pendientes, 0);
    assert.equal(await bcrypt.compare('nueva-clave', users[0].contrasena), true);
    assert.equal(users[0].primer_ingreso, 0);
    assert.deepEqual(sesiones, [1, 2, 1]);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
