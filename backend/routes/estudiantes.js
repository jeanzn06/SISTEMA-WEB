const express = require('express');
const multer = require('multer');
const ExcelJS = require('exceljs');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const {
  requireStaffAccess,
  destroyUserSessions,
  destroyUsersSessions,
} = require('../middleware/auth');
const { esCedulaValida, normalizarTelefono } = require('../utils/validaciones');
const { inferLevel } = require('../utils/programas');

const router = express.Router();
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 5,
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    if (/\.(csv|xlsx)$/i.test(file.originalname)) return callback(null, true);
    return callback(new Error('El archivo debe ser una planilla .csv o .xlsx.'));
  },
});

const normalizeHeader = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const HEADER_ALIASES = {
  name: ['nombre', 'nombre completo', 'nombres y apellidos', 'apellidos y nombres', 'estudiante', 'alumno'],
  firstNames: ['nombres', 'primer nombre', 'nombres estudiante'],
  lastNames: ['apellidos', 'apellidos estudiante'],
  email: ['correo', 'correo electronico', 'correo institucional', 'email', 'e mail'],
  document: ['documento', 'numero documento', 'numero de documento', 'identificacion', 'cedula', 'documento identidad'],
  program: ['programa', 'programa academico', 'programa curricular', 'carrera'],
  level: ['nivel', 'nivel de formacion', 'tipo de formacion', 'tipo programa'],
  phone: ['celular', 'telefono', 'telefono celular'],
  semester: ['semestre', 'periodo', 'periodo academico', 'semestre academico'],
};

const getCellText = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object' && !(value instanceof Date)) {
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text || '').join('').trim();
    if (value.text) return String(value.text).trim();
    return '';
  }
  return String(value).trim();
};

const detectDelimiter = (line) => {
  const counts = [',', ';', '\t'].map((delimiter) => {
    let quoted = false;
    let count = 0;
    for (let index = 0; index < line.length; index += 1) {
      if (line[index] === '"') {
        if (quoted && line[index + 1] === '"') index += 1;
        else quoted = !quoted;
      } else if (!quoted && line[index] === delimiter) {
        count += 1;
      }
    }
    return { delimiter, count };
  });
  return counts.sort((a, b) => b.count - a.count)[0].delimiter;
};

const parseCsv = (text) => {
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delimiter = detectDelimiter(firstLine);
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === delimiter && !quoted) {
      row.push(value.trim());
      value = '';
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(value.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = '';
    } else {
      value += character;
    }
  }

  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  if (quoted) throw new Error('El archivo CSV tiene una comilla sin cerrar.');
  return rows;
};

const readRows = async (file) => {
  const extension = file.originalname.toLowerCase().split('.').pop();
  if (extension === 'csv') {
    const text = file.buffer.toString('utf8').replace(/^\uFEFF/, '');
    return parseCsv(text);
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(file.buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error('El archivo Excel no contiene una hoja de cálculo.');
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    rows.push(row.values.slice(1).map(getCellText));
  });
  return rows;
};

const mapHeader = (headers) => {
  const normalized = headers.map(normalizeHeader);
  return Object.fromEntries(Object.entries(HEADER_ALIASES).map(([key, aliases]) => [
    key,
    normalized.findIndex((header) => aliases.includes(header)),
  ]));
};

const parseRoster = (rows, semester) => {
  if (rows.length < 2) throw new Error('La planilla debe tener encabezados y al menos un estudiante.');
  const headers = rows[0].map((value) => String(value || '').replace(/^\uFEFF/, '').trim());
  const indexes = mapHeader(headers);
  const nameIndex = indexes.name;
  const firstNamesIndex = indexes.firstNames;
  const lastNamesIndex = indexes.lastNames;

  const students = [];
  if ([nameIndex, firstNamesIndex, lastNamesIndex, indexes.email, indexes.document, indexes.program].every((index) => index < 0)) {
    throw new Error('No se reconoció ninguna columna de estudiante. Revisa los encabezados de la primera fila.');
  }

  rows.slice(1).forEach((row, rowIndex) => {
    const cell = (key) => indexes[key] >= 0 ? String(row[indexes[key]] || '').trim() : '';
    const names = nameIndex >= 0
      ? cell('name')
      : [cell('firstNames'), cell('lastNames')].filter(Boolean).join(' ');
    const correo = cell('email').toLowerCase();
    const documento = cell('document').replace(/\s/g, '');
    const programa = cell('program');
    const nivel = cell('level');
    const periodo = cell('semester') || semester;
    if (!row.some((value) => String(value || '').trim())) return;
    students.push({
      nombres: names,
      correo,
      documento,
      programa,
      nivel,
      celular: cell('phone'),
      semestre: periodo,
      fila: rowIndex + 2,
    });
  });
  if (!students.length) throw new Error('No se encontraron filas de estudiantes en la planilla.');
  return students;
};

const validarEstudiante = (student) => {
  const errores = [];
  if (!student.nombres || student.nombres.length > 100) errores.push('Nombre obligatorio (máximo 100 caracteres)');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(student.correo) || student.correo.length > 150) errores.push('Correo válido');
  if (!esCedulaValida(student.documento)) errores.push('Documento numérico de máximo 10 dígitos');
  if (!student.programa || student.programa.length > 150) errores.push('Programa obligatorio (máximo 150 caracteres)');
  const nivel = inferLevel(student.programa, student.nivel);
  if (!nivel) errores.push('Nivel técnico, tecnólogo o profesional');
  if (!student.semestre || student.semestre.length > 10) errores.push('Semestre obligatorio (máximo 10 caracteres)');
  const telefono = student.celular ? normalizarTelefono(student.celular) : null;
  if (student.celular && !telefono) errores.push('Teléfono de 7 a 10 dígitos');
  return { errores, nivel, telefono };
};

const query = async (sql, values = []) => {
  const [result] = await pool.execute(sql, values);
  return result;
};

const withTransaction = (work) => new Promise((resolve, reject) => {
  pool.getConnection().then(async (connection) => {
    try {
      await connection.beginTransaction();
      const result = await work(async (sql, values = []) => {
        const [rows] = await connection.execute(sql, values);
        return rows;
      });
      await connection.commit();
      resolve(result);
    } catch (error) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('No fue posible revertir la carga de estudiantes:', rollbackError.code || rollbackError.message);
      }
      reject(error);
    } finally {
      connection.release();
    }
  }).catch(reject);
});

const guardarEstudiante = async (transactionQuery, student, rol, orden) => {
  const { errores, nivel, telefono } = validarEstudiante(student);
  if (errores.length) return { errores };
  const existing = await transactionQuery(
    `SELECT u.id_usuario, u.id_rol, u.cedula, u.correo, u.activo
     FROM usuarios u LEFT JOIN estudiantes e ON e.id_usuario = u.id_usuario
     WHERE u.correo = ? OR u.cedula = ? OR e.documento = ? FOR UPDATE`,
    [student.correo, student.documento, student.documento],
  );
  if (existing.some((user) => user.id_rol !== rol
    || user.correo.toLowerCase() !== student.correo
    || (user.cedula && user.cedula !== student.documento))
    || new Set(existing.map((user) => user.id_usuario)).size > 1) {
    return { errores: ['El correo o documento pertenece a otra cuenta'] };
  }
  let userId;
  if (!existing.length) {
    const password = await bcrypt.hash(student.documento, 10);
    const inserted = await transactionQuery(
      `INSERT INTO usuarios (nombres, cedula, correo, contrasena, id_rol, activo, primer_ingreso)
       VALUES (?, ?, ?, ?, ?, 1, 1)`,
      [student.nombres, student.documento, student.correo, password, rol],
    );
    userId = inserted.insertId;
  } else {
    userId = existing[0].id_usuario;
    if (!existing[0].activo) {
      destroyUserSessions(userId);
      const password = await bcrypt.hash(student.documento, 10);
      await transactionQuery(
        'UPDATE usuarios SET nombres = ?, cedula = ?, correo = ?, contrasena = ?, activo = 1, primer_ingreso = 1 WHERE id_usuario = ?',
        [student.nombres, student.documento, student.correo, password, userId],
      );
    } else {
      await transactionQuery('UPDATE usuarios SET nombres = ?, cedula = ?, correo = ?, activo = 1 WHERE id_usuario = ?',
        [student.nombres, student.documento, student.correo, userId]);
    }
  }
  await transactionQuery(
    `INSERT INTO estudiantes (documento, programa, nivel, celular, semestre, orden_lista, id_usuario)
     VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
     documento = VALUES(documento), programa = VALUES(programa), nivel = VALUES(nivel),
     celular = VALUES(celular), orden_lista = VALUES(orden_lista)`,
    [student.documento, student.programa, nivel, telefono, student.semestre, orden, userId],
  );
  return { creado: !existing.length };
};

const seleccionValida = (semestre, ids) => (
  typeof semestre === 'string' && semestre.trim().length > 0 && semestre.trim().length <= 10
    && Array.isArray(ids) && ids.length > 0 && ids.length <= 5000
    && ids.every((id) => Number.isSafeInteger(id) && id > 0)
    && new Set(ids).size === ids.length
);

router.post('/retirar', requireStaffAccess, async (req, res) => {
  const { semestre, ids } = req.body || {};
  if (!seleccionValida(semestre, ids)) {
    return res.status(400).json({ error: 'Selecciona entre 1 y 5000 estudiantes válidos del semestre.' });
  }
  try {
    const cantidad = await withTransaction(async (tx) => {
      const placeholders = ids.map(() => '?').join(', ');
      const rows = await tx(
        `SELECT e.id_estudiante, u.id_usuario
         FROM estudiantes e JOIN usuarios u ON u.id_usuario = e.id_usuario
         WHERE e.semestre = ? AND u.id_rol = 3 AND u.activo = 1
           AND e.id_estudiante IN (${placeholders}) FOR UPDATE`,
        [semestre.trim(), ...ids],
      );
      if (rows.length !== ids.length) {
        const error = new Error('La lista cambió. Actualízala y selecciona nuevamente los estudiantes.');
        error.status = 409;
        throw error;
      }
      const userIds = [...new Set(rows.map((row) => row.id_usuario))];
      const userPlaceholders = userIds.map(() => '?').join(', ');
      await tx(`UPDATE usuarios SET activo = 0 WHERE id_usuario IN (${userPlaceholders}) AND id_rol = 3`, userIds);
      await tx(`DELETE FROM recuperaciones_contrasena WHERE id_usuario IN (${userPlaceholders})`, userIds);
      destroyUsersSessions(userIds);
      return rows.length;
    });
    return res.json({ retirados: cantidad, mensaje: `Se retiraron ${cantidad} estudiante(s). Podrán volver a ingresar al cargarlos nuevamente en una lista.` });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('No fue posible retirar estudiantes:', error.message);
    return res.status(500).json({ error: 'No fue posible retirar los estudiantes. Inténtalo nuevamente.' });
  }
});

router.post('/pendientes/eliminar', requireStaffAccess, async (req, res) => {
  const { semestre, ids } = req.body || {};
  if (!seleccionValida(semestre, ids)) {
    return res.status(400).json({ error: 'Selecciona entre 1 y 5000 registros pendientes válidos del semestre.' });
  }
  try {
    const cantidad = await withTransaction(async (tx) => {
      const placeholders = ids.map(() => '?').join(', ');
      const values = [semestre.trim(), ...ids];
      const rows = await tx(
        `SELECT id_pendiente FROM listas_estudiantes_pendientes
         WHERE semestre = ? AND id_pendiente IN (${placeholders}) FOR UPDATE`,
        values,
      );
      if (rows.length !== ids.length) {
        const error = new Error('La lista de pendientes cambió. Actualízala y selecciona nuevamente los registros.');
        error.status = 409;
        throw error;
      }
      const result = await tx(
        `DELETE FROM listas_estudiantes_pendientes WHERE semestre = ? AND id_pendiente IN (${placeholders})`,
        values,
      );
      if (result.affectedRows !== ids.length) throw new Error('No se eliminaron todos los pendientes seleccionados.');
      return result.affectedRows;
    });
    return res.json({ eliminados: cantidad, mensaje: `Se eliminaron ${cantidad} registro(s) incompleto(s).` });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('No fue posible eliminar estudiantes pendientes:', error.message);
    return res.status(500).json({ error: 'No fue posible eliminar los registros pendientes. Inténtalo nuevamente.' });
  }
});

router.get('/pendientes', requireStaffAccess, async (req, res) => {
  const semestre = String(req.query.semestre || '').trim();
  if (!semestre || semestre.length > 10) return res.status(400).json({ error: 'Indica un semestre válido.' });
  try {
    const rows = await query('SELECT id_pendiente, datos FROM listas_estudiantes_pendientes WHERE semestre = ? ORDER BY id_pendiente', [semestre]);
    return res.json(rows.map((row) => {
      const datos = typeof row.datos === 'string' ? JSON.parse(row.datos) : row.datos;
      return { id_pendiente: row.id_pendiente, ...datos, errores: [...new Set([...validarEstudiante(datos).errores, ...(datos.errores_importacion || [])])] };
    }));
  } catch (error) {
    console.error('No fue posible consultar estudiantes pendientes:', error.message);
    return res.status(500).json({ error: 'No fue posible consultar los estudiantes pendientes.' });
  }
});

router.put('/pendientes/:id', requireStaffAccess, async (req, res) => {
  const fields = ['nombres', 'correo', 'documento', 'programa', 'nivel', 'celular', 'semestre'];
  if (!fields.every((field) => typeof req.body[field] === 'string' && req.body[field].length <= 1000)) {
    return res.status(400).json({ error: 'Los datos deben ser texto de hasta 1000 caracteres por campo.' });
  }
  const student = Object.fromEntries(fields.map((field) => [field, req.body[field].trim()]));
  student.correo = student.correo.toLowerCase();
  if (!student.semestre || student.semestre.length > 10) return res.status(400).json({ error: 'Indica un semestre válido.' });
  try {
    const result = await withTransaction(async (tx) => {
      const rows = await tx('SELECT id_pendiente, datos FROM listas_estudiantes_pendientes WHERE id_pendiente = ? FOR UPDATE', [req.params.id]);
      if (!rows.length) return null;
      const original = typeof rows[0].datos === 'string' ? JSON.parse(rows[0].datos) : rows[0].datos;
      const errors = validarEstudiante(student).errores;
      if (original?.duplicados && Object.entries(original.duplicados).some(([key, value]) => value === student[key])) {
        errors.push('Cambia los datos repetidos en la planilla');
        student.duplicados = original.duplicados;
      }
      if (errors.length) {
        student.errores_importacion = errors;
        await tx('UPDATE listas_estudiantes_pendientes SET semestre = ?, datos = ? WHERE id_pendiente = ?', [student.semestre, JSON.stringify(student), req.params.id]);
        return { errores: errors, guardado: false };
      }
      const roles = await tx('SELECT id_rol FROM roles WHERE nombre = ? LIMIT 1', ['Estudiante']);
      if (!roles.length) throw new Error('No existe el rol Estudiante en la base de datos.');
      const outcome = await guardarEstudiante(tx, student, roles[0].id_rol, Number(req.params.id));
      if (outcome.errores) {
        student.errores_importacion = outcome.errores;
        await tx('UPDATE listas_estudiantes_pendientes SET semestre = ?, datos = ? WHERE id_pendiente = ?', [student.semestre, JSON.stringify(student), req.params.id]);
        return { errores: outcome.errores, guardado: false };
      }
      await tx('DELETE FROM listas_estudiantes_pendientes WHERE id_pendiente = ?', [req.params.id]);
      return { guardado: true };
    });
    if (!result) return res.status(404).json({ error: 'El estudiante pendiente ya no existe.' });
    return res.json(result);
  } catch (error) {
    console.error('No fue posible guardar el estudiante pendiente:', error.message);
    return res.status(500).json({ error: 'No fue posible guardar el estudiante pendiente.' });
  }
});

router.get(
  '/',
  requireStaffAccess,
  async (req, res) => {
    const semester = String(req.query.semestre || '').trim();
    if (!semester) return res.status(400).json({ error: 'Debes indicar el semestre a consultar.' });

    try {
      const students = await query(
        `SELECT e.id_estudiante, u.id_usuario, u.nombres, u.correo, e.documento,
                e.programa, e.nivel, e.celular, e.semestre, e.orden_lista,
                EXISTS (
                  SELECT 1 FROM hojas_vida hv WHERE hv.id_estudiante = e.id_estudiante
                ) AS hoja_registrada
         FROM estudiantes e
         INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
         WHERE e.semestre = ? AND u.id_rol = 3 AND u.activo = 1
         ORDER BY FIELD(e.nivel, 'Técnico', 'Tecnólogo', 'Profesional'), e.orden_lista`,
        [semester],
      );
      return res.json(students);
    } catch (error) {
      return res.status(500).json({ error: 'No fue posible consultar la lista de estudiantes.' });
    }
  },
);

router.post(
  '/listas',
  requireStaffAccess,
  (req, res, next) => upload.single('archivo')(req, res, (error) => {
    if (error) {
      const message = error instanceof multer.MulterError
        ? 'El archivo supera el tamaño permitido de 5 MB.'
        : error.message;
      return res.status(400).json({ error: message });
    }
    return next();
  }),
  async (req, res) => {
    const semester = String(req.body.semestre || '').trim();
    if (!semester || semester.length > 10) {
      return res.status(400).json({ error: 'Indica un semestre válido (máximo 10 caracteres).' });
    }
    if (!req.file) return res.status(400).json({ error: 'Selecciona un archivo .csv o .xlsx.' });

    try {
      const rows = await readRows(req.file);
      const students = parseRoster(rows, semester);
      const result = await withTransaction(async (transactionQuery) => {
        const roles = await transactionQuery('SELECT id_rol FROM roles WHERE nombre = ? LIMIT 1', ['Estudiante']);
        if (!roles.length) throw new Error('No existe el rol Estudiante en la base de datos.');
        let created = 0;
        let updated = 0;
        let pending = 0;
        const documentos = new Set();
        const correos = new Set();

        for (const student of students) {
          const duplicados = [];
          if (student.documento && documentos.has(student.documento)) duplicados.push('documento');
          if (student.correo && correos.has(student.correo)) duplicados.push('correo');
          if (student.documento) documentos.add(student.documento);
          if (student.correo) correos.add(student.correo);
          const outcome = student.semestre !== semester
            ? { errores: ['El semestre de la fila no coincide con el seleccionado'] }
            : duplicados.length
            ? { errores: ['Correo o documento repetido en la planilla'] }
            : await guardarEstudiante(transactionQuery, student, roles[0].id_rol, student.fila - 1);
          if (outcome.errores) {
            if (duplicados.length) student.duplicados = Object.fromEntries(duplicados.map((key) => [key, student[key]]));
            student.errores_importacion = outcome.errores;
            await transactionQuery('INSERT INTO listas_estudiantes_pendientes (semestre, datos) VALUES (?, ?)',
              [semester, JSON.stringify(student)]);
            pending += 1;
          } else if (outcome.creado) created += 1;
          else updated += 1;
        }

        return { creados: created, actualizados: updated, pendientes: pending, semestre: semester };
      });

      const imported = await query(
        `SELECT e.id_estudiante, u.id_usuario, u.nombres, u.correo, e.documento,
                e.programa, e.nivel, e.celular, e.semestre, e.orden_lista,
                EXISTS (
                  SELECT 1 FROM hojas_vida hv WHERE hv.id_estudiante = e.id_estudiante
                ) AS hoja_registrada
         FROM estudiantes e
         INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
         WHERE e.semestre = ? AND u.id_rol = 3 AND u.activo = 1
         ORDER BY FIELD(e.nivel, 'Técnico', 'Tecnólogo', 'Profesional'), e.orden_lista`,
        [result.semestre],
      );
      return res.status(200).json({
        ...result,
        total: students.length,
        estudiantes: imported,
        mensaje: `Lista cargada: ${result.creados} cuenta(s) creada(s), ${result.actualizados} actualizada(s) y ${result.pendientes} pendiente(s) de revisión.`,
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'Hay correos o documentos duplicados en la base de datos.' });
      }
      if (error.code) {
        console.error('No fue posible cargar la lista de estudiantes:', error.code);
        return res.status(500).json({ error: 'No fue posible guardar la planilla en la base de datos.' });
      }
      return res.status(400).json({ error: error.message || 'No fue posible procesar la planilla.' });
    }
  },
);

module.exports = router;
