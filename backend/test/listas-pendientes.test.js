const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const ExcelJS = require('exceljs');

const pendientes = new Map();
const cuentas = [];
let siguiente = 1;
const connection = {
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
  async execute(sql, values) {
    if (sql.includes('FROM roles')) return [[{ id_rol: 3 }]];
    if (sql.includes('FROM usuarios')) return [[]];
    if (sql.includes('INSERT INTO usuarios')) {
      cuentas.push(values);
      return [{ insertId: cuentas.length }];
    }
    if (sql.includes('INSERT INTO estudiantes')) return [{ affectedRows: 1 }];
    if (sql.includes('INSERT INTO listas_estudiantes_pendientes')) {
      const id = siguiente++;
      pendientes.set(id, { semestre: values[0], datos: values[1] });
      return [{ insertId: id }];
    }
    if (sql.includes('SELECT id_pendiente FROM listas_estudiantes_pendientes')) {
      return [[...pendientes].filter(([id, row]) => row.semestre === values[0] && values.slice(1).includes(id)).map(([id]) => ({ id_pendiente: id }))];
    }
    if (sql.includes('SELECT id_pendiente, datos FROM listas_estudiantes_pendientes')) {
      const id = Number(values[0]);
      return [pendientes.has(id) ? [{ id_pendiente: id, datos: pendientes.get(id).datos }] : []];
    }
    if (sql.includes('UPDATE listas_estudiantes_pendientes')) {
      pendientes.set(Number(values[2]), { semestre: values[0], datos: values[1] });
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('DELETE FROM listas_estudiantes_pendientes')) {
      if (sql.includes('WHERE semestre = ?')) {
        let eliminados = 0;
        values.slice(1).forEach((id) => {
          if (pendientes.has(id) && pendientes.get(id).semestre === values[0]) {
            pendientes.delete(id);
            eliminados += 1;
          }
        });
        return [{ affectedRows: eliminados }];
      }
      pendientes.delete(Number(values[0]));
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  },
};
const mysqlPath = require.resolve('mysql2/promise');
require.cache[mysqlPath] = {
  id: mysqlPath, filename: mysqlPath, loaded: true,
  exports: { createPool: () => ({
    getConnection: async () => connection,
    execute: async (sql, values) => {
      if (sql.includes('FROM listas_estudiantes_pendientes')) {
        return [[...pendientes].filter(([, row]) => row.semestre === values[0])
          .map(([id, row]) => ({ id_pendiente: id, datos: row.datos }))];
      }
      if (sql.includes('FROM estudiantes')) return [[]];
      throw new Error(`Consulta inesperada: ${sql}`);
    },
  }) },
};
const authPath = require.resolve('../middleware/auth');
require.cache[authPath] = {
  id: authPath, filename: authPath, loaded: true,
  exports: {
    requireStaffAccess: (req, res, next) => req.get('authorization') === 'asesor' && req.method !== 'GET' ? res.status(403).json({ error: 'Sin permiso' }) : next(),
    requireCoordinatorAccess: (req, res, next) => req.get('authorization') === 'coordinador' ? next() : res.status(403).json({ error: 'Sin permiso' }),
    destroyUserSessions: () => {},
    destroyUsersSessions: () => {},
  },
};
const app = express();
app.use(express.json());
app.use('/estudiantes', require('../routes/estudiantes'));

test('importa completos y conserva incompletos hasta corregirlos', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });

  const url = `http://127.0.0.1:${server.address().port}/estudiantes`;
  try {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Lista');
    sheet.addRow(['Nombre', 'Correo', 'Documento', 'Programa']);
    sheet.addRow(['Ana Pérez', 'ana@example.com', '12345678', 'Ingeniería Informática']);
    sheet.addRow(['Luis Gómez', '', '87654321', 'Ingeniería Informática']);
    const form = new FormData();
    form.append('semestre', '2026-2');
    form.append('archivo', new Blob([await workbook.xlsx.writeBuffer()]), 'lista.xlsx');
    const upload = await fetch(`${url}/listas`, { method: 'POST', body: form });
    const result = await upload.json();
    assert.equal(upload.status, 200);
    assert.equal(result.creados, 1);
    assert.equal(result.pendientes, 1);
    assert.equal(cuentas.length, 1);

    const list = await (await fetch(`${url}/pendientes?semestre=2026-2`)).json();
    assert.equal(list.length, 1);
    assert.match(list[0].errores.join(' '), /Correo/);
    const guardar = (body) => fetch(`${url}/pendientes/${list[0].id_pendiente}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const datos = {
      nombres: 'Luis Gómez', correo: '', documento: '87654321', programa: 'Ingeniería Informática',
      nivel: '', celular: '', semestre: '2026-2',
    };
    const parcial = await (await guardar(datos)).json();
    assert.equal(parcial.guardado, false);
    assert.equal(cuentas.length, 1);
    assert.equal(pendientes.size, 1);
    const completo = await (await guardar({ ...datos, correo: 'luis@example.com' })).json();
    assert.equal(completo.guardado, true);
    assert.equal(cuentas.length, 2);
    assert.equal(pendientes.size, 0);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('elimina solo pendientes seleccionados del semestre y exige permiso de edición', async () => {
  pendientes.set(10, { semestre: '2026-2', datos: JSON.stringify({ nombres: 'Pendiente Uno' }) });
  pendientes.set(11, { semestre: '2026-2', datos: JSON.stringify({ nombres: 'Pendiente Dos' }) });
  pendientes.set(12, { semestre: '2026-1', datos: JSON.stringify({ nombres: 'Otro semestre' }) });
  const cuentasAntes = cuentas.length;
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const eliminar = (ids, semestre = '2026-2', auth = 'coordinador') => fetch(`http://127.0.0.1:${server.address().port}/estudiantes/pendientes/eliminar`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', authorization: auth }, body: JSON.stringify({ ids, semestre }),
  });
  try {
    assert.equal((await eliminar([10], '2026-2', 'asesor')).status, 403);
    for (const ids of [[], [10, 10], ['10'], [0], Array.from({ length: 5001 }, (_, i) => i + 1)]) {
      assert.equal((await eliminar(ids)).status, 400);
    }
    assert.equal((await eliminar([10, 12])).status, 409);
    assert.equal((await eliminar([10, 999])).status, 409);
    assert.deepEqual([...pendientes.keys()], [10, 11, 12]);
    const response = await eliminar([10, 11]);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).eliminados, 2);
    assert.deepEqual([...pendientes.keys()], [12]);
    assert.equal(cuentas.length, cuentasAntes);
    assert.equal((await eliminar([10])).status, 409);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
