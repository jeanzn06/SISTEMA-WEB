const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const express = require('express');

const usuarios = new Map([
  ['estudiante@example.test', { id_usuario: 1, cedula: '12345678', id_rol: 3, activo: true, empresaActiva: false, primer_ingreso: 1, contrasena: 'inicial' }],
  ['contacto@example.test', { id_usuario: 2, cedula: '87654321', id_rol: 2, activo: true, empresaActiva: true, primer_ingreso: 0, contrasena: 'anterior' }],
  ['staff@example.test', { id_usuario: 3, id_rol: 1, activo: true, contrasena: 'staff' }],
  ['inactivo@example.test', { id_usuario: 4, id_rol: 3, activo: false, contrasena: 'inactivo' }],
  ['cerrada@example.test', { id_usuario: 5, id_rol: 2, activo: true, empresaActiva: false, contrasena: 'cerrada' }],
  ['empresa@example.test', { id_usuario: 6, cedula: '11111111', id_rol: 2, activo: true, empresaActiva: true, primer_ingreso: 0, contrasena: 'anterior' }],
]);
const solicitudes = new Map();
const correos = [];
const sesionesCerradas = [];
const fingerprint = (value) => crypto.createHash('sha256').update(value).digest('hex');
const connection = {
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
  async execute(sql, values) {
    if (sql.includes('FROM usuarios u')) {
      const user = usuarios.get(values[0]);
      if (!user || !user.activo || !(user.id_rol === 3 || (user.id_rol === 2 && user.empresaActiva))) return [[]];
      if (!sql.includes('JOIN recuperaciones_contrasena')) return [[{ ...user }]];
      const row = solicitudes.get(user.id_usuario);
      if (!row) return [[]];
      return [[{ ...user, ...row, vigente: !row.expirada && row.contrasena_hash === fingerprint(user.contrasena) }]];
    }
    if (sql.startsWith('SELECT solicitado_en')) return [[...(solicitudes.has(values[0]) ? [{ reciente: solicitudes.get(values[0]).reciente }] : [])]];
    if (sql.startsWith('INSERT INTO recuperaciones_contrasena')) {
      solicitudes.set(values[0], { codigo_hash: values[1], contrasena_hash: fingerprint(values[2]), intentos: 0, reciente: true });
    } else if (sql.startsWith('UPDATE recuperaciones_contrasena')) {
      solicitudes.get(values[0]).intentos += 1;
    } else if (sql.startsWith('UPDATE usuarios')) {
      const user = [...usuarios.values()].find((item) => item.id_usuario === values[1]);
      user.contrasena = values[0];
      user.primer_ingreso = 0;
    } else if (sql.startsWith('DELETE FROM recuperaciones_contrasena')) {
      solicitudes.delete(values[0]);
    } else throw new Error(`Consulta inesperada: ${sql}`);
    return [{ affectedRows: 1 }];
  },
};
const dbPath = require.resolve('../db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { promise: () => ({ getConnection: async () => connection, execute: connection.execute }) } };
const correoPath = require.resolve('../services/correo');
require.cache[correoPath] = { id: correoPath, filename: correoPath, loaded: true, exports: {
  correoConfigurado: true,
  plantillaCorreo: ({ contenido }) => contenido,
  enviarCorreo: async (mail) => { correos.push(mail); return true; },
} };
const authPath = require.resolve('../middleware/auth');
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: { destroyUserSessions: (id) => sesionesCerradas.push(id) } };
const app = express();
app.use(express.json());
app.use('/recuperacion', require('../routes/recuperacion'));

test('recuperación limitada a cuentas habilitadas, con código temporal de un solo uso', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const url = `http://127.0.0.1:${server.address().port}/recuperacion`;
  const post = (path, body) => fetch(`${url}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const solicitar = (correo) => post('solicitar', { correo });
  const confirmar = (correo, codigo, nueva_contrasena = 'segura123') => post('confirmar', { correo, codigo, nueva_contrasena });
  try {
    const response = await solicitar('estudiante@example.test');
    const mensaje = (await response.json()).mensaje;
    assert.equal(response.status, 200);
    assert.equal(correos.length, 1);
    const codigo = correos[0].texto.match(/\b\d{8}\b/)[0];
    assert.notEqual(solicitudes.get(1).codigo_hash, codigo);
    assert.equal((await solicitar('estudiante@example.test')).status, 200);
    assert.equal(correos.length, 1);
    for (const correo of ['staff@example.test', 'inactivo@example.test', 'cerrada@example.test', 'desconocido@example.test']) {
      const result = await solicitar(correo);
      assert.equal((await result.json()).mensaje, mensaje);
    }
    assert.equal(correos.length, 1);
    assert.equal((await confirmar('estudiante@example.test', codigo, '12345678')).status, 400);
    assert.equal((await confirmar('estudiante@example.test', '1234567')).status, 400);
    assert.equal((await confirmar('estudiante@example.test', codigo)).status, 200);
    assert.equal(await bcrypt.compare('segura123', usuarios.get('estudiante@example.test').contrasena), true);
    assert.equal(usuarios.get('estudiante@example.test').primer_ingreso, 0);
    assert.deepEqual(sesionesCerradas, [1]);
    assert.equal((await confirmar('estudiante@example.test', codigo)).status, 400);

    await solicitar('contacto@example.test');
    const codigoContacto = correos[1].texto.match(/\b\d{8}\b/)[0];
    const incorrecto = codigoContacto === '00000000' ? '00000001' : '00000000';
    for (let i = 0; i < 5; i += 1) assert.equal((await confirmar('contacto@example.test', incorrecto)).status, 400);
    assert.equal((await confirmar('contacto@example.test', codigoContacto)).status, 400);
    solicitudes.get(2).intentos = 0;
    solicitudes.get(2).expirada = true;
    assert.equal((await confirmar('contacto@example.test', codigoContacto)).status, 400);
    solicitudes.get(2).expirada = false;
    usuarios.get('contacto@example.test').contrasena = 'cambiada por otra vía';
    assert.equal((await confirmar('contacto@example.test', codigoContacto)).status, 400);
    await solicitar('empresa@example.test');
    const codigoEmpresa = correos[2].texto.match(/\b\d{8}\b/)[0];
    assert.equal((await confirmar('empresa@example.test', codigoEmpresa)).status, 200);
    assert.equal(await bcrypt.compare('segura123', usuarios.get('empresa@example.test').contrasena), true);
    assert.deepEqual(sesionesCerradas, [1, 6]);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
