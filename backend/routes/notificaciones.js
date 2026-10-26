// routes/notificaciones.js - Endpoints de notificaciones
const express = require('express');
const db = require('../db');
const {
  requireAuthentication,
  requireCompletedFirstLogin,
  requireStaffAccess,
} = require('../middleware/auth');

const router = express.Router();

// GET /api/notificaciones - listar todas
router.get('/', requireStaffAccess, (req, res) => {
  const sql = `
    SELECT n.*, u.nombres, u.correo
    FROM notificaciones n
    INNER JOIN usuarios u ON n.id_usuario = u.id_usuario
    ORDER BY n.fecha DESC
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/notificaciones/usuario/:id_usuario
router.get('/usuario/:id_usuario', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const { id_usuario } = req.params;
  if (![1, 4].includes(req.auth.id_rol) && Number(id_usuario) !== Number(req.auth.id_usuario)) {
    return res.status(403).json({ error: 'Solo puedes consultar tus propias notificaciones.' });
  }

  db.query(
    `SELECT * FROM notificaciones
     WHERE id_usuario = ?
     ORDER BY fecha DESC`,
    [id_usuario],
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(results);
    }
  );
});

// GET /api/notificaciones/:id
router.get('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const { id } = req.params;
  db.query(
    'SELECT * FROM notificaciones WHERE id_notificacion = ? AND (id_usuario = ? OR ? IN (1, 4))',
    [id, req.auth.id_usuario, req.auth.id_rol],
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      if (results.length === 0) {
        return res.status(404).json({ error: 'Notificación no encontrada' });
      }

      res.json(results[0]);
    }
  );
});

// POST /api/notificaciones
router.post('/', requireStaffAccess, (req, res) => {
  const { mensaje, tipo } = req.body;
  const { id_usuario } = req.body;

  if (!mensaje || !tipo) {
    return res.status(400).json({
      error: 'Faltan datos: mensaje y tipo'
    });
  }

  const sql = `
    INSERT INTO notificaciones (id_usuario, mensaje, tipo)
    VALUES (?, ?, ?)
  `;

  const insertNotification = (recipientId) => {
    db.query(sql, [recipientId, mensaje, tipo], (err, result) => {
      if (err) return res.status(500).json({ error: err.message });

      res.status(201).json({
        id_notificacion: result.insertId,
        mensaje: 'Notificación creada'
      });
    });
  };

  if (id_usuario) return insertNotification(id_usuario);

  db.query(
    'SELECT id_usuario FROM usuarios WHERE id_rol = 1 ORDER BY id_usuario ASC LIMIT 1',
    [],
    (userError, coordinadores) => {
      if (userError) return res.status(500).json({ error: userError.message });
      if (!coordinadores.length) return res.status(409).json({ error: 'No existe un coordinador para recibir la notificación.' });
      insertNotification(coordinadores[0].id_usuario);
    },
  );
});

// PUT /api/notificaciones/:id - marcar como leída
router.put('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const { id } = req.params;

  db.query(
    'UPDATE notificaciones SET leida = 1 WHERE id_notificacion = ? AND (id_usuario = ? OR ? IN (1, 4))',
    [id, req.auth.id_usuario, req.auth.id_rol],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });

      res.json({ mensaje: 'Notificación marcada como leída' });
    }
  );
});

// DELETE /api/notificaciones/:id
router.delete('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const { id } = req.params;

  db.query(
    'DELETE FROM notificaciones WHERE id_notificacion = ? AND (id_usuario = ? OR ? IN (1, 4))',
    [id, req.auth.id_usuario, req.auth.id_rol],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });

      res.json({ mensaje: 'Notificación eliminada' });
    }
  );
});

module.exports = router;