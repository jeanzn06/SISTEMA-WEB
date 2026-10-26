// routes/hojas_vida.js - Endpoints del módulo de hojas de vida
const express = require('express');
const multer = require('multer');
const db = require('../db');
const { isResumeComplete } = require('../utils/resumeCompleteness');
const { esCedulaValida, normalizarTelefono } = require('../utils/validaciones');
const {
  requireAuthentication,
  requireCompletedFirstLogin,
  requireStaff,
  requireStaffAccess,
} = require('../middleware/auth');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2, fields: 1, fieldSize: 64 * 1024 },
  fileFilter: (req, file, callback) => {
    if (['image/jpeg', 'image/png'].includes(file.mimetype)) return callback(null, true);
    return callback(new Error('La foto y la firma deben estar en formato JPG o PNG.'));
  },
});

const getImageMime = (buffer) => {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  return null;
};
const uploadResumeFiles = (req, res, next) => {
  upload.fields([{ name: 'foto', maxCount: 1 }, { name: 'firma', maxCount: 1 }])(req, res, (error) => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'La foto no puede superar los 5 MB.' });
      return res.status(400).json({ error: error.message || 'No fue posible procesar los archivos de la hoja de vida.' });
    }
    return next();
  });
};

const textValue = (value, label, maxLength, required = false, minLength = 0) => {
  if (typeof value !== 'string') throw new Error(`${label} debe ser texto.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new Error(`${label} es obligatorio.`);
  if (trimmed.length > maxLength) throw new Error(`${label} supera el máximo de ${maxLength} caracteres.`);
  if (trimmed && trimmed.length < minLength) throw new Error(`${label} debe tener mínimo ${minLength} caracteres.`);
  return trimmed;
};

const sinNumeros = (value, label) => {
  if (/\p{N}/u.test(value)) throw new Error(`${label} no puede contener números.`);
  return value;
};

const validateDate = (value, label, required = false) => {
  if (!value && !required) return value;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`${label} debe ser una fecha válida.`);
  }
  return value;
};

const normalizePhone = (value, label, required = false) => {
  const trimmed = textValue(value || '', label, 20, required);
  if (!trimmed && !required) return '';
  const normalized = normalizarTelefono(trimmed);
  if (!normalized) throw new Error(`${label} debe tener entre 7 y 10 dígitos.`);
  return normalized;
};

const normalizeResume = (data, auth) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('El formulario de hoja de vida no es válido.');
  const general = data.informacion_general;
  const profile = data.perfil_practicante;
  if (!general || !profile) throw new Error('Completa la información general y el perfil del practicante.');

  const fechaNacimiento = validateDate(textValue(general.fecha_nacimiento, 'Fecha de nacimiento', 10, true), 'Fecha de nacimiento', true);
  if (fechaNacimiento < '1940-01-01' || fechaNacimiento > new Date().toISOString().slice(0, 10)) {
    throw new Error('La fecha de nacimiento debe estar entre 1940 y hoy.');
  }
  const informacionGeneral = {
    nombres: sinNumeros(textValue(general.nombres, 'Nombres', 100, true, 2), 'Nombres'),
    apellidos: sinNumeros(textValue(general.apellidos, 'Apellidos', 100, true, 2), 'Apellidos'),
    documento: textValue(general.documento, 'Documento', 10, true, 1),
    fecha_nacimiento: fechaNacimiento,
    estado_civil: textValue(general.estado_civil, 'Estado civil', 30, true, 3),
    direccion: textValue(general.direccion, 'Dirección', 200, true, 5),
    telefono: normalizePhone(general.telefono, 'Teléfono'),
    celular: normalizePhone(general.celular, 'Celular', true),
    correo: textValue(general.correo, 'Correo electrónico', 150, true, 5).toLowerCase(),
    programa_academico: textValue(general.programa_academico, 'Programa académico', 150, true, 2),
  };

  if (!esCedulaValida(informacionGeneral.documento)) {
    throw new Error('El documento debe contener solo números y máximo 10 dígitos.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(informacionGeneral.correo)) {
    throw new Error('El correo electrónico debe ser válido.');
  }
  if (!['Soltero(a)', 'Casado(a)', 'Unión libre', 'Divorciado(a)', 'Viudo(a)'].includes(informacionGeneral.estado_civil)) {
    throw new Error('Selecciona un estado civil válido.');
  }
  if (auth?.documento && informacionGeneral.documento !== auth.documento) throw new Error('El documento debe coincidir con la lista de clase.');
  if (auth?.correo && informacionGeneral.correo !== auth.correo) throw new Error('El correo debe coincidir con la cuenta autenticada.');
  if (auth?.programa && informacionGeneral.programa_academico !== auth.programa) {
    throw new Error('El programa académico debe coincidir con la lista de clase.');
  }

  const perfilPracticante = {
    competencias_personales: textValue(profile.competencias_personales || '', 'Competencias personales', 3000, false, 3),
    competencias_academicas: textValue(profile.competencias_academicas || '', 'Competencias académicas', 3000, false, 3),
    competencias_laborales: textValue(profile.competencias_laborales || '', 'Competencias laborales', 3000, false, 3),
  };

  const normalizeRows = (rows, label, fields, maxRows, sinNumerosKeys = []) => {
    if (!Array.isArray(rows) || rows.length > maxRows) throw new Error(`${label} debe contener máximo ${maxRows} registros.`);
    return rows.map((row, index) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`${label}, fila ${index + 1}, no es válida.`);
      return Object.fromEntries(fields.map(([key, fieldLabel, maxLength, minLength = 2]) => {
        const fieldValue = textValue(row[key] || '', `${label}, fila ${index + 1}: ${fieldLabel}`, maxLength, false, minLength);
        if (sinNumerosKeys.includes(key)) sinNumeros(fieldValue, `${label}, fila ${index + 1}: ${fieldLabel}`);
        if (key === 'anio_terminacion' && fieldValue && !/^\d{4}$/.test(fieldValue)) {
          throw new Error(`${label}, fila ${index + 1}: el año de terminación debe tener 4 dígitos.`);
        }
        if (key === 'email' && fieldValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fieldValue)) {
          throw new Error(`${label}, fila ${index + 1}: el correo electrónico no es válido.`);
        }
        return [
          key,
          key === 'telefono' && fieldValue
            ? normalizePhone(fieldValue, `${label}, fila ${index + 1}: ${fieldLabel}`)
            : fieldValue,
        ];
      }));
    });
  };

  return {
    informacion_general: informacionGeneral,
    perfil_practicante: perfilPracticante,
    otros_estudios: normalizeRows(data.otros_estudios, 'Otros estudios', [
      ['curso', 'curso', 150], ['institucion', 'institución', 150], ['anio_terminacion', 'año de terminación', 4],
    ], 10),
    experiencias: normalizeRows(data.experiencias, 'Experiencia laboral e investigativa', [
      ['empresa', 'empresa', 150], ['cargo', 'cargo', 100], ['funciones', 'funciones', 2000, 3],
      ['tiempo_laborado', 'tiempo laborado', 50], ['jefe_inmediato', 'jefe inmediato', 100], ['telefono', 'teléfono', 20],
    ], 10, ['cargo', 'jefe_inmediato']),
    referencias_laborales: normalizeRows(data.referencias_laborales, 'Referencias laborales', [
      ['nombre', 'nombre del jefe inmediato', 150], ['entidad', 'entidad', 150],
      ['cargo', 'cargo desempeñado', 100], ['telefono', 'teléfono', 20], ['email', 'correo electrónico', 150, 5],
    ], 10, ['nombre', 'cargo']),
    referencias_personales: normalizeRows(data.referencias_personales, 'Referencias personales', [
      ['nombre', 'nombre', 150], ['parentesco', 'parentesco', 50], ['telefono', 'teléfono', 20],
    ], 10, ['nombre', 'parentesco']),
    idiomas: normalizeRows(data.idiomas, 'Competencias en segunda lengua', [
      ['idioma', 'idioma', 50], ['lee', 'nivel de lectura', 1, 1],
      ['escribe', 'nivel de escritura', 1, 1], ['habla', 'nivel oral', 1, 1],
    ], 10, ['idioma']).map((idioma, index) => {
      if (['lee', 'escribe', 'habla'].some((key) => idioma[key] && !['E', 'B', 'R'].includes(idioma[key]))) {
        throw new Error(`Competencias en segunda lengua, fila ${index + 1}: selecciona E, B o R.`);
      }
      return idioma;
    }),
    fecha_elaboracion: validateDate(textValue(data.fecha_elaboracion || '', 'Fecha de elaboración', 10), 'Fecha de elaboración'),
  };
};

// GET /api/hojas-vida - listar hojas de vida
router.get('/', requireStaffAccess, (req, res) => {
  const sql = `
    SELECT hv.id_hv, hv.perfil, hv.formacion, hv.habilidades, hv.datos_formulario,
           CASE WHEN hv.foto_archivo IS NULL THEN 0 ELSE 1 END AS tiene_foto,
           hv.estado_revision, hv.observaciones_revision, hv.fecha_revision,
           revisor.nombres AS revisor,
           e.documento, e.programa, e.nivel,
           u.nombres, u.correo
    FROM hojas_vida hv
    INNER JOIN estudiantes e ON hv.id_estudiante = e.id_estudiante
    INNER JOIN usuarios u ON e.id_usuario = u.id_usuario
    LEFT JOIN usuarios revisor ON revisor.id_usuario = hv.id_usuario_revisor
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results.map((hoja) => ({
      ...hoja,
      hoja_completa: isResumeComplete(hoja.datos_formulario),
    })));
  });
});

router.get('/mia', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  if (req.auth.id_rol !== 3) {
    return res.status(403).json({ error: 'Esta consulta es exclusiva para estudiantes.' });
  }
  db.query(
    `SELECT hv.id_hv, hv.perfil, hv.formacion, hv.habilidades,
            CASE WHEN hv.foto_archivo IS NULL THEN 0 ELSE 1 END AS tiene_foto,
            hv.estado_revision,
hv.observaciones_revision, hv.fecha_revision,
revisor.nombres AS revisor, hv.datos_formulario,
            e.documento, e.programa, e.nivel, u.nombres, u.correo
     FROM hojas_vida hv
     INNER JOIN estudiantes e ON hv.id_estudiante = e.id_estudiante
     INNER JOIN usuarios u ON e.id_usuario = u.id_usuario
     LEFT JOIN usuarios revisor ON revisor.id_usuario = hv.id_usuario_revisor
     WHERE u.id_usuario = ?
     ORDER BY e.semestre DESC, hv.id_hv DESC
     LIMIT 1`,
    [req.auth.id_usuario],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'No fue posible consultar tu hoja de vida.' });
      if (!results.length) return res.status(404).json({ error: 'Aún no has registrado una hoja de vida.' });
      return res.json(results[0]);
    },
  );
});

router.get('/mia/foto', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  if (req.auth.id_rol !== 3) return res.status(403).json({ error: 'Solo el estudiante propietario puede ver su foto.' });
  db.query(
    `SELECT hv.foto_archivo AS archivo, hv.foto_mime AS mime
     FROM hojas_vida hv
     INNER JOIN estudiantes e ON e.id_estudiante = hv.id_estudiante
     WHERE e.id_usuario = ?`,
    [req.auth.id_usuario],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'No fue posible consultar la foto.' });
      if (!results.length || !results[0].archivo) return res.status(404).json({ error: 'No hay foto registrada.' });
      res.set('Content-Type', results[0].mime);
      res.set('X-Content-Type-Options', 'nosniff');
      return res.send(results[0].archivo);
    },
  );
});

router.get(
  '/:id/archivo/:tipo',
  requireAuthentication,
  requireCompletedFirstLogin,
  requireStaff,
  (req, res) => {
    const column = req.params.tipo === 'foto' ? 'foto_archivo' : req.params.tipo === 'firma' ? 'firma_archivo' : null;
    const mimeColumn = req.params.tipo === 'foto' ? 'foto_mime' : req.params.tipo === 'firma' ? 'firma_mime' : null;
    if (!column) return res.status(400).json({ error: 'Tipo de archivo no válido.' });
    db.query(
      `SELECT ${column} AS archivo, ${mimeColumn} AS mime FROM hojas_vida WHERE id_hv = ?`,
      [req.params.id],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'No fue posible consultar el archivo.' });
        if (!results.length) return res.status(404).json({ error: 'Hoja de vida no encontrada.' });
        if (!results[0].archivo) return res.status(404).json({ error: 'El archivo solicitado no está disponible.' });
        res.set('Content-Type', results[0].mime);
        res.set('X-Content-Type-Options', 'nosniff');
        return res.send(results[0].archivo);
      },
    );
  },
);

// GET /api/hojas-vida/:id - consultar una hoja de vida
router.get('/:id', requireStaffAccess, (req, res) => {
  const { id } = req.params;

  const sql = `
    SELECT hv.id_hv, hv.perfil, hv.formacion, hv.habilidades, hv.datos_formulario,
           CASE WHEN hv.foto_archivo IS NULL THEN 0 ELSE 1 END AS tiene_foto,
           e.documento, e.programa, e.nivel,
           u.nombres, u.correo
    FROM hojas_vida hv
    INNER JOIN estudiantes e ON hv.id_estudiante = e.id_estudiante
    INNER JOIN usuarios u ON e.id_usuario = u.id_usuario
    WHERE hv.id_hv = ?
  `;

  db.query(sql, [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) {
      return res.status(404).json({ error: 'Hoja de vida no encontrada' });
    }

    res.json(results[0]);
  });
});

// POST /api/hojas-vida - crear una hoja de vida
router.post(
  '/',
  requireAuthentication,
  requireCompletedFirstLogin,
  uploadResumeFiles,
  (req, res) => {
    if (req.auth.id_rol !== 3) {
      return res.status(403).json({ error: 'Solo un estudiante autenticado puede registrar su hoja de vida.' });
    }
    let formulario;
    try {
      formulario = normalizeResume(JSON.parse(req.body.datos || ''), req.auth);
    } catch (error) {
      return res.status(400).json({ error: error.message || 'El formulario de hoja de vida no es válido.' });
    }
    const fotoFile = req.files?.foto?.[0];
    const fotoMime = fotoFile ? getImageMime(fotoFile.buffer) : null;
    if (fotoFile && !fotoMime) return res.status(400).json({ error: 'La foto de perfil debe estar en formato JPG o PNG.' });
    const firmaFile = req.files?.firma?.[0];
    const firmaMime = firmaFile ? getImageMime(firmaFile.buffer) : null;
    if (firmaFile && !firmaMime) return res.status(400).json({ error: 'La firma debe estar en formato JPG o PNG.' });

    db.query(
      `SELECT id_estudiante FROM estudiantes
       WHERE id_usuario = ?
       ORDER BY semestre DESC, id_estudiante DESC
       LIMIT 1`,
      [req.auth.id_usuario],
      (studentError, students) => {
        if (studentError) return res.status(500).json({ error: 'No fue posible consultar el registro del estudiante.' });
        if (!students.length) {
          return res.status(403).json({ error: 'No hay una lista de clase vigente asociada a esta cuenta.' });
        }

        db.query(
          'SELECT id_hv FROM hojas_vida WHERE id_estudiante = ? LIMIT 1',
          [students[0].id_estudiante],
          (existingError, existing) => {
            if (existingError) return res.status(500).json({ error: 'No fue posible validar la hoja de vida existente.' });
            if (existing.length) return res.status(409).json({ error: 'Ya existe una hoja de vida registrada para este estudiante.' });

            db.query(
              `INSERT INTO hojas_vida
                 (id_estudiante, perfil, formacion, habilidades, datos_formulario,
                  foto_archivo, foto_mime, firma_archivo, firma_mime)
                VALUES (?, 'Hoja institucional', NULL, NULL, ?, ?, ?, ?, ?)`,
              [
                students[0].id_estudiante,
                JSON.stringify(formulario),
                fotoFile?.buffer || null,
                fotoMime,
                firmaFile?.buffer || null,
                firmaMime,
              ],
              (insertError, result) => {
                if (insertError?.code === 'ER_DUP_ENTRY') {
                  return res.status(409).json({ error: 'Ya existe una hoja de vida registrada para este estudiante.' });
                }
                if (insertError) return res.status(500).json({ error: 'No fue posible guardar la hoja de vida.' });
                db.query(
                  'SELECT id_usuario FROM usuarios WHERE id_rol = 1',
                  [],
                  (coordinatorError, coordinadores) => {
                    if (coordinatorError) return res.status(500).json({ error: coordinatorError.message });

                    if (!coordinadores.length) {
                      return res.status(201).json({
                        id_hv: result.insertId,
                        mensaje: 'Hoja de vida creada correctamente.',
                      });
                    }

                    const values = coordinadores.map(() => '(?, ?, ?)').join(', ');
                    const params = coordinadores.flatMap((coordinador) => [
                      coordinador.id_usuario,
                      'Un estudiante registró una hoja de vida que está pendiente de revisión.',
                      'Hoja de vida pendiente',
                    ]);
                    db.query(
                      `INSERT INTO notificaciones (id_usuario, mensaje, tipo) VALUES ${values}`,
                      params,
                      (notificationError) => {
                        if (notificationError) return res.status(500).json({ error: 'La hoja se guardó, pero no fue posible avisar a la coordinación.' });
                        return res.status(201).json({
                          id_hv: result.insertId,
                          mensaje: 'Hoja de vida creada y coordinación notificada.',
                        });
                      },
                    );
                  },
                );
              },
            );
          },
        );
      },
    );
  },
);
// PATCH /api/hojas-vida/:id/revision
router.patch('/:id/revision', requireStaffAccess, (req, res) => {
  const estadosPermitidos = ['Pendiente', 'Aprobada', 'Requiere corrección'];

  const estadoNormalizado = String(req.body.estado || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const estado = estadoNormalizado === 'Requiere correccion' ? 'Requiere corrección' : estadoNormalizado;
  const observaciones = String(req.body.observaciones || '').trim();

  if (!estadosPermitidos.includes(estado)) {
    return res.status(400).json({
      error: 'El estado debe ser "Pendiente", "Aprobada" o "Requiere corrección".',
    });
  }

  if (estado === 'Requiere corrección' && !observaciones) {
    return res.status(400).json({
      error: 'Debes indicar las correcciones que necesita el estudiante.',
    });
  }

  const sql = `
    UPDATE hojas_vida
    SET estado_revision = ?,
        observaciones_revision = ?,
        fecha_revision = NOW(),
        id_usuario_revisor = ?
    WHERE id_hv = ?
  `;

  db.query(
    `SELECT u.id_usuario
     FROM hojas_vida hv
     INNER JOIN estudiantes e ON e.id_estudiante = hv.id_estudiante
     INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
     WHERE hv.id_hv = ?`,
    [req.params.id],
    (studentError, students) => {
      if (studentError) return res.status(500).json({ error: 'No fue posible consultar el estudiante de la hoja.' });
      if (!students.length) return res.status(404).json({ error: 'Hoja de vida no encontrada.' });

      db.query(sql, [
        estado,
        estado === 'Requiere corrección' ? observaciones : null,
        req.auth?.id_usuario || null,
        req.params.id,
      ], (error, resultado) => {
        if (error) return res.status(500).json({ error: error.message });
        if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Hoja de vida no encontrada.' });

        const mensaje = estado === 'Aprobada'
          ? 'Tu hoja de vida fue aprobada y ya puede ser asignada a ofertas.'
          : estado === 'Pendiente'
            ? 'La aprobación de tu hoja de vida fue anulada. La hoja quedó pendiente de revisión.'
            : `Tu hoja de vida requiere correcciones: ${observaciones}`;
        const tipo = estado === 'Requiere corrección' ? 'Corrección hoja de vida' : 'Revisión hoja de vida';

        db.query(
          'INSERT INTO notificaciones (id_usuario, mensaje, tipo) VALUES (?, ?, ?)',
          [students[0].id_usuario, mensaje, tipo],
          (notificationError) => {
            if (notificationError) {
              return res.status(500).json({ error: 'La revisión se guardó, pero no fue posible crear la notificación.' });
            }
            return res.json({
              mensaje: estado === 'Aprobada'
                ? 'Hoja de vida aprobada y estudiante notificado.'
                : estado === 'Pendiente'
                  ? 'La aprobación fue anulada. El estudiante fue notificado.'
                  : 'Se solicitaron correcciones al estudiante.',
              estado,
              observaciones: estado === 'Requiere corrección' ? observaciones : null,
            });
          },
        );
      });
    },
  );
});

// PUT /api/hojas-vida/:id - actualizar una hoja de vida
router.put('/:id', requireAuthentication, requireCompletedFirstLogin, uploadResumeFiles, (req, res) => {
  if (req.auth.id_rol !== 3) {
    return res.status(403).json({ error: 'Solo el estudiante propietario puede corregir su hoja de vida.' });
  }
  const { id } = req.params;

  let formulario;
  try {
    formulario = normalizeResume(JSON.parse(req.body.datos || ''), req.auth);
  } catch (error) {
    return res.status(400).json({ error: error.message || 'El formulario de hoja de vida no es válido.' });
  }
  const fotoFile = req.files?.foto?.[0];
  const firmaFile = req.files?.firma?.[0];
  const fotoMime = fotoFile ? getImageMime(fotoFile.buffer) : null;
  if (fotoFile && !fotoMime) return res.status(400).json({ error: 'La foto de perfil debe estar en formato JPG o PNG.' });
  const firmaMime = firmaFile ? getImageMime(firmaFile.buffer) : null;
  if (firmaFile && !firmaMime) return res.status(400).json({ error: 'La firma debe estar en formato JPG o PNG.' });

  db.query(
    `SELECT hv.id_hv,
            CASE WHEN hv.foto_archivo IS NULL THEN 0 ELSE 1 END AS tiene_foto
     FROM hojas_vida hv
     WHERE hv.id_hv = ?
       AND EXISTS (
         SELECT 1 FROM estudiantes e
         WHERE e.id_estudiante = hv.id_estudiante AND e.id_usuario = ?
       )`,
    [id, req.auth.id_usuario],
    (baseError, rows) => {
      if (baseError) return res.status(500).json({ error: baseError.message });
      if (!rows.length) {
        return res.status(404).json({ error: 'No se encontró tu hoja de vida.' });
      }
      db.query(
    `UPDATE hojas_vida hv
     SET hv.datos_formulario = ?,
         hv.foto_archivo = COALESCE(?, hv.foto_archivo),
         hv.foto_mime = COALESCE(?, hv.foto_mime),
         hv.firma_archivo = COALESCE(?, hv.firma_archivo),
         hv.firma_mime = COALESCE(?, hv.firma_mime),
         hv.estado_revision = 'Pendiente',
         hv.observaciones_revision = NULL,
         hv.fecha_revision = NOW()
     WHERE hv.id_hv = ?
    `,
    [
      JSON.stringify(formulario),
      fotoFile?.buffer || null,
      fotoMime,
      firmaFile?.buffer || null,
      firmaMime,
      id,
    ],
    (error, result) => {
      if (error) return res.status(500).json({ error: error.message });
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'No se encontró tu hoja de vida.' });
      }
      db.query(
        'SELECT id_usuario FROM usuarios WHERE id_rol = 1',
        [],
        (coordinatorError, coordinadores) => {
          if (coordinatorError) return res.status(500).json({ error: coordinatorError.message });
          if (!coordinadores.length) {
            return res.json({ mensaje: 'Correcciones guardadas. La hoja volvió a pendiente.', estado: 'Pendiente' });
          }

          const values = coordinadores.map(() => '(?, ?, ?)').join(', ');
          const params = coordinadores.flatMap((coordinador) => [
            coordinador.id_usuario,
            'El estudiante editó su hoja de vida. La hoja volvió a quedar pendiente de revisión.',
            'Hoja corregida',
          ]);
          db.query(
            `INSERT INTO notificaciones (id_usuario, mensaje, tipo) VALUES ${values}`,
            params,
            (notificationError) => {
              if (notificationError) return res.status(500).json({ error: 'Las correcciones se guardaron, pero no fue posible avisar a la coordinación.' });
              return res.json({ mensaje: 'Correcciones guardadas y coordinación notificada.', estado: 'Pendiente' });
            },
          );
        },
      );
    },
  );
    },
  );
});

// DELETE /api/hojas-vida/:id - eliminar una hoja de vida
router.delete('/:id', requireAuthentication, requireCompletedFirstLogin, requireStaff, (req, res) => {
  const { id } = req.params;

  db.query('DELETE FROM hojas_vida WHERE id_hv = ?', [id], (err) => {
    if (err) return res.status(500).json({ error: err.message });

    res.json({ mensaje: 'Hoja de vida eliminada' });
  });
});

module.exports = router;