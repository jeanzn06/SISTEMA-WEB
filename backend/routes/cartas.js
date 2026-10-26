// routes/cartas.js - Endpoints de cartas de presentación
const express = require('express');
const db = require('../db');
const { requireStaffAccess } = require('../middleware/auth');

const router = express.Router();

// GET /api/cartas - listar cartas
router.get('/', requireStaffAccess, (req, res) => {
  const sql = `
    SELECT c.*,
           u.nombres AS estudiante,
           u.correo,
           o.titulo AS oferta,
           e.razon_social AS empresa
    FROM cartas c
    INNER JOIN estudiantes est ON c.id_estudiante = est.id_estudiante
    INNER JOIN usuarios u ON est.id_usuario = u.id_usuario
    INNER JOIN ofertas o ON c.id_oferta = o.id_oferta
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/cartas/:id - consultar una carta
router.get('/:id', requireStaffAccess, (req, res) => {
  const { id } = req.params;

  const sql = `
    SELECT c.*,
           u.nombres AS estudiante,
           u.correo,
           o.titulo AS oferta,
           e.razon_social AS empresa
    FROM cartas c
    INNER JOIN estudiantes est ON c.id_estudiante = est.id_estudiante
    INNER JOIN usuarios u ON est.id_usuario = u.id_usuario
    INNER JOIN ofertas o ON c.id_oferta = o.id_oferta
    INNER JOIN empresas e ON o.id_empresa = e.id_empresa
    WHERE c.id_carta = ?
  `;

  db.query(sql, [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) {
      return res.status(404).json({ error: 'Carta no encontrada' });
    }

    res.json(results[0]);
  });
});

// POST /api/cartas - solicitar una carta
router.post('/', requireStaffAccess, (req, res) => {
  const { id_estudiante, id_oferta } = req.body;

  if (!id_estudiante || !id_oferta) {
    return res.status(400).json({
      error: 'Faltan datos: id_estudiante e id_oferta'
    });
  }

  const sql = `
    INSERT INTO cartas
    (id_estudiante, id_oferta, fecha, ruta_pdf, estado)
    VALUES (?, ?, CURDATE(), 'pendiente.pdf', 'Solicitada')
  `;

  db.query(sql, [id_estudiante, id_oferta], (err, result) => {
    if (err) return res.status(500).json({ error: err.message });

    res.status(201).json({
      id_carta: result.insertId,
      mensaje: 'Carta solicitada'
    });
  });
});

// PUT /api/cartas/:id - actualizar carta
router.put('/:id', requireStaffAccess, (req, res) => {
  const { id } = req.params;
  const { ruta_pdf, estado } = req.body;

  if (!ruta_pdf || !estado) {
    return res.status(400).json({
      error: 'Faltan datos: ruta_pdf y estado'
    });
  }

  const sql = `
    UPDATE cartas
    SET ruta_pdf = ?, estado = ?
    WHERE id_carta = ?
  `;

  db.query(sql, [ruta_pdf, estado, id], (err) => {
    if (err) return res.status(500).json({ error: err.message });

    res.json({ mensaje: 'Carta actualizada' });
  });
});

// DELETE /api/cartas/:id - eliminar una carta
router.delete('/:id', requireStaffAccess, (req, res) => {
  const { id } = req.params;

  db.query('DELETE FROM cartas WHERE id_carta = ?', [id], (err) => {
    if (err) return res.status(500).json({ error: err.message });

    res.json({ mensaje: 'Carta eliminada' });
  });
});

module.exports = router;