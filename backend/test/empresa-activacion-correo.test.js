const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');

const correos = [];
const consultas = [];
const cedula = '12345678';
let falloCorreo = false;
let primerIngreso = 1;
const connection = {
  beginTransaction(callback) { callback(null); },
  query(sql, values, callback) {
    consultas.push({ sql, values });
    if (sql.includes('SELECT e.id_empresa')) {
      return callback(null, [{ id_empresa: 8, id_usuario: 7, estado: 'Pendiente', razon_social: 'Empresa de prueba', correo: 'prueba@example.com', cedula }]);
    }
    return callback(null, { affectedRows: 1 });
  },
  commit(callback) { callback(null); },
  rollback(callback) { callback(); },
  release() {},
};

const mock = (path, exports) => {
  const resolved = require.resolve(path);
  require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};
mock('../db', {
  getConnection: (callback) => callback(null, connection),
  query: (_sql, _values, callback) => callback(null, [{ estado: 'Activa', activo: 1, primer_ingreso: primerIngreso, razon_social: 'Empresa de prueba', correo: 'prueba@example.com', cedula }]),
});
mock('../middleware/auth', {
  requireStaffAccess: (_req, _res, next) => next(),
  requireCoordinatorAccess: (_req, _res, next) => next(),
  requireAuthentication: (_req, _res, next) => next(),
  requireCompletedFirstLogin: (_req, _res, next) => next(),
  requireCompany: (_req, _res, next) => next(),
});
mock('../services/correo', {
  enviarCorreo: async (correo) => { correos.push(correo); if (falloCorreo) throw new Error('SMTP no disponible'); return true; },
  plantillaCorreo: ({ detalle }) => detalle,
  escaparHtml: (valor) => String(valor),
});

test('la activación informa la cédula como contraseña temporal', async () => {
  const urlOriginal = process.env.FRONTEND_URL;
  delete process.env.FRONTEND_URL;
  const app = express();
  app.use('/empresas', require('../routes/empresas'));
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/empresas/8/activar`, { method: 'PATCH' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).correo_enviado, true);
    const update = consultas.find(({ sql }) => sql.includes('UPDATE usuarios SET contrasena'));
    assert.ok(bcrypt.compareSync(cedula, update.values[0]));
    assert.equal(correos.length, 1);
    assert.match(correos[0].texto, /Contraseña temporal \(cédula registrada\): 12345678/);
    assert.match(correos[0].html, /Contraseña temporal \(cédula registrada\):<\/strong> 12345678/);
    assert.match(correos[0].texto, /primer ingreso.*cambiar la contraseña/);
    assert.match(correos[0].texto, /Ingresa al sistema: https:\/\/gestion-practicas-poli\.netlify\.app\//);
    assert.match(correos[0].html, /href="https:\/\/gestion-practicas-poli\.netlify\.app\/"[^>]*>Ingresar al sistema<\/a>/);
    falloCorreo = true;
    const fallido = await fetch(`http://127.0.0.1:${server.address().port}/empresas/8/activar`, { method: 'PATCH' });
    const detalle = await fallido.json();
    assert.equal(fallido.status, 200);
    assert.equal(detalle.correo_enviado, false);
    assert.match(detalle.mensaje, /no se pudo confirmar/);
    const reenvioFallido = await fetch(`http://127.0.0.1:${server.address().port}/empresas/8/reenviar-habilitacion`, { method: 'POST' });
    assert.equal(reenvioFallido.status, 503);
    falloCorreo = false;
    const reenvio = await fetch(`http://127.0.0.1:${server.address().port}/empresas/8/reenviar-habilitacion`, { method: 'POST' });
    assert.equal(reenvio.status, 200);
    assert.match(correos.at(-1).html, /href="https:\/\/gestion-practicas-poli\.netlify\.app\/"/);
    process.env.FRONTEND_URL = 'https://sistema.example.test/';
    assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/empresas/8/reenviar-habilitacion`, { method: 'POST' })).status, 200);
    assert.match(correos.at(-1).html, /href="https:\/\/sistema\.example\.test\/"/);
    process.env.FRONTEND_URL = 'javascript:alert(1)';
    assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/empresas/8/reenviar-habilitacion`, { method: 'POST' })).status, 503);
    primerIngreso = 0;
    const bloqueado = await fetch(`http://127.0.0.1:${server.address().port}/empresas/8/reenviar-habilitacion`, { method: 'POST' });
    assert.equal(bloqueado.status, 409);
  } finally {
    if (urlOriginal === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = urlOriginal;
    await new Promise((resolve) => server.close(resolve));
  }
});
