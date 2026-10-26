const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');

let usuario = { activo: 1, primer_ingreso: 1, contrasena: bcrypt.hashSync('1234567890', 4) };
let actualizaciones = 0;
const mock = (path, exports) => {
  const resolved = require.resolve(path);
  require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};
mock('../db', {
  query(sql, values, callback) {
    if (sql.startsWith('SELECT id_usuario, contrasena')) return callback(null, [usuario]);
    if (sql.startsWith('UPDATE usuarios SET contrasena')) {
      actualizaciones += 1;
      assert.equal(bcrypt.compareSync('abcdefghijklmnop', values[0]), false);
      return callback(null, { affectedRows: 1 });
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  },
});
const continuar = (_req, _res, next) => next();
mock('../middleware/auth', {
  requireAuthentication: (req, _res, next) => { req.auth = { id_usuario: 1, token: 'test' }; next(); },
  requireCompletedFirstLogin: continuar,
  requireCoordinator: continuar,
  createSession: () => 'test',
  completeFirstLogin: () => {},
  destroySession: () => {},
});

test('valida límites de contraseña y conserva el acceso a claves antiguas', async () => {
  const app = express();
  app.use(express.json());
  app.use('/usuarios', require('../routes/usuarios'));
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const cambiar = (actual, nueva, id = 1) => fetch(`http://127.0.0.1:${server.address().port}/usuarios/${id}/contrasena`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contrasena_actual: actual, nueva_contrasena: nueva }),
  });
  try {
    for (const [actual, nueva, codigo] of [
      ['', 'abcdef', 400],
      ['1234567890', 'abcde', 400],
      ['1234567890', 'abcdefghijklmnop', 400],
      ['12345678901', 'abcdef', 400],
      ['1234567890', '1234567890', 400],
      ['0000000000', 'abcdef', 401],
    ]) {
      assert.equal((await cambiar(actual, nueva)).status, codigo);
    }
    assert.equal((await cambiar('1234567890', 'abcdef', 2)).status, 403);
    assert.equal(actualizaciones, 0);
    assert.equal((await cambiar('1234567890', 'abcdefghijklmno')).status, 200);
    usuario = { activo: 1, primer_ingreso: 0, contrasena: bcrypt.hashSync('clave-antigua-larga', 4) };
    assert.equal((await cambiar('clave-antigua-larga', 'abcdef')).status, 200);
    assert.equal(actualizaciones, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
