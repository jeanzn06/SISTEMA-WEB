// routes/postulaciones.js - Endpoints del módulo de postulaciones
const express = require('express');
const db = require('../db');
const {
  requireStaffAccess,
  requireAuthentication,
  requireCompletedFirstLogin,
  requireCompany,
} = require('../middleware/auth');
const seguimientoRouter = require('../routes/seguimiento');
const puedeCambiarEstado = seguimientoRouter.puedeCambiarEstado;
const { actualizarPostulacionSql } = require('../utils/vigenciaOfertas');

const router = express.Router();

const ESTADOS_POSTULACION = [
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

// GET /api/postulaciones - listar postulaciones
router.get('/', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  if (![1, 4].includes(req.auth.id_rol)) {
    return res.status(403).json({ error: 'No tienes permiso para consultar postulaciones.' });
  }
  const sql = `
    SELECT p.*,
           p.id_oferta,
           p.id_hv,
           o.titulo AS oferta,
           e.razon_social AS empresa,
           u.nombres AS estudiante,
           u.correo,
           hv.perfil
    FROM postulaciones p
    INNER JOIN ofertas o ON p.id_oferta = o.id_oferta
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN hojas_vida hv ON p.id_hv = hv.id_hv
    INNER JOIN estudiantes est ON hv.id_estudiante = est.id_estudiante
    INNER JOIN usuarios u ON est.id_usuario = u.id_usuario
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/postulaciones/mis-postulantes - para empresas (solo sus ofertas)
router.get('/mis-postulantes', requireAuthentication, requireCompletedFirstLogin, requireCompany, (req, res) => {
  const sql = `
    SELECT p.*,
           o.titulo AS oferta,
           e.razon_social AS empresa,
           u.nombres AS estudiante,
           u.correo,
           hv.perfil
    FROM postulaciones p
    INNER JOIN ofertas o ON p.id_oferta = o.id_oferta
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN hojas_vida hv ON p.id_hv = hv.id_hv
    INNER JOIN estudiantes est ON hv.id_estudiante = est.id_estudiante
    INNER JOIN usuarios u ON est.id_usuario = u.id_usuario
    WHERE o.id_empresa = ? AND p.enviado_empresa = 1
    ORDER BY p.id_postulacion DESC
  `;
  db.query(sql, [req.auth.id_empresa], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    return res.json(results);
  });
});

// GET /api/postulaciones/:id - consultar una postulación
router.get('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  if (![1, 4].includes(req.auth.id_rol)) {
    return res.status(403).json({ error: 'No tienes permiso para consultar postulaciones.' });
  }
  const { id } = req.params;

  const sql = `
    SELECT p.*,
           o.titulo AS oferta,
           e.razon_social AS empresa,
           u.nombres AS estudiante,
           u.correo,
           hv.perfil
    FROM postulaciones p
    INNER JOIN ofertas o ON p.id_oferta = o.id_oferta
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    INNER JOIN hojas_vida hv ON p.id_hv = hv.id_hv
    INNER JOIN estudiantes est ON hv.id_estudiante = est.id_estudiante
    INNER JOIN usuarios u ON est.id_usuario = u.id_usuario
    WHERE p.id_postulacion = ?
  `;

  db.query(sql, [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) {
      return res.status(404).json({ error: 'Postulación no encontrada' });
    }

    res.json(results[0]);
  });
});

// POST /api/postulaciones - registrar un candidato seleccionado
router.post('/', requireStaffAccess, (req, res) => {
  return res.status(409).json({
    error: 'La selección solo se guarda como postulación al confirmar el envío a la empresa.',
  });
});

// PUT /api/postulaciones/:id - actualizar el estado (con trazabilidad)
router.put('/:id', requireAuthentication, (req, res) => {
  const { id } = req.params;
  const { estado, observacion } = req.body;

  if (!estado) {
    return res.status(400).json({ error: 'Debe indicar el nuevo estado' });
  }

  if (!ESTADOS_POSTULACION.includes(estado)) {
    return res.status(400).json({ error: 'Estado de postulación no válido.' });
  }

  if (req.auth?.primer_ingreso) {
    return res.status(403).json({ error: 'Debes cambiar tu contraseña antes de continuar.' });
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

  db.query(destinatarioSql, [id], (recipientError, destinatarios) => {
    if (recipientError) return res.status(500).json({ error: recipientError.message });
    if (!destinatarios.length) return res.status(404).json({ error: 'Postulación no encontrada.' });

    const destino = destinatarios[0];
    const rolUsuario = req.auth?.id_rol;

    if (rolUsuario !== 2 || Number(req.auth.id_empresa) !== Number(destino.id_empresa)
      || Number(destino.enviado_empresa) !== 1) {
      return res.status(403).json({ error: 'Solo la empresa propietaria puede actualizar una candidatura enviada.' });
    }
    if (!puedeCambiarEstado(rolUsuario, destino.estado_actual, estado)) {
      return res.status(403).json({ error: 'No tienes permisos para cambiar al estado solicitado.' });
    }

    db.query(
      actualizarPostulacionSql,
      [estado, estado, estado, id],
      (updateError, updateResult) => {
        if (updateError) return res.status(500).json({ error: updateError.message });
        if (updateResult.affectedRows === 0) return res.status(404).json({ error: 'Postulación no encontrada.' });

        const insertSql = `
          INSERT INTO seguimiento
          (id_postulacion, estado, fecha_cambio, observacion, id_usuario_responsable)
          VALUES (?, ?, NOW(), ?, ?)
        `;
        db.query(
          insertSql,
          [id, estado, observacion || null, req.auth?.id_usuario || null],
          (trackingError, trackingResult) => {
            if (trackingError) {
              return res.status(500).json({ error: 'El estado se actualizó, pero no fue posible registrar el historial.' });
            }

            db.query(
              'INSERT INTO notificaciones (id_usuario, mensaje, tipo) VALUES (?, ?, ?)',
              [destino.id_usuario, `Tu postulación a "${destino.titulo}" cambió a estado "${estado}".`, 'Estado de postulación'],
              (notificationError) => {
                if (notificationError) {
                  return res.status(200).json({
                    id_seguimiento: trackingResult.insertId,
                    mensaje: 'Estado actualizado y trazabilidad registrada, pero no fue posible notificar al estudiante.',
                  });
                }
                res.status(200).json({
                  id_seguimiento: trackingResult.insertId,
                  mensaje: 'Estado actualizado, trazabilidad registrada y estudiante notificado.',
                });
              },
            );
          },
        );
      },
    );
  });
});

// DELETE /api/postulaciones/:id - eliminar una postulación
router.delete('/:id', requireStaffAccess, (req, res) => {
  const { id } = req.params;

  db.query(
    'SELECT enviado_empresa FROM postulaciones WHERE id_postulacion = ?',
    [id],
    (lookupError, postulaciones) => {
      if (lookupError) return res.status(500).json({ error: lookupError.message });
      if (!postulaciones.length) return res.status(404).json({ error: 'Postulación no encontrada.' });
      if (Number(postulaciones[0].enviado_empresa) === 1) {
        return res.status(409).json({ error: 'No se puede retirar una postulación que ya fue enviada a la empresa.' });
      }

      db.query('DELETE FROM seguimiento WHERE id_postulacion = ?', [id], (trackingError) => {
        if (trackingError) return res.status(500).json({ error: trackingError.message });

        db.query(
          'DELETE FROM postulaciones WHERE id_postulacion = ?',
          [id],
          (err, result) => {
            if (err) return res.status(500).json({ error: err.message });
            if (result.affectedRows === 0) return res.status(404).json({ error: 'Postulación no encontrada.' });

            res.json({ mensaje: 'Postulación eliminada' });
          },
        );
      });
    },
  );
});

module.exports = router;
