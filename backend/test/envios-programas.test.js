const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

let estado = 'Aprobada';
let completo = true;
let commits = 0;
const resume = { informacion_general: {
  nombres: 'Prueba', apellidos: 'Estudiante', documento: '12345678', fecha_nacimiento: '2000-01-01',
  estado_civil: 'Soltero', direccion: 'Calle 1', celular: '3001234567', correo: 'prueba@example.test',
  programa_academico: 'Ingeniería Informática',
}, perfil_practicante: {}, fecha_elaboracion: '2026-01-01' };
const connection = {
  beginTransaction: (cb) => cb(),
  commit: (cb) => { commits++; cb(); },
  rollback: (cb) => cb(),
  release: () => {},
  query(sql, values, callback) {
    if (sql.includes('FROM ofertas o')) return callback(null, [{ titulo: 'Oferta', estado: 'Disponible', vencida: 0, programa_academico: 'Tecnología en Sistematización de Datos', razon_social: 'Empresa', correo: 'empresa@example.test' }]);
    if (sql.includes('FROM hojas_vida hv')) return callback(null, [{ id_hv: 1, datos_formulario: completo ? resume : {}, estado_revision: estado, id_usuario: 3, estudiante: 'Estudiante Prueba' }]);
    if (sql.includes('FROM postulaciones')) return callback(null, []);
    if (sql.includes('INSERT INTO postulaciones')) return callback(null, { insertId: 7 });
    if (sql.includes('INSERT INTO envios')) return callback(null, { insertId: 9 });
    if (sql.includes('UPDATE postulaciones')) return callback(null, { affectedRows: 1 });
    if (sql.includes('INSERT INTO')) return callback(null, { affectedRows: 1 });
    throw new Error(`Consulta inesperada: ${sql}`);
  },
};
const mock = (path, value) => {
  const resolved = require.resolve(path);
  require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: value };
};
mock('../db', { getConnection: (cb) => cb(null, connection) });
const auth = (req, res, next) => { req.auth = { id_usuario: 1, id_rol: 1 }; next(); };
mock('../middleware/auth', { requireAuthentication: auth, requireCompletedFirstLogin: (req, res, next) => next(), requireCompany: (req, res, next) => next(), requireStaffAccess: auth });
mock('../utils/generarHojaVidaPdf', async () => Buffer.from('PDF simulado'));
mock('../services/correo', { enviarCorreo: async () => true, plantillaCorreo: () => '', escaparHtml: (v) => v });
const app = express();
app.use(express.json());
app.use('/envios', require('../routes/envios'));

test('permite enviar entre programas distintos sin omitir otras validaciones', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const enviar = () => fetch(`http://127.0.0.1:${server.address().port}/envios`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id_oferta: 1, ids_hv: [1] }),
  });
  try {
    assert.equal((await enviar()).status, 201);
    assert.equal(commits, 1);
    estado = 'Pendiente';
    assert.equal((await enviar()).status, 409);
    estado = 'Aprobada';
    completo = false;
    assert.equal((await enviar()).status, 409);
    assert.equal(commits, 1);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
