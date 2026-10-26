const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const calls = [];
let failure = null;
let duplicado = false;
let releases = 0;
let rollbacks = 0;
const correos = [];
let fallaCorreoEmpresa = false;
let empresaEncontrada = null;
const dbPath = require.resolve('../db');
const connection = {
  beginTransaction(callback) {
    callback(failure === 'begin' ? new Error('transaction error') : null);
  },
  query(sql, values, callback) {
    calls.push({ sql, values });
    if (failure === 'insert' && sql.includes('INSERT INTO empresas')) return callback(new Error('insert error'));
    if (sql.includes('SELECT id_rol FROM roles')) return callback(null, [{ id_rol: 2 }]);
    if (sql.includes('SELECT u.id_usuario FROM usuarios')) return callback(null, duplicado ? [{ id_usuario: 7 }] : []);
    if (sql.includes('INSERT INTO usuarios')) return callback(null, { insertId: 7 });
    if (sql.includes('INSERT INTO empresas')) return callback(null, { insertId: 8 });
    if (sql.includes('INSERT INTO lideres')) return callback(null, { insertId: 9 });
    if (sql.includes('SELECT id_usuario') && sql.includes('FROM empresas')) return callback(null, [{ id_usuario: 7 }]);
    if (sql.includes('UPDATE empresas') || sql.includes('UPDATE lideres')) return callback(null, { affectedRows: 1 });
    throw new Error(`Consulta inesperada: ${sql}`);
  },
  commit(callback) {
    callback(failure === 'commit' ? new Error('commit error') : null);
  },
  rollback(callback) {
    rollbacks += 1;
    callback();
  },
  release() {
    releases += 1;
  },
};
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    getConnection(callback) {
      if (failure === 'connection') return callback(new Error('connection error'));
      return callback(null, connection);
    },
    query(sql, values, callback) {
      calls.push({ sql, values });
      return callback(null, sql.includes('WHERE') && sql.includes('FROM empresas e') && empresaEncontrada ? [empresaEncontrada] : []);
    },
  },
};

const correoPath = require.resolve('../services/correo');
require.cache[correoPath] = {
  id: correoPath,
  filename: correoPath,
  loaded: true,
  exports: {
    enviarCorreo: async (correo) => {
      correos.push(correo);
      if (fallaCorreoEmpresa && correo.asunto === 'Registro de empresa recibido') return false;
      return true;
    },
    plantillaCorreo: () => '',
    escaparHtml: (value) => value,
  },
};

const app = express();
app.use(express.json());
app.use('/empresas', require('../routes/empresas'));
app.use('/contactos', require('../routes/contactos'));

const registroValido = {
  nit: '900123456-8',
  razon_social: 'Empresa de prueba',
  sector: 'Desarrollo de software',
  direccion: 'Calle 10 # 20-30',
  telefono: '604 444 5566',
  pagina_web: 'empresa.com',
  nombres_lider: 'Contacto de prueba',
  cargo_lider: 'Coordinación',
  correo: 'contacto@empresa.com',
  correo_lider: 'contacto@empresa.com',
  telefono_lider: '300 123 4567',
  cedula: '12345678',
};

test('el registro valida todos los campos requeridos antes de acceder a la base de datos', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const endpoint = `http://127.0.0.1:${server.address().port}/empresas`;
  const enviar = (body) => fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  try {
    const requiredFields = [
      'nit',
      'razon_social',
      'sector',
      'direccion',
      'telefono',
      'nombres_lider',
      'cargo_lider',
      'correo',
      'telefono_lider',
      'cedula',
    ];
    for (const field of requiredFields) {
      calls.length = 0;
      const body = { ...registroValido, [field]: '   ' };
      const response = await enviar(body);
      assert.equal(response.status, 400, `${field} debe ser obligatorio`);
      assert.match((await response.json()).error, /obligatorio/i);
      assert.equal(calls.length, 0, 'los datos inválidos no deben iniciar consultas');
    }

    for (const [field, value] of [
      ['nit', '12345678901'],
      ['nit', '123abc'],
      ['nit', '-'],
      ['razon_social', 'A'],
      ['razon_social', 'E'.repeat(151)],
      ['sector', 'IT'],
      ['sector', 'S'.repeat(151)],
      ['direccion', 'Cll'],
      ['direccion', 'D'.repeat(201)],
      ['nombres_lider', 'AB'],
      ['nombres_lider', 'N'.repeat(121)],
      ['nombres_lider', 'Nombre 2'],
      ['nombres_lider', 'Nombre ٢'],
      ['cargo_lider', 'X'],
      ['cargo_lider', 'C'.repeat(71)],
      ['cargo_lider', 'Cargo 2'],
      ['correo', 'correo-no-valido'],
      ['correo', 'a@b'],
      ['correo', `a${'b'.repeat(146)}@c.co`],
      ['cedula', '1234'],
      ['telefono', '123'],
      ['telefono_lider', 'abc'],
      ['pagina_web', 'http://'],
      ['pagina_web', `https://${'a'.repeat(250)}.com`],
    ]) {
      calls.length = 0;
      const response = await enviar({ ...registroValido, [field]: value });
      assert.equal(response.status, 400, `${field} debe validarse`);
      assert.equal(calls.length, 0, 'los datos inválidos no deben iniciar consultas');
    }

    calls.length = 0;
    correos.length = 0;
    const response = await enviar(registroValido);
    assert.equal(response.status, 201);
    const resultado = await response.json();
    assert.equal(resultado.estado, 'Pendiente');
    assert.deepEqual(resultado.correos_enviados, { coordinacion: true, empresa: true });
    assert.ok(correos.some((correo) => correo.para === registroValido.correo && correo.asunto === 'Registro de empresa recibido'));
    assert.ok(correos.some((correo) => correo.asunto === 'Nueva empresa pendiente de habilitación'));
    const companyInsert = calls.find(({ sql }) => sql.includes('INSERT INTO empresas'));
    const leaderInsert = calls.find(({ sql }) => sql.includes('INSERT INTO lideres'));
    assert.ok(companyInsert);
    assert.ok(leaderInsert);
    assert.ok(companyInsert.values.includes('https://empresa.com'));
    assert.ok(leaderInsert.values.includes('Coordinación'));
    assert.equal(releases, 1, 'la conexión se libera después del registro');

    fallaCorreoEmpresa = true;
    const responseSinCorreo = await enviar(registroValido);
    assert.equal(responseSinCorreo.status, 201);
    const resultadoSinCorreo = await responseSinCorreo.json();
    assert.equal(resultadoSinCorreo.correos_enviados.empresa, false);
    assert.equal(resultadoSinCorreo.correos_enviados.coordinacion, true);
    assert.match(resultadoSinCorreo.mensaje, /no se pudo enviar el correo a empresa/i);
    assert.match(resultadoSinCorreo.mensaje, /no necesitas registrarla de nuevo/i);
    fallaCorreoEmpresa = false;

    for (const [nit, esperado] of [
      ['1', '1'],
      ['123456789', '123456789'],
      ['9001234560', '900123456-0'],
      ['900.123.456-8', '900123456-8'],
    ]) {
      calls.length = 0;
      const validResponse = await enviar({ ...registroValido, nit });
      assert.equal(validResponse.status, 201, nit);
      assert.ok(calls.find(({ sql }) => sql.includes('INSERT INTO empresas')).values.includes(esperado));
      const lookup = calls.find(({ sql }) => sql.includes('SELECT u.id_usuario FROM usuarios'));
      assert.match(lookup.sql, /REPLACE\(REPLACE\(REPLACE\(e\.nit/);
      assert.equal(lookup.values[2], nit.replace(/\D/g, ''));
    }

    duplicado = true;
    calls.length = 0;
    const duplicateResponse = await enviar({ ...registroValido, nit: '9001234568' });
    assert.equal(duplicateResponse.status, 409);
    assert.ok(!calls.some(({ sql }) => sql.includes('INSERT INTO empresas')));
    duplicado = false;

    calls.length = 0;
    const verificar = (body) => fetch(`${endpoint}/verificar-actualizacion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const verifyResponse = await verificar({ tipo: 'nit', valor: '900.123.456-8' });
    assert.equal(verifyResponse.status, 401);
    assert.match(calls[0].sql, /REPLACE\(REPLACE\(REPLACE\(e\.nit/);
    assert.equal(calls[0].values[0], '9001234568');

    empresaEncontrada = { id_empresa: 8, razon_social: 'Empresa de prueba' };
    for (const [tipo, valor, esperado, condicion] of [
      ['nit', '900.123.456-8', '9001234568', /REPLACE\(REPLACE\(REPLACE\(e\.nit/],
      ['correo', ' CONTACTO@EMPRESA.COM ', 'contacto@empresa.com', /LOWER\(u\.correo\)/],
      ['cedula', '12345678', '12345678', /u\.cedula = \?/],
    ]) {
      calls.length = 0;
      const resultado = await verificar({ tipo, valor });
      assert.equal(resultado.status, 200);
      assert.match(calls[0].sql, condicion);
      assert.deepEqual(calls[0].values, [esperado]);
      const { updateToken } = await resultado.json();
      assert.match(updateToken, /^[a-f0-9]{64}$/);
      const actualizar = () => fetch(`${endpoint}/8`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `CompanyUpdate ${updateToken}` },
        body: JSON.stringify({
          razon_social: 'Empresa de prueba', sector: 'Educación', direccion: 'Calle 10 20-30',
          telefono: '3001234567', pagina_web: '',
          contacto: { nombres: 'Ana Pérez', cargo: 'Gerente', telefono: '3001234567' },
        }),
      });
      calls.length = 0;
      assert.equal((await actualizar()).status, 200);
      assert.ok(calls.some(({ sql }) => sql.includes('UPDATE empresas')));
      assert.ok(calls.some(({ sql }) => sql.includes('UPDATE lideres')));
      assert.equal((await actualizar()).status, 401);
    }
    empresaEncontrada = null;
    for (const body of [
      { tipo: 'otro', valor: '12345678' },
      { tipo: 'nit', valor: '' },
      { tipo: 'nit', valor: 'texto' },
      { tipo: 'correo', valor: 'invalido' },
      { tipo: 'cedula', valor: '1234' },
    ]) {
      calls.length = 0;
      assert.equal((await verificar(body)).status, 400);
      assert.equal(calls.length, 0);
    }

    calls.length = 0;
    const loginResponse = await fetch(`http://127.0.0.1:${server.address().port}/contactos/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nit: '9001234568', correo: registroValido.correo, contrasena: 'prueba' }),
    });
    assert.equal(loginResponse.status, 401);
    assert.match(calls[0].sql, /REPLACE\(REPLACE\(REPLACE\(e\.nit/);
    assert.equal(calls[0].values[0], '9001234568');

    for (const [mode, expectedRollbacks, expectedReleases] of [
      ['connection', 0, 0],
      ['begin', 0, 1],
      ['insert', 1, 1],
      ['commit', 1, 1],
    ]) {
      failure = mode;
      calls.length = 0;
      releases = 0;
      rollbacks = 0;
      const failedResponse = await enviar(registroValido);
      assert.equal(failedResponse.status, 500, mode);
      assert.match((await failedResponse.json()).error, /registr/i);
      assert.equal(rollbacks, expectedRollbacks, mode);
      assert.equal(releases, expectedReleases, mode);
    }
  } finally {
    failure = null;
    duplicado = false;
    fallaCorreoEmpresa = false;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
