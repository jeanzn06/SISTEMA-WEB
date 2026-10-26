const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const programas = require('../utils/programas.json');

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
      if (sql.includes('SELECT id_lider')) return callback(null, [{ id_lider: 1 }]);
      if (sql.includes('SELECT id_empresa, programa_academico')) return callback(null, [{ id_empresa: 1, programa_academico: 'Cualquier programa', fecha_inicio: '2020-01-01' }]);
      if (sql.includes('INSERT INTO ofertas')) return callback(null, { insertId: 1 });
      if (sql.includes('UPDATE ofertas')) return callback(null, { affectedRows: 1 });
      throw new Error(`Consulta inesperada: ${sql}`);
    },
  },
};
const authenticate = (req, res, next) => {
  req.auth = { id_rol: 1, id_empresa: 1 };
  next();
};
const pass = (req, res, next) => next();
require.cache[authPath] = {
  id: authPath,
  filename: authPath,
  loaded: true,
  exports: {
    requireAuthentication: authenticate,
    requireCompletedFirstLogin: pass,
    requireStaffAccess: authenticate,
    requireCompany: pass,
  },
};

const app = express();
app.use(express.json());
app.use('/ofertas', require('../routes/ofertas'));

test('crear y editar ofertas solo acepta programas autorizados', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}/ofertas`;
  const common = { id_empresa: 1, id_lider: 1, id_area: 1, titulo: 'Oferta', perfil: 'Programador', prioridad: 'Normal' };
  const request = (method, program, fields = {}) => fetch(`${base}${method === 'PUT' ? '/1' : ''}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...common, programa_academico: program, ...fields }),
  });

  try {
    for (const method of ['POST', 'PUT']) {
      for (const program of [null, '', 'Tecnología en Electrónica']) {
        calls.length = 0;
        const response = await request(method, program);
        assert.equal(response.status, 400);
        assert.match((await response.json()).error, /programa académico admitido/);
        assert.equal(calls.length, 0);
      }
      for (const program of [...programas, ...(method === 'PUT' ? ['Cualquier programa'] : [])]) {
        calls.length = 0;
        assert.equal((await request('POST', 'Cualquier programa')).status, 400);
        assert.equal((await request('POST', programas[0], { fecha_inicio: '2020-01-01' })).status, 400);
        assert.equal((await request('PUT', programas[0], { fecha_inicio: '2019-01-01' })).status, 400);
        assert.equal((await request('PUT', programas[0], { fecha_inicio: '2020-01-01' })).status, 200);
        calls.length = 0;
        const response = await request(method, program);
        assert.equal(response.status, method === 'POST' ? 201 : 200);
        assert.ok(calls.some(({ sql, values }) => /INSERT INTO ofertas|UPDATE ofertas/.test(sql) && values.includes(program)));
      }
      for (const fields of [{ ciudad: '' }, { ciudad: 'x'.repeat(101) }, { cupos: 0 }, { fecha_inicio: '2026-02-30' }]) {
        calls.length = 0;
        const response = await request(method, programas[0], fields);
        assert.equal(response.status, 400);
        assert.equal(calls.length, 0);
      }
      for (const fields of [
        { titulo: 'AB' },
        { perfil: 'x'.repeat(101) },
        { descripcion: 'x' },
        { funciones: 'x' },
        { experiencia: 'x'.repeat(151) },
        { herramientas: 'x'.repeat(256) },
        { prioridad: 'Urgente' },
        { genero: 'No válido' },
      ]) {
        calls.length = 0;
        const response = await request(method, programas[0], fields);
        assert.equal(response.status, 400);
        assert.equal(calls.length, 0);
      }
    }
    calls.length = 0;
    assert.equal((await request('POST', programas[0])).status, 201);
    let write = calls.find(({ sql }) => sql.includes('INSERT INTO ofertas'));
    assert.ok(write.values.includes('Medellín'));
    assert.deepEqual(write.values.slice(-3), [1, 'Medellín', null]);
    assert.match(write.sql, /DATE_ADD\(CURDATE\(\), INTERVAL 7 DAY\)/);

    for (const fields of [{ ciudad: 'Rionegro' }, { ciudad: 'Medellin' }, { cupos: 3 }]) {
      calls.length = 0;
      assert.equal((await request('POST', programas[0], fields)).status, 400);
      assert.equal(calls.length, 0);
    }
    calls.length = 0;
    assert.equal((await request('POST', programas[0], { ciudad: ' Medellín ', cupos: 1, fecha_inicio: '2027-01-04' })).status, 201);
    write = calls.find(({ sql }) => sql.includes('INSERT INTO ofertas'));
    assert.deepEqual(write.values.slice(-3), [1, 'Medellín', '2027-01-04']);

    calls.length = 0;
    assert.equal((await request('PUT', programas[0], { ciudad: ' Rionegro ', cupos: 3, fecha_inicio: '2027-01-04' })).status, 200);
    write = calls.find(({ sql }) => sql.includes('UPDATE ofertas'));
    assert.ok(write.values.includes('Rionegro'));
    assert.ok(write.values.includes(3));
    assert.ok(write.values.includes('2027-01-04'));
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
