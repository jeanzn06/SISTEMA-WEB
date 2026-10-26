const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const programa = require('../utils/programas.json')[0];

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
      if (sql.includes('SELECT id_estudiante')) return callback(null, [{ id_estudiante: 7 }]);
      if (sql.includes('SELECT id_hv FROM hojas_vida')) return callback(null, []);
      if (sql.includes('SELECT hv.id_hv,') && sql.includes('EXISTS')) return callback(null, [{ id_hv: 21, tiene_foto: 0 }]);
      if (sql.includes('INSERT INTO hojas_vida')) return callback(null, { insertId: 21 });
      if (sql.includes('UPDATE hojas_vida hv')) return callback(null, { affectedRows: 1 });
      if (sql.includes('SELECT id_usuario FROM usuarios WHERE id_rol = 1')) return callback(null, []);
      throw new Error(`Consulta inesperada: ${sql}`);
    },
  },
};
const authenticate = (req, res, next) => {
  req.auth = {
    id_rol: 3,
    id_usuario: 9,
    documento: '12345678',
    correo: 'estudiante@example.com',
    programa,
  };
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
    requireStaffAccess: pass,
    requireStaff: pass,
    requireCompany: pass,
  },
};

const app = express();
app.use('/hojas-vida', require('../routes/hojas_vida'));

const datosValidos = () => ({
  informacion_general: {
    nombres: 'Ana María',
    apellidos: 'Pérez Gómez',
    documento: '12345678',
    fecha_nacimiento: '2000-01-15',
    estado_civil: 'Soltero(a)',
    direccion: 'Calle 10 # 20-30',
    telefono: '',
    celular: '3001234567',
    correo: 'estudiante@example.com',
    programa_academico: programa,
  },
  perfil_practicante: {
    competencias_personales: '',
    competencias_academicas: '',
    competencias_laborales: '',
  },
  otros_estudios: [],
  experiencias: [],
  referencias_laborales: [],
  referencias_personales: [],
  idiomas: [],
  fecha_elaboracion: '2026-01-01',
});

test('la hoja de vida aplica mínimos, máximos y formatos también en el servidor', async () => {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const url = `http://127.0.0.1:${server.address().port}/hojas-vida`;
  const request = (datos, method = 'POST') => {
    const body = new FormData();
    body.append('datos', JSON.stringify(datos));
    return fetch(method === 'PUT' ? `${url}/21` : url, { method, body });
  };

  try {
    const casosInvalidos = [
      [() => { const data = datosValidos(); data.informacion_general.nombres = 'A'; return data; }, /Nombres debe tener mínimo 2/],
      [() => { const data = datosValidos(); data.informacion_general.direccion = 'Av 1'; return data; }, /Dirección debe tener mínimo 5/],
      [() => { const data = datosValidos(); data.informacion_general.nombres = 'N'.repeat(101); return data; }, /Nombres supera el máximo de 100/],
      [() => { const data = datosValidos(); data.referencias_laborales = [{ nombre: '', entidad: '', cargo: '', telefono: '', email: 'x' }]; return data; }, /correo electrónico debe tener mínimo 5/],
      [() => { const data = datosValidos(); data.otros_estudios = [{ curso: '', institucion: '', anio_terminacion: '123' }]; return data; }, /año de terminación debe tener 4 dígitos/],
      [() => { const data = datosValidos(); data.otros_estudios = [{ anio_terminacion: '20a5' }]; return data; }, /año de terminación debe tener 4 dígitos/],
      [() => { const data = datosValidos(); data.informacion_general.celular = '300abc4567'; return data; }, /Celular debe tener entre 7 y 10/],
      [() => { const data = datosValidos(); data.informacion_general.celular = '123456'; return data; }, /Celular debe tener entre 7 y 10/],
      [() => { const data = datosValidos(); data.informacion_general.celular = '12345678901'; return data; }, /Celular debe tener entre 7 y 10/],
      [() => { const data = datosValidos(); data.informacion_general.nombres = 'Ana2'; return data; }, /Nombres no puede contener números/],
      [() => { const data = datosValidos(); data.informacion_general.apellidos = 'Pérez٣'; return data; }, /Apellidos no puede contener números/],
      [() => { const data = datosValidos(); data.experiencias = [{ cargo: 'Auxiliar 2' }]; return data; }, /fila 1: cargo no puede contener números/],
      [() => { const data = datosValidos(); data.experiencias = [{ jefe_inmediato: 'Juan 1' }]; return data; }, /fila 1: jefe inmediato no puede contener números/],
      [() => { const data = datosValidos(); data.referencias_laborales = [{ nombre: 'Ana 1' }]; return data; }, /fila 1: nombre del jefe inmediato no puede contener números/],
      [() => { const data = datosValidos(); data.referencias_laborales = [{ cargo: 'Director 1' }]; return data; }, /fila 1: cargo desempeñado no puede contener números/],
      [() => { const data = datosValidos(); data.referencias_personales = [{ nombre: 'Ana 1' }]; return data; }, /fila 1: nombre no puede contener números/],
      [() => { const data = datosValidos(); data.referencias_personales = [{ parentesco: 'Primo 2' }]; return data; }, /fila 1: parentesco no puede contener números/],
      [() => { const data = datosValidos(); data.idiomas = [{ idioma: 'Inglés 2' }]; return data; }, /fila 1: idioma no puede contener números/],
      [() => { const data = datosValidos(); data.idiomas = [{ idioma: 'Inglés', lee: 'X' }]; return data; }, /selecciona E, B o R/],
      [() => { const data = datosValidos(); data.referencias_personales = [{ parentesco: 'A'.repeat(51) }]; return data; }, /parentesco supera el máximo de 50/],
    ];

    for (const method of ['POST', 'PUT']) {
      for (const [createData, expectedError] of casosInvalidos) {
        calls.length = 0;
        const response = await request(createData(), method);
        assert.equal(response.status, 400, `${method} no rechazó el caso esperado: ${expectedError}`);
        assert.match((await response.json()).error, expectedError);
        assert.equal(calls.length, 0);
      }
    }

    const data = datosValidos();
    data.informacion_general.nombres = 'Á'.repeat(100);
    data.informacion_general.telefono = '1234567';
    data.informacion_general.celular = '+57 3001234567';
    data.otros_estudios = [{ curso: 'Excel 365', institucion: 'Instituto 123', anio_terminacion: '2025' }];
    data.experiencias = [{ empresa: 'Empresa 123', cargo: 'Auxiliar', funciones: 'Uso de Excel 365', tiempo_laborado: '6 meses', jefe_inmediato: 'José Pérez', telefono: '1234567' }];
    data.referencias_laborales = [{ nombre: 'Ana Pérez', entidad: 'Empresa 123', cargo: 'Gerente', telefono: '3001234567', email: 'ana@example.com' }];
    data.referencias_personales = [{ nombre: 'Luisa Pérez', parentesco: 'A'.repeat(50), telefono: '3001234567' }];
    data.idiomas = [{ idioma: 'Inglés', lee: 'E', escribe: 'B', habla: 'R' }];
    for (const method of ['POST', 'PUT']) {
      calls.length = 0;
      const validResponse = await request(data, method);
      assert.equal(validResponse.status, method === 'POST' ? 201 : 200, await validResponse.text());
      assert.ok(calls.some(({ sql }) => sql.includes(method === 'POST' ? 'INSERT INTO hojas_vida' : 'UPDATE hojas_vida hv')));
    }
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
