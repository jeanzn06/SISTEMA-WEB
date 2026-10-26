const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const offers = new Map([
  ['1', { empresa: 10, vinculada: false }],
  ['2', { empresa: 20, vinculada: false }],
  ['3', { empresa: 10, vinculada: true }],
]);
const calls = [];
const dbPath = require.resolve('../db');
const authPath = require.resolve('../middleware/auth');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    query(sql, values, callback) {
      calls.push({ sql, values });
      if (!sql.startsWith('DELETE FROM ofertas')) throw new Error('Consulta inesperada');
      const offer = offers.get(String(values[0]));
      if (!offer || (values.length > 1 && offer.empresa !== values[1])) return callback(null, { affectedRows: 0 });
      if (offer.vinculada) return callback({ code: 'ER_ROW_IS_REFERENCED_2' });
      offers.delete(String(values[0]));
      return callback(null, { affectedRows: 1 });
    },
  },
};
const authenticate = (req, res, next) => {
  const sessions = {
    'Bearer empresa': { id_rol: 2, id_empresa: 10 },
    'Bearer otra': { id_rol: 2, id_empresa: 20 },
    'Bearer coordinador': { id_rol: 1 },
    'Bearer asesor': { id_rol: 4 },
    'Bearer estudiante': { id_rol: 3 },
    'Bearer primer-ingreso': { id_rol: 2, id_empresa: 10, primer_ingreso: true },
  };
  req.auth = sessions[req.get('authorization')];
  if (!req.auth) return res.status(401).json({ error: 'Sesión inválida' });
  return next();
};
const completed = (req, res, next) => req.auth.primer_ingreso
  ? res.status(403).json({ error: 'Debes cambiar tu contraseña antes de continuar.' })
  : next();
const pass = (req, res, next) => next();
require.cache[authPath] = {
  id: authPath,
  filename: authPath,
  loaded: true,
  exports: {
    requireAuthentication: authenticate,
    requireCompletedFirstLogin: completed,
    requireStaffAccess: pass,
    requireCompany: pass,
  },
};

const app = express();
app.use(express.json());
app.use('/ofertas', require('../routes/ofertas'));

test('eliminación de ofertas respeta propiedad, roles y registros relacionados', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}/ofertas`;
  const remove = (id, token) => fetch(`${base}/${id}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  try {
    assert.equal((await remove(1)).status, 401);
    assert.equal((await remove(1, 'primer-ingreso')).status, 403);
    assert.equal((await remove(1, 'estudiante')).status, 403);
    assert.equal(calls.length, 0);

    assert.equal((await remove(2, 'empresa')).status, 404);
    assert.ok(offers.has('2'));
    assert.match(calls.at(-1).sql, /id_empresa = \?/);
    assert.deepEqual(calls.at(-1).values, ['2', 10]);

    const linked = await remove(3, 'empresa');
    assert.equal(linked.status, 409);
    assert.match((await linked.json()).error, /registros relacionados/);
    assert.ok(offers.has('3'));
    assert.equal((await remove(1, 'empresa')).status, 200);
    assert.equal((await remove(1, 'empresa')).status, 404);

    assert.equal((await remove(2, 'coordinador')).status, 200);
    offers.set('4', { empresa: 20, vinculada: false });
    assert.equal((await remove(4, 'asesor')).status, 200);
    offers.set('5', { empresa: 20, vinculada: false });
    assert.equal((await remove(5, 'otra')).status, 200);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
