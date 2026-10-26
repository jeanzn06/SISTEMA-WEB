// routes/ofertas.js - Endpoints del módulo de ofertas
const express = require('express');
const db = require('../db');
const { requireStaffAccess, requireAuthentication, requireCompletedFirstLogin, requireCompany } = require('../middleware/auth');
const { normalizarFechaISO, normalizarCupos } = require('../utils/validaciones');
const { normalizarOfertaPrograma } = require('../utils/programas');
const hoyColombia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const { actualizarVencidas } = require('../utils/vigenciaOfertas');

const textoOferta = (value, label, minLength, maxLength, required = false) => {
  if (value === null || value === undefined) {
    if (required) throw new Error(`${label} es obligatorio.`);
    return '';
  }
  if (typeof value !== 'string') throw new Error(`${label} debe ser texto.`);
  const texto = value.trim();
  if (required && !texto) throw new Error(`${label} es obligatorio.`);
  if (texto && (texto.length < minLength || texto.length > maxLength)) {
    throw new Error(`${label} debe tener entre ${minLength} y ${maxLength} caracteres.`);
  }
  return texto;
};

const validarCamposTextoOferta = ({ titulo, perfil, prioridad, descripcion, funciones, experiencia, herramientas, genero }) => {
  const tituloNormalizado = textoOferta(titulo, 'El título', 3, 100, true);
  const perfilNormalizado = textoOferta(perfil, 'El perfil solicitado', 3, 100, true);
  const prioridadNormalizada = textoOferta(prioridad, 'La prioridad', 1, 20, true);
  if (!['Normal', 'Alta', 'Baja'].includes(prioridadNormalizada)) {
    throw new Error('Selecciona una prioridad válida.');
  }
  const descripcionNormalizada = textoOferta(descripcion, 'La descripción', 3, 3000);
  const funcionesNormalizadas = textoOferta(funciones, 'Las funciones', 3, 3000);
  const experienciaNormalizada = textoOferta(experiencia, 'La experiencia requerida', 2, 150);
  const herramientasNormalizadas = textoOferta(herramientas, 'Las herramientas', 2, 255);
  const generoNormalizado = textoOferta(genero, 'La preferencia de género', 1, 20);
  if (generoNormalizado && !['No aplica', 'Mujer', 'Hombre'].includes(generoNormalizado)) {
    throw new Error('Selecciona una preferencia de género válida.');
  }
  return {
    tituloNormalizado,
    perfilNormalizado,
    prioridadNormalizada,
    descripcionNormalizada,
    funcionesNormalizadas,
    experienciaNormalizada,
    herramientasNormalizadas,
    generoNormalizado,
  };
};

const router = express.Router();

// GET /api/ofertas - listar ofertas
router.get('/', actualizarVencidas, (req, res) => {
  const sql = `
    SELECT o.*, GREATEST(0, TIMESTAMPDIFF(SECOND, COALESCE(o.pausa_iniciada_en, NOW()), o.vence_en)) AS segundos_vigencia,
           DATE_FORMAT(o.fecha_inicio, '%Y-%m-%d') AS fecha_inicio, e.razon_social AS empresa, a.nombre AS area,
           l.nombres AS contacto, l.correo AS correo_contacto
    FROM ofertas o
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN areas a ON o.id_area = a.id_area
    LEFT JOIN lideres l ON o.id_lider = l.id_lider
    WHERE o.estado IN ('Disponible', 'Publicada')
    ORDER BY o.id_oferta DESC
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/ofertas/revision - ofertas pendientes para coordinación
router.get('/revision', requireStaffAccess, actualizarVencidas, (req, res) => {
  const sql = `
    SELECT o.*, GREATEST(0, TIMESTAMPDIFF(SECOND, COALESCE(o.pausa_iniciada_en, NOW()), o.vence_en)) AS segundos_vigencia,
           DATE_FORMAT(o.fecha_inicio, '%Y-%m-%d') AS fecha_inicio, e.razon_social AS empresa, a.nombre AS area,
           l.nombres AS contacto, l.correo AS correo_contacto
    FROM ofertas o
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN areas a ON o.id_area = a.id_area
    LEFT JOIN lideres l ON o.id_lider = l.id_lider
    WHERE o.estado IN ('Pendiente de aprobación', 'Disponible', 'Pausada', 'Rechazada', 'Cerrada')
    ORDER BY o.id_oferta DESC
  `;
  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/ofertas/mis-ofertas - ofertas de la empresa autenticada
router.get('/mis-ofertas', requireAuthentication, requireCompletedFirstLogin, requireCompany, actualizarVencidas, (req, res) => {
  const sql = `
    SELECT o.*, GREATEST(0, TIMESTAMPDIFF(SECOND, COALESCE(o.pausa_iniciada_en, NOW()), o.vence_en)) AS segundos_vigencia,
           DATE_FORMAT(o.fecha_inicio, '%Y-%m-%d') AS fecha_inicio, e.razon_social AS empresa, a.nombre AS area,
           l.nombres AS contacto, l.correo AS correo_contacto
    FROM ofertas o
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN areas a ON o.id_area = a.id_area
    LEFT JOIN lideres l ON o.id_lider = l.id_lider
    WHERE o.id_empresa = ?
    ORDER BY o.id_oferta DESC
  `;
  db.query(sql, [req.auth.id_empresa], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// PATCH /api/ofertas/:id/revision - aprobar o rechazar una oferta
router.patch('/:id/revision', requireStaffAccess, actualizarVencidas, (req, res) => {
  const estado = String(req.body.estado || '').trim();
  if (!['Disponible', 'Rechazada'].includes(estado)) {
    return res.status(400).json({ error: 'El estado debe ser Disponible o Rechazada.' });
  }

  db.query(
    `UPDATE ofertas SET estado = ?,
       vence_en = CASE WHEN ? = 'Disponible' THEN DATE_ADD(NOW(), INTERVAL 15 DAY) ELSE NULL END,
       fecha_publicacion = CASE WHEN ? = 'Disponible' THEN CURDATE() ELSE fecha_publicacion END,
       pausa_iniciada_en = NULL, motivo_cierre = NULL
     WHERE id_oferta = ? AND
       ((? = 'Disponible' AND estado IN ('Pendiente de aprobación', 'Rechazada'))
        OR (? = 'Rechazada' AND estado IN ('Pendiente de aprobación', 'Disponible', 'Publicada', 'Pausada')))`,
    [estado, estado, estado, req.params.id, estado, estado],
    (err, result) => {
      if (err) return res.status(500).json({ error: err.message });
      if (result.affectedRows === 0) return res.status(409).json({ error: 'La oferta no se puede revisar en su estado actual.' });
      res.json({
        mensaje: estado === 'Disponible'
          ? 'Oferta aprobada y publicada.'
          : 'Oferta rechazada.',
        estado,
      });
    },
  );
});

// PATCH /api/ofertas/:id/estado - pausar o reactivar una oferta
router.patch('/:id/estado', requireAuthentication, actualizarVencidas, (req, res) => {
  const estado = String(req.body.estado || '').trim();
  if (!['Disponible', 'Pausada'].includes(estado)) {
    return res.status(400).json({ error: 'El estado debe ser Disponible o Pausada.' });
  }

  if (req.auth?.primer_ingreso) {
    return res.status(403).json({ error: 'Debes cambiar tu contraseña antes de continuar.' });
  }

  // Verificar que la oferta exista y obtener su empresa propietaria.
  db.query(
    'SELECT id_empresa, estado FROM ofertas WHERE id_oferta = ?',
    [req.params.id],
    (lookupError, ofertas) => {
      if (lookupError) return res.status(500).json({ error: lookupError.message });
      if (!ofertas.length) return res.status(404).json({ error: 'Oferta no encontrada.' });

      const idEmpresaOferta = ofertas[0].id_empresa;
      const rol = req.auth?.id_rol;
      const esStaff = [1, 4].includes(rol);
      const esEmpresaPropietaria = rol === 2
        && Number(req.auth?.id_empresa) === Number(idEmpresaOferta)
        && ['Disponible', 'Publicada', 'Pausada'].includes(ofertas[0].estado);

      if (!esStaff && !esEmpresaPropietaria) {
        return res.status(403).json({ error: 'No tienes permisos para pausar o reactivar esta oferta.' });
      }
      const esperado = estado === 'Pausada' ? ['Disponible', 'Publicada'] : ['Pausada'];
      if (!esperado.includes(ofertas[0].estado)) {
        return res.status(409).json({ error: 'La oferta no se puede pausar o reactivar en su estado actual.' });
      }

      db.query(
        `UPDATE ofertas SET
           vence_en = CASE WHEN ? = 'Disponible' AND pausa_iniciada_en IS NOT NULL
             THEN DATE_ADD(vence_en, INTERVAL TIMESTAMPDIFF(SECOND, pausa_iniciada_en, NOW()) SECOND)
             ELSE vence_en END,
           pausa_iniciada_en = CASE WHEN ? = 'Pausada' THEN NOW() ELSE NULL END,
           estado = ?
         WHERE id_oferta = ? AND estado IN (?, ?)
           AND (? <> 'Pausada' OR vence_en > NOW())`,
        [estado, estado, estado, req.params.id, esperado[0], esperado[1] || esperado[0], estado],
        (err, result) => {
          if (err) return res.status(500).json({ error: err.message });
          if (result.affectedRows === 0) {
            return res.status(409).json({ error: 'El estado de la oferta cambió. Actualiza la página.' });
          }
          res.json({
            mensaje: estado === 'Pausada'
              ? 'Oferta pausada. No recibirá nuevos candidatos.'
              : 'Oferta reactivada y publicada.',
            estado,
          });
        },
      );
    },
  );
});

router.patch('/:id/republicar', requireAuthentication, requireCompletedFirstLogin, requireCompany, actualizarVencidas, (req, res) => {
  db.query(
    `UPDATE ofertas SET estado = 'Pendiente de aprobación', vence_en = NULL,
       pausa_iniciada_en = NULL, motivo_cierre = NULL
     WHERE id_oferta = ? AND id_empresa = ? AND estado = 'Cerrada'`,
    [req.params.id, req.auth.id_empresa],
    (error, result) => {
      if (error) return res.status(500).json({ error: error.message });
      if (!result.affectedRows) return res.status(409).json({ error: 'La oferta no está cerrada o no pertenece a tu empresa.' });
      return res.json({ mensaje: 'Oferta enviada a coordinación para una nueva aprobación.', estado: 'Pendiente de aprobación' });
    },
  );
});

// GET /api/ofertas/:id - buscar una oferta
router.get('/:id', (req, res) => {
  const { id } = req.params;

  const sql = `
    SELECT o.*, DATE_FORMAT(o.fecha_inicio, '%Y-%m-%d') AS fecha_inicio, e.razon_social AS empresa, a.nombre AS area,
           l.nombres AS contacto, l.correo AS correo_contacto
    FROM ofertas o
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN areas a ON o.id_area = a.id_area
    LEFT JOIN lideres l ON o.id_lider = l.id_lider
    WHERE o.id_oferta = ?
  `;

  db.query(sql, [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) {
      return res.status(404).json({ error: 'Oferta no encontrada' });
    }

    res.json(results[0]);
  });
});

// POST /api/ofertas - crear una oferta
router.post('/', requireAuthentication, (req, res) => {
  const {
    id_empresa,
    id_lider,
    id_area,
    titulo,
    perfil,
    programa_academico,
    prioridad,
    descripcion,
    funciones,
    experiencia,
    herramientas,
    genero,
    cupos,
    ciudad,
    fecha_inicio
  } = req.body;

  if (!id_empresa || !id_lider || !id_area || !titulo || !perfil || !prioridad) {
    return res.status(400).json({
      error: 'Faltan datos: empresa, contacto, área, título, perfil y prioridad'
    });
  }
  let camposTexto;
  try {
    camposTexto = validarCamposTextoOferta({ titulo, perfil, prioridad, descripcion, funciones, experiencia, herramientas, genero });
  } catch (validationError) {
    return res.status(400).json({ error: validationError.message });
  }
  const programaNormalizado = normalizarOfertaPrograma(programa_academico);
  if (!programaNormalizado || programaNormalizado === 'Cualquier programa') {
    return res.status(400).json({ error: 'Selecciona un programa académico admitido.' });
  }
  const cuposNormalizados = normalizarCupos(cupos);
  if (cupos !== null && cupos !== undefined && cupos !== '' && cuposNormalizados === null) {
    return res.status(400).json({ error: 'Los cupos deben ser un número entero positivo.' });
  }
  if (cuposNormalizados !== null && cuposNormalizados !== 1) {
    return res.status(400).json({ error: 'Cada oferta nueva debe tener un solo practicante.' });
  }
  const fechaInicioNormalizada = normalizarFechaISO(fecha_inicio);
  if (fecha_inicio !== null && fecha_inicio !== undefined && fecha_inicio !== '' && !fechaInicioNormalizada) {
    return res.status(400).json({ error: 'La fecha de inicio debe ser una fecha válida en formato AAAA-MM-DD.' });
  }
  if (fechaInicioNormalizada && fechaInicioNormalizada < hoyColombia()) {
    return res.status(400).json({ error: 'La fecha de inicio del contrato no puede estar en el pasado.' });
  }
  if (ciudad !== null && ciudad !== undefined && (typeof ciudad !== 'string' || ciudad.trim().toLocaleLowerCase('es') !== 'medellín')) {
    return res.status(400).json({ error: 'Las ofertas nuevas deben ser para Medellín.' });
  }

  db.query(
    'SELECT id_lider FROM lideres WHERE id_lider = ? AND id_empresa = ?',
    [id_lider, id_empresa],
    (contactError, contacts) => {
      if (contactError) return res.status(500).json({ error: contactError.message });
      if (contacts.length === 0) return res.status(403).json({ error: 'El contacto no pertenece a esta empresa' });

      const sql = `
        INSERT INTO ofertas
        (id_empresa, id_lider, id_area, titulo, perfil, programa_academico, prioridad, descripcion,
         funciones, experiencia, herramientas, genero, cupos, ciudad, estado, fecha_publicacion, fecha_inicio)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pendiente de aprobación', CURDATE(), COALESCE(?, DATE_ADD(CURDATE(), INTERVAL 7 DAY)))
      `;

      db.query(
        sql,
        [id_empresa, id_lider, id_area, camposTexto.tituloNormalizado, camposTexto.perfilNormalizado,
          programaNormalizado,
          camposTexto.prioridadNormalizada, camposTexto.descripcionNormalizada || null,
          camposTexto.funcionesNormalizadas || null, camposTexto.experienciaNormalizada || null,
          camposTexto.herramientasNormalizadas || null, camposTexto.generoNormalizado || null,
          1, 'Medellín', fechaInicioNormalizada],
        (err, result) => {
          if (err) return res.status(500).json({ error: err.message });

          res.status(201).json({
            id_oferta: result.insertId,
            mensaje: 'Oferta creada'
          });
        },
      );
    },
  );
});

// PUT /api/ofertas/:id - actualizar una oferta
router.put('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const { id } = req.params;
  const {
    id_area,
    titulo,
    perfil,
    programa_academico,
    prioridad,
    descripcion,
    funciones,
    experiencia,
    herramientas,
    genero,
    cupos,
    ciudad,
    fecha_inicio
  } = req.body;

  if (!titulo || !perfil || !prioridad) {
    return res.status(400).json({
      error: 'Título, perfil y prioridad son obligatorios'
    });
  }
  let camposTexto;
  try {
    camposTexto = validarCamposTextoOferta({ titulo, perfil, prioridad, descripcion, funciones, experiencia, herramientas, genero });
  } catch (validationError) {
    return res.status(400).json({ error: validationError.message });
  }
  const programaNormalizado = normalizarOfertaPrograma(programa_academico);
  if (!programaNormalizado) {
    return res.status(400).json({ error: 'Selecciona un programa académico admitido o Cualquier programa.' });
  }
  const cuposNormalizados = normalizarCupos(cupos);
  if (cupos !== null && cupos !== undefined && cupos !== '' && cuposNormalizados === null) {
    return res.status(400).json({ error: 'Los cupos deben ser un número entero positivo.' });
  }
  const fechaInicioNormalizada = normalizarFechaISO(fecha_inicio);
  if (fecha_inicio !== null && fecha_inicio !== undefined && fecha_inicio !== '' && !fechaInicioNormalizada) {
    return res.status(400).json({ error: 'La fecha de inicio debe ser una fecha válida en formato AAAA-MM-DD.' });
  }
  if (ciudad !== null && ciudad !== undefined && (typeof ciudad !== 'string' || ciudad.trim().length < 2 || ciudad.trim().length > 100)) {
    return res.status(400).json({ error: 'La ciudad debe contener entre 2 y 100 caracteres.' });
  }

  db.query("SELECT id_empresa, programa_academico, DATE_FORMAT(fecha_inicio, '%Y-%m-%d') AS fecha_inicio FROM ofertas WHERE id_oferta = ?", [id], (lookupError, offers) => {
    if (lookupError) return res.status(500).json({ error: lookupError.message });
    if (!offers.length) return res.status(404).json({ error: 'Oferta no encontrada' });
    if (programaNormalizado === 'Cualquier programa' && offers[0].programa_academico !== 'Cualquier programa') {
      return res.status(400).json({ error: 'Selecciona un programa académico admitido.' });
    }
    if (fechaInicioNormalizada && fechaInicioNormalizada < hoyColombia() && fechaInicioNormalizada !== offers[0].fecha_inicio) {
      return res.status(400).json({ error: 'La fecha de inicio del contrato no puede estar en el pasado.' });
    }

    const esPersonal = [1, 4].includes(req.auth.id_rol);
    const esEmpresaPropietaria = req.auth.id_rol === 2
      && Number(req.auth.id_empresa) === Number(offers[0].id_empresa);
    if (!esPersonal && !esEmpresaPropietaria) {
      return res.status(403).json({ error: 'No tienes permiso para modificar esta oferta.' });
    }

    const sql = `
    UPDATE ofertas
    SET id_area = COALESCE(?, id_area),
    titulo = ?, perfil = ?, programa_academico = ?,
        prioridad = ?, descripcion = ?,
        funciones = ?, experiencia = ?, herramientas = ?, genero = ?, cupos = ?, ciudad = ?,
        fecha_inicio = ?
    WHERE id_oferta = ?
  `;

    db.query(
      sql,
      [
        id_area || null,
        camposTexto.tituloNormalizado,
        camposTexto.perfilNormalizado,
        programaNormalizado,
        camposTexto.prioridadNormalizada,
        camposTexto.descripcionNormalizada || null,
        camposTexto.funcionesNormalizadas || null,
        camposTexto.experienciaNormalizada || null,
        camposTexto.herramientasNormalizadas || null,
        camposTexto.generoNormalizado || null,
        cuposNormalizados,
        ciudad == null ? null : ciudad.trim(),
        fechaInicioNormalizada,
        id
      ],
      (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Oferta no encontrada' });

        return res.json({
          mensaje: 'Oferta actualizada',
          id_oferta: Number(id)
        });
      }
    );
  });
});

// DELETE /api/ofertas/:id - eliminar una oferta
router.delete('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const { id } = req.params;
  const esPersonal = [1, 4].includes(req.auth.id_rol);
  const esEmpresa = req.auth.id_rol === 2 && req.auth.id_empresa;
  if (!esPersonal && !esEmpresa) {
    return res.status(403).json({ error: 'No tienes permiso para eliminar ofertas.' });
  }

  const sql = esPersonal
    ? 'DELETE FROM ofertas WHERE id_oferta = ?'
    : 'DELETE FROM ofertas WHERE id_oferta = ? AND id_empresa = ?';
  const values = esPersonal ? [id] : [id, req.auth.id_empresa];
  db.query(sql, values, (err, result) => {
    if (err) {
      if (err.code === 'ER_ROW_IS_REFERENCED_2') {
        return res.status(409).json({
          error: 'La oferta tiene registros relacionados y no puede eliminarse. Puedes pausarla si está publicada.'
        });
      }

      return res.status(500).json({ error: err.message });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Oferta no encontrada' });
    }

    return res.json({
      mensaje: 'Oferta eliminada',
      id_oferta: Number(id)
    });
  });
});

module.exports = router;
