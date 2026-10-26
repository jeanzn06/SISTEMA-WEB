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
const users = [
  { id_usuario: 10, id_rol: 4, nombres: 'Asesor Prueba', correo: 'asesor@example.test', cedula: '12345678', contrasena: bcrypt.hashSync('12345678', 4), activo: 1, primer_ingreso: 1, puede_editar: 0, version_sesion: 0, rol: 'Asesor' },
  { id_usuario: 11, id_rol: 1, nombres: 'Coordinación Prueba', correo: 'coordinador@example.test', contrasena: bcrypt.hashSync('clave-prueba', 4), activo: 1, primer_ingreso: 0, rol: 'Coordinador' },
  { id_usuario: 12, id_rol: 3, nombres: 'Estudiante Prueba', correo: 'estudiante@example.test', contrasena: bcrypt.hashSync('clave-prueba', 4), activo: 1, primer_ingreso: 0, rol: 'Estudiante' },
  { id_usuario: 13, id_rol: 2, nombres: 'Empresa Prueba', correo: 'empresa@example.test', contrasena: bcrypt.hashSync('clave-prueba', 4), activo: 1, primer_ingreso: 0, rol: 'Empresa' },
];
const dbPath = require.resolve('../db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
  query(sql, values, callback) {
    let rows;
    if (sql.includes('INNER JOIN roles r')) rows = users.filter((u) => u.correo === values[0]);
    else if (sql.includes('LEFT JOIN permisos_asesor')) rows = users.filter((u) => u.id_usuario === values[0] && u.id_rol === 4);
    else if (sql.startsWith('SELECT id_usuario, contrasena')) rows = users.filter((u) => u.id_usuario === Number(values[0]));
    else if (sql.startsWith('UPDATE usuarios SET contrasena')) {
      Object.assign(users.find((u) => u.id_usuario === Number(values[1])), { contrasena: values[0], primer_ingreso: 0 });
      rows = { affectedRows: 1 };
    } else throw new Error(`Consulta inesperada: ${sql}`);
    setImmediate(() => callback(null, rows));
    return { then: () => { throw new Error('No tratar la consulta con callback como promesa'); } };
  },
} };
const app = express();
app.use(express.json());
app.use('/api/usuarios', require('../routes/usuarios'));

test('inicio y cambio obligatorio de contraseña del asesor sin afectar los demás perfiles', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/usuarios`;
  const login = (correo, contrasena, rol_permitido) => fetch(`${base}/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ correo, contrasena, rol_permitido }),
  });
  try {
    const initial = await login('asesor@example.test', '12345678', [1, 4]);
    assert.equal(initial.status, 200);
    const data = await initial.json();
    assert.equal(data.primer_ingreso, true);
    assert.equal(data.puede_editar, false);
    const cambiar = (actual, nueva) => fetch(`${base}/10/contrasena`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.token}` },
      body: JSON.stringify({ contrasena_actual: actual, nueva_contrasena: nueva }),
    });
    assert.equal((await cambiar('12345678', '12345678')).status, 400);
    assert.equal((await cambiar('12345678', 'clave-nueva')).status, 200);
    assert.equal((await cambiar('clave-nueva', 'otra-clave')).status, 403);
    assert.equal((await login('asesor@example.test', '12345678', [1, 4])).status, 401);
    const again = await login('asesor@example.test', 'clave-nueva', [1, 4]);
    assert.equal(again.status, 200);
    assert.equal((await again.json()).primer_ingreso, false);
    for (const [correo, rol] of [['coordinador@example.test', [1, 4]], ['estudiante@example.test', 3], ['empresa@example.test', 2]]) {
      assert.equal((await login(correo, 'clave-prueba', rol)).status, 200);
    }
    users[0].puede_editar = null;
    assert.equal((await login('asesor@example.test', 'clave-nueva', [1, 4])).status, 403);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    fs.readFileSync = originalRead;
    fs.writeFileSync = originalWrite;
  }
});
