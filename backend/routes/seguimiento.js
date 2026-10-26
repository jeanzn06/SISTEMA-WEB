// routes/seguimiento.js - Historial de estados de postulaciones
const express = require('express');
const db = require('../db');
const { requireAuthentication, requireCompletedFirstLogin, requireStaffAccess } = require('../middleware/auth');
const { actualizarPostulacionSql } = require('../utils/vigenciaOfertas');

const router = express.Router();

const ESTADOS_PERMITIDOS = [
  'Pendiente',
  'En revisión',
  'Entrevista',
  'Proceso de contratación',
  'Exámenes médicos',
  'Contratado',
  'Práctica iniciada',
  'Completada',
  'Rechazada',
];

// La empresa propietaria gestiona el avance de sus candidaturas.
const puedeCambiarEstado = (rol, estadoActual, estadoNuevo) => {
  if (rol !== 2 || ['Completada', 'Rechazada'].includes(estadoActual)) return false;
  return [
    'En revisión',
    'Entrevista',
    'Proceso de contratación',
    'Exámenes médicos',
    'Contratado',
    'Práctica iniciada',
    'Completada',
    'Rechazada',
  ].includes(estadoNuevo);
};

// GET /api/seguimiento - listar todo el seguimiento
router.get('/', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const esPersonal = [1, 4].includes(req.auth.id_rol);
  const esEmpresa = req.auth.id_rol === 2 && req.auth.id_empresa;
  if (!esPersonal && !esEmpresa) {
    return res.status(403).json({ error: 'No tienes permiso para consultar el seguimiento.' });
  }
  const sql = `
    SELECT s.*,
           p.id_oferta,
           p.id_hv,
           o.titulo AS oferta,
           e.razon_social AS empresa,
           u.nombres AS estudiante,
           ur.nombres AS responsable_nombre,
           ur.correo AS responsable_correo
    FROM seguimiento s
    INNER JOIN postulaciones p ON s.id_postulacion = p.id_postulacion
    INNER JOIN ofertas o ON p.id_oferta = o.id_oferta
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN hojas_vida hv ON p.id_hv = hv.id_hv
    INNER JOIN estudiantes est ON hv.id_estudiante = est.id_estudiante
    INNER JOIN usuarios u ON est.id_usuario = u.id_usuario
    LEFT JOIN usuarios ur ON s.id_usuario_responsable = ur.id_usuario
    WHERE (? = 1 OR o.id_empresa = ?)
    ORDER BY s.fecha_cambio DESC
  `;

  db.query(sql, [[1, 4].includes(req.auth.id_rol) ? 1 : 0, req.auth.id_empresa], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/seguimiento/postulacion/:id - historial de una postulación
router.get('/postulacion/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const esPersonal = [1, 4].includes(req.auth.id_rol);
  const esEmpresa = req.auth.id_rol === 2 && req.auth.id_empresa;
  if (!esPersonal && !esEmpresa) {
    return res.status(403).json({ error: 'No tienes permiso para consultar el seguimiento.' });
  }
  const { id } = req.params;

  const sql = `
    SELECT s.*,
           p.id_oferta,
           p.id_hv,
           o.titulo AS oferta,
           e.razon_social AS empresa,
           u.nombres AS estudiante,
           ur.nombres AS responsable_nombre,
           ur.correo AS responsable_correo
    FROM seguimiento s
    INNER JOIN postulaciones p ON s.id_postulacion = p.id_postulacion
    INNER JOIN ofertas o ON p.id_oferta = o.id_oferta
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN hojas_vida hv ON p.id_hv = hv.id_hv
    INNER JOIN estudiantes est ON hv.id_estudiante = est.id_estudiante
    INNER JOIN usuarios u ON est.id_usuario = u.id_usuario
    LEFT JOIN usuarios ur ON s.id_usuario_responsable = ur.id_usuario
    WHERE s.id_postulacion = ? AND (? = 1 OR o.id_empresa = ?)
    ORDER BY s.fecha_cambio DESC
  `;

  db.query(sql, [id, [1, 4].includes(req.auth.id_rol) ? 1 : 0, req.auth.id_empresa], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/seguimiento/:id - consultar un registro
router.get('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const esPersonal = [1, 4].includes(req.auth.id_rol);
  const esEmpresa = req.auth.id_rol === 2 && req.auth.id_empresa;
  if (!esPersonal && !esEmpresa) {
    return res.status(403).json({ error: 'No tienes permiso para consultar el seguimiento.' });
  }
  const { id } = req.params;

  db.query(
    `SELECT s.*
     FROM seguimiento s
     INNER JOIN postulaciones p ON p.id_postulacion = s.id_postulacion
     INNER JOIN ofertas o ON o.id_oferta = p.id_oferta
     WHERE s.id_seguimiento = ? AND (? = 1 OR o.id_empresa = ?)`,
    [id, esPersonal ? 1 : 0, req.auth.id_empresa],
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      if (results.length === 0) {
        return res.status(404).json({ error: 'Registro de seguimiento no encontrado' });
      }

      res.json(results[0]);
    }
  );
});

// POST /api/seguimiento - registrar un cambio de estado
router.post('/', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const { id_postulacion, estado, observacion } = req.body;

  if (!id_postulacion || !estado) {
    return res.status(400).json({
      error: 'Faltan datos: id_postulacion y estado'
    });
  }

  if (!ESTADOS_PERMITIDOS.includes(estado)) {
    return res.status(400).json({
      error: 'Estado de postulación no válido.',
    });
  }

  const destinatarioSql = `
    SELECT u.id_usuario, o.titulo, o.id_empresa, p.estado AS estado_actual,
           p.enviado_empresa
    FROM postulaciones p
    INNER JOIN hojas_vida hv ON hv.id_hv = p.id_hv
    INNER JOIN estudiantes e ON e.id_estudiante = hv.id_estudiante
    INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
    INNER JOIN ofertas o ON o.id_oferta = p.id_oferta
    WHERE p.id_postulacion = ?
  `;

  db.query(destinatarioSql, [id_postulacion], (recipientError, destinatarios) => {
    if (recipientError) return res.status(500).json({ error: recipientError.message });
    if (!destinatarios.length) {
      return res.status(404).json({ error: 'Postulación no encontrada.' });
    }

    const destino = destinatarios[0];
    if (req.auth.id_rol !== 2
      || Number(req.auth.id_empresa) !== Number(destino.id_empresa)
      || Number(destino.enviado_empresa) !== 1
      || !puedeCambiarEstado(req.auth.id_rol, destino.estado_actual, estado)) {
      return res.status(403).json({ error: 'No tienes permisos para cambiar al estado solicitado.' });
    }

    db.query(
      actualizarPostulacionSql,
      [estado, estado, estado, id_postulacion],
      (updateError, updateResult) => {
        if (updateError) return res.status(500).json({ error: updateError.message });
        if (updateResult.affectedRows === 0) {
          return res.status(404).json({ error: 'Postulación no encontrada.' });
        }

        const insertSql = `
          INSERT INTO seguimiento
          (id_postulacion, estado, fecha_cambio, observacion, id_usuario_responsable)
          VALUES (?, ?, NOW(), ?, ?)
        `;

        db.query(
          insertSql,
          [id_postulacion, estado, observacion || null, req.auth?.id_usuario || null],
          (trackingError, trackingResult) => {
            if (trackingError) return res.status(500).json({ error: trackingError.message });

            db.query(
              'INSERT INTO notificaciones (id_usuario, mensaje, tipo) VALUES (?, ?, ?)',
              [destino.id_usuario, `Tu postulación a "${destino.titulo}" cambió a estado "${estado}".`, 'Estado de postulación'],
              (notificationError) => {
                if (notificationError) {
                  return res.status(201).json({
                    id_seguimiento: trackingResult.insertId,
                    mensaje: 'Cambio de estado registrado, pero no fue posible notificar al estudiante.',
                  });
                }

                res.status(201).json({
                  id_seguimiento: trackingResult.insertId,
                  mensaje: 'Cambio de estado registrado y estudiante notificado.',
                });
              },
            );
          },
        );
      },
    );
  });
});
// PUT /api/seguimiento/:id - el historial es de solo lectura
router.put('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  return res.status(403).json({
    error: 'El historial de seguimiento es de consulta y no puede modificarse.',
  });
});

// DELETE /api/seguimiento/:id - deshabilitado para preservar la auditoría
router.delete('/:id', requireStaffAccess, (req, res) => {
  return res.status(403).json({
    error: 'El historial de seguimiento es inmutable y no puede eliminarse.',
  });
});

// Exportar la matriz de permisos para reutilización en otros módulos.
router.puedeCambiarEstado = puedeCambiarEstado;

module.exports = router;
