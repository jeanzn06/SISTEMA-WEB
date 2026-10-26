const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const db = require('../db');

test('ofertas vencen, pausas conservan plazo y contratación cierra sin borrar historial', async () => {
  const connection = await new Promise((resolve, reject) => db.getConnection((err, conn) => err ? reject(err) : resolve(conn)));
  const query = (sql, params = []) => new Promise((resolve, reject) => connection.query(sql, params, (err, result) => err ? reject(err) : resolve(result)));
  const dbPath = require.resolve('../db');
  const authPath = require.resolve('../middleware/auth');
  const originalDb = require.cache[dbPath];
  const originalAuth = require.cache[authPath];
  const passthrough = (_req, _res, next) => next();
  const empresa = (req, _res, next) => { req.auth = { id_rol: 2, id_empresa: 1, id_usuario: 1 }; next(); };
  const transactionConnection = {
    query: connection.query.bind(connection),
    beginTransaction: connection.beginTransaction.bind(connection),
    rollback: connection.rollback.bind(connection),
    commit: connection.commit.bind(connection),
    release: () => {},
  };
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {
    query: connection.query.bind(connection),
    getConnection: (callback) => callback(null, transactionConnection),
  } };
  require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: {
    requireAuthentication: empresa, requireCompletedFirstLogin: passthrough,
    requireCompany: passthrough, requireStaffAccess: (req, _res, next) => { req.auth = { id_rol: 1, id_usuario: 1 }; next(); },
  } };
  const vigenciaPath = require.resolve('../utils/vigenciaOfertas');
  delete require.cache[vigenciaPath];
  let server;
  try {
    await query(`CREATE TEMPORARY TABLE ofertas (
      id_oferta INT PRIMARY KEY, id_empresa INT, id_area INT, id_lider INT,
      titulo VARCHAR(150), estado VARCHAR(25), fecha_publicacion DATE, fecha_inicio DATE,
      programa_academico VARCHAR(150),
      vence_en DATETIME, pausa_iniciada_en DATETIME, motivo_cierre VARCHAR(20)
    )`);
    await query('CREATE TEMPORARY TABLE empresas (id_empresa INT PRIMARY KEY, razon_social VARCHAR(150), id_usuario INT)');
    await query('CREATE TEMPORARY TABLE areas (id_area INT PRIMARY KEY, nombre VARCHAR(150))');
    await query('CREATE TEMPORARY TABLE lideres (id_lider INT PRIMARY KEY, nombres VARCHAR(150), correo VARCHAR(150))');
    await query('CREATE TEMPORARY TABLE postulaciones (id_postulacion INT PRIMARY KEY, id_oferta INT, id_hv INT, estado VARCHAR(40), enviado_empresa INT)');
    await query('CREATE TEMPORARY TABLE hojas_vida (id_hv INT PRIMARY KEY, id_estudiante INT)');
    await query('CREATE TEMPORARY TABLE estudiantes (id_estudiante INT PRIMARY KEY, id_usuario INT)');
    await query('CREATE TEMPORARY TABLE usuarios (id_usuario INT PRIMARY KEY, nombres VARCHAR(150), correo VARCHAR(150))');
    await query('CREATE TEMPORARY TABLE seguimiento (id_seguimiento INT PRIMARY KEY AUTO_INCREMENT, id_postulacion INT, estado VARCHAR(40), fecha_cambio DATETIME, observacion TEXT, id_usuario_responsable INT)');
    await query('CREATE TEMPORARY TABLE notificaciones (id_usuario INT, mensaje TEXT, tipo VARCHAR(100))');
    await query("INSERT INTO empresas VALUES (1, 'Empresa', 4)");
    await query("INSERT INTO areas VALUES (1, 'Sistemas')");
    await query(`INSERT INTO ofertas VALUES
      (1,1,1,NULL,'Prueba','Pendiente de aprobación',CURDATE(),CURDATE(),'Cualquier programa',NULL,NULL,NULL),
      (2,1,1,NULL,'Vencida','Disponible',CURDATE(),CURDATE(),'Cualquier programa',DATE_SUB(NOW(), INTERVAL 1 SECOND),NULL,NULL),
      (3,1,1,NULL,'Pausada','Pausada',CURDATE(),CURDATE(),'Cualquier programa',DATE_SUB(NOW(), INTERVAL 1 DAY),DATE_SUB(NOW(), INTERVAL 2 DAY),NULL)`);
    const app = express();
    app.use(express.json());
    app.use('/ofertas', require('../routes/ofertas'));
    app.use('/postulaciones', require('../routes/postulaciones'));
    app.use('/seguimiento', require('../routes/seguimiento'));
    app.use('/envios', require('../routes/envios'));
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const url = `http://127.0.0.1:${server.address().port}/ofertas`;
    const patch = (id, path, body) => fetch(`${url}/${id}/${path}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
    });

    assert.equal((await patch(1, 'revision', { estado: 'Disponible' })).status, 200);
    let rows = await query('SELECT estado, TIMESTAMPDIFF(SECOND, NOW(), vence_en) AS segundos FROM ofertas WHERE id_oferta = 1');
    assert.equal(rows[0].estado, 'Disponible');
    assert.ok(rows[0].segundos >= 1295990 && rows[0].segundos <= 1296000);
    assert.equal((await fetch(url)).status, 200);
    rows = await query('SELECT estado, motivo_cierre FROM ofertas WHERE id_oferta = 2');
    assert.deepEqual({ ...rows[0] }, { estado: 'Cerrada', motivo_cierre: 'Vencimiento' });

    assert.equal((await patch(3, 'estado', { estado: 'Disponible' })).status, 200);
    rows = await query('SELECT TIMESTAMPDIFF(SECOND, NOW(), vence_en) AS segundos FROM ofertas WHERE id_oferta = 3');
    assert.ok(rows[0].segundos >= 86390 && rows[0].segundos <= 86400);
    assert.equal((await patch(1, 'estado', { estado: 'Pausada' })).status, 200);
    assert.equal((await patch(1, 'estado', { estado: 'Disponible' })).status, 200);

    await query("INSERT INTO usuarios VALUES (4, 'Estudiante', 'prueba@example.com')");
    await query('INSERT INTO estudiantes VALUES (5, 4)');
    await query('INSERT INTO hojas_vida VALUES (6, 5)');
    await query("INSERT INTO postulaciones VALUES (10, 1, 6, 'Entrevista', 1), (11, 3, 6, 'Entrevista', 1)");
    const seguimiento = await fetch(`http://127.0.0.1:${server.address().port}/seguimiento`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_postulacion: 10, estado: 'Proceso de contratación' }),
    });
    assert.equal(seguimiento.status, 201);
    rows = await query('SELECT estado, motivo_cierre FROM ofertas WHERE id_oferta = 1');
    assert.deepEqual({ ...rows[0] }, { estado: 'Cerrada', motivo_cierre: 'Contratación' });
    assert.equal((await query('SELECT estado FROM postulaciones WHERE id_postulacion = 10'))[0].estado, 'Proceso de contratación');
    assert.equal((await patch(1, 'republicar')).status, 200);
    assert.equal((await patch(1, 'republicar')).status, 409);
    assert.equal((await patch(1, 'revision', { estado: 'Disponible' })).status, 200);
    rows = await query('SELECT estado, motivo_cierre, TIMESTAMPDIFF(SECOND, NOW(), vence_en) AS segundos FROM ofertas WHERE id_oferta = 1');
    assert.equal(rows[0].estado, 'Disponible');
    assert.equal(rows[0].motivo_cierre, null);
    assert.ok(rows[0].segundos >= 1295990);
    const postulacion = await fetch(`http://127.0.0.1:${server.address().port}/postulaciones/11`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estado: 'Contratado' }),
    });
    assert.equal(postulacion.status, 200);
    rows = await query('SELECT estado, motivo_cierre FROM ofertas WHERE id_oferta = 3');
    assert.deepEqual({ ...rows[0] }, { estado: 'Cerrada', motivo_cierre: 'Contratación' });
    assert.equal((await query('SELECT COUNT(*) AS cantidad FROM postulaciones'))[0].cantidad, 2);
    assert.equal((await query('SELECT COUNT(*) AS cantidad FROM seguimiento'))[0].cantidad, 2);
    await query("UPDATE ofertas SET estado = 'Disponible', vence_en = DATE_SUB(NOW(), INTERVAL 1 SECOND) WHERE id_oferta = 1");
    const envioVencido = await fetch(`http://127.0.0.1:${server.address().port}/envios`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_oferta: 1, ids_hv: [6] }),
    });
    assert.equal(envioVencido.status, 409);
    assert.match((await envioVencido.json()).error, /aprobadas y activas/);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    for (const table of ['notificaciones', 'seguimiento', 'usuarios', 'estudiantes', 'hojas_vida', 'postulaciones', 'lideres', 'areas', 'empresas', 'ofertas']) {
      await query(`DROP TEMPORARY TABLE IF EXISTS ${table}`);
    }
    connection.release();
    require.cache[dbPath] = originalDb;
    if (originalAuth) require.cache[authPath] = originalAuth;
    else delete require.cache[authPath];
    delete require.cache[vigenciaPath];
    await new Promise((resolve) => db.end(resolve));
  }
});
