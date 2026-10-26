// routes/usuarios.js - Endpoints del módulo de usuarios
const express = require('express');
const db = require('../db');               // conexión a MySQL
const bcrypt = require('bcryptjs');        // para cifrar contraseñas
const {
  createSession,
  requireAuthentication,
  requireCompletedFirstLogin,
  requireCoordinator,
  completeFirstLogin,
  destroySession,
} = require('../middleware/auth');

const router = express.Router();

// GET /api/usuarios - listar usuarios (sin exponer contraseñas)
router.get('/', requireAuthentication, requireCompletedFirstLogin, requireCoordinator, (req, res) => {
  const sql = 'SELECT id_usuario, nombres, correo, id_rol FROM usuarios';
  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/usuarios/:id - traer un usuario por su id
router.get('/:id', requireAuthentication, requireCompletedFirstLogin, (req, res) => {
  const { id } = req.params;
  if (Number(id) !== req.auth.id_usuario && req.auth.id_rol !== 1) {
    return res.status(403).json({ error: 'No tienes permiso para consultar esta cuenta.' });
  }
  const sql = 'SELECT id_usuario, nombres, correo, id_rol FROM usuarios WHERE id_usuario = ?';
  db.query(sql, [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json(results[0]);
  });
});

router.delete('/sesion', requireAuthentication, (req, res) => {
  destroySession(req.auth.token);
  return res.json({ mensaje: 'Sesión cerrada correctamente.' });
});

// POST /api/usuarios - crear usuario (la contraseña se guarda CIFRADA)
router.post('/', requireAuthentication, requireCompletedFirstLogin, requireCoordinator, (req, res) => {
  const { nombres, correo, contrasena, id_rol } = req.body;
  if (!nombres || !correo || !contrasena || !id_rol) {
    return res.status(400).json({ error: 'Faltan datos: nombres, correo, contrasena, id_rol' });
  }
  const hash = bcrypt.hashSync(contrasena, 10);   // cifra la contraseña
  const sql = 'INSERT INTO usuarios (nombres, correo, contrasena, id_rol) VALUES (?, ?, ?, ?)';
  db.query(sql, [nombres, correo, hash, id_rol], (err, result) => {
    if (err) return res.status(500).json({ error: err.message });
    res.status(201).json({ id_usuario: result.insertId, mensaje: 'Usuario creado' });
  });
});

// POST /api/usuarios/login - validar credenciales
router.post('/login', (req, res) => {
  const { correo, contrasena, rol_permitido } = req.body;

  if (!correo || !contrasena) {
    return res.status(400).json({
      error: 'Debe indicar correo y contrasena'
    });
  }
  const correoNormalizado = String(correo).trim().toLowerCase();

  const sql = `
    SELECT u.id_usuario, u.nombres, u.cedula, u.correo, u.contrasena,
           u.id_rol, u.activo, u.primer_ingreso, r.nombre AS rol,
           estudiante.id_estudiante, estudiante.programa, estudiante.nivel,
           estudiante.semestre,
           permisos.puede_editar, permisos.version_sesion,
           COALESCE(e.id_empresa, l.id_empresa) AS id_empresa,
           l.id_lider, l.cargo, l.telefono AS telefono_contacto,
           l.correo AS correo_contacto
    FROM usuarios u
    INNER JOIN roles r ON u.id_rol = r.id_rol
    LEFT JOIN empresas e ON e.id_usuario = u.id_usuario
    LEFT JOIN lideres l ON l.id_usuario = u.id_usuario
    LEFT JOIN permisos_asesor permisos ON permisos.id_usuario = u.id_usuario
    LEFT JOIN estudiantes estudiante
      ON estudiante.id_usuario = u.id_usuario
      AND estudiante.id_estudiante = (
        SELECT e2.id_estudiante FROM estudiantes e2
        WHERE e2.id_usuario = u.id_usuario
        ORDER BY e2.semestre DESC, e2.id_estudiante DESC
        LIMIT 1
      )
    WHERE u.correo = ?
  `;

  db.query(sql, [correoNormalizado], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });

    if (results.length === 0) {
      return res.status(401).json({ error: 'Correo o contrasena incorrectos' });
    }

    const usuario = results[0];

    const rolesPermitidos = Array.isArray(rol_permitido)
      ? rol_permitido.map(Number)
      : rol_permitido !== undefined
        ? [Number(rol_permitido)]
        : null;

    if (rolesPermitidos && !rolesPermitidos.includes(Number(usuario.id_rol))) {
      return res.status(403).json({
        error: 'Este acceso corresponde a otro tipo de usuario.',
      });
    }

    if (!usuario.activo) {
      return res.status(403).json({
        error: 'La cuenta está pendiente de habilitación por la Coordinación.',
      });
    }

    const contrasenaValida = bcrypt.compareSync(contrasena, usuario.contrasena);

    if (!contrasenaValida) {
      return res.status(401).json({ error: 'Correo o contrasena incorrectos' });
    }
    if (Number(usuario.id_rol) === 4 && usuario.puede_editar == null) {
      return res.status(403).json({ error: 'Solicita al coordinador que habilite tu acceso.' });
    }

    const token = createSession(usuario);
    res.json({
      token,
      id_usuario: usuario.id_usuario,
      nombres: usuario.nombres,
      correo: usuario.correo,
      documento: usuario.cedula || null,
      id_rol: usuario.id_rol,
      rol: usuario.rol,
      activo: Boolean(usuario.activo),
      id_estudiante: usuario.id_estudiante || null,
      programa: usuario.programa || null,
      nivel: usuario.nivel || null,
      semestre: usuario.semestre || null,
      id_empresa: usuario.id_empresa || null,
      id_lider: usuario.id_lider || null,
      contacto: usuario.id_lider ? {
        id_lider: usuario.id_lider,
        id_empresa: usuario.id_empresa,
        nombres: usuario.nombres,
        cargo: usuario.cargo,
        correo: usuario.correo_contacto || usuario.correo,
        telefono: usuario.telefono_contacto,
        razon_social: null,
      } : null,
      primer_ingreso: Boolean(usuario.primer_ingreso),
      puede_editar: Number(usuario.id_rol) === 4 ? Boolean(usuario.puede_editar) : undefined,
    });
  });
});

// PUT /api/usuarios/:id/contrasena - cambio de contraseña del primer ingreso
router.put('/:id/contrasena', requireAuthentication, (req, res) => {
  const { id } = req.params;
  const { contrasena_actual, nueva_contrasena } = req.body;

  if (Number(id) !== req.auth.id_usuario) {
    return res.status(403).json({ error: 'Solo puedes cambiar la contraseña de tu propia cuenta.' });
  }
  if (typeof contrasena_actual !== 'string' || typeof nueva_contrasena !== 'string' || !contrasena_actual || !nueva_contrasena) {
    return res.status(400).json({ error: 'Debe indicar la contraseña actual y la nueva contraseña' });
  }

  if (nueva_contrasena.length < 6 || nueva_contrasena.length > 15) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener entre 6 y 15 caracteres.' });
  }

  db.query(
    'SELECT id_usuario, contrasena, activo, primer_ingreso FROM usuarios WHERE id_usuario = ?',
    [id],
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      if (results.length === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
      if (!results[0].activo) return res.status(403).json({ error: 'El usuario no está activo' });
      if (results[0].primer_ingreso && contrasena_actual.length > 10) {
        return res.status(400).json({ error: 'La cédula debe tener máximo 10 caracteres.' });
      }
      if (!bcrypt.compareSync(contrasena_actual, results[0].contrasena)) {
        return res.status(401).json({ error: 'La contraseña actual no es correcta' });
      }
      if (results[0].primer_ingreso && nueva_contrasena === contrasena_actual) {
        return res.status(400).json({ error: 'La nueva contraseña debe ser distinta a la cédula.' });
      }

      const hash = bcrypt.hashSync(nueva_contrasena, 10);
      db.query(
        'UPDATE usuarios SET contrasena = ?, primer_ingreso = 0 WHERE id_usuario = ?',
        [hash, id],
        (updateError) => {
          if (updateError) return res.status(500).json({ error: updateError.message });
          completeFirstLogin(req.auth.token);
          return res.json({ mensaje: 'Contraseña actualizada correctamente' });
        },
      );
    },
  );
});

// PUT /api/usuarios/:id - actualizar (si viene contrasena, se vuelve a cifrar)
router.put('/:id', requireAuthentication, requireCompletedFirstLogin, requireCoordinator, (req, res) => {
  const { id } = req.params;
  const { nombres, correo, contrasena, id_rol } = req.body;
  if (contrasena) {
    const hash = bcrypt.hashSync(contrasena, 10);
    db.query('UPDATE usuarios SET nombres = ?, correo = ?, contrasena = ?, id_rol = ? WHERE id_usuario = ?',
      [nombres, correo, hash, id_rol, id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ mensaje: 'Usuario actualizado' });
      });
  } else {
    db.query('UPDATE usuarios SET nombres = ?, correo = ?, id_rol = ? WHERE id_usuario = ?',
      [nombres, correo, id_rol, id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ mensaje: 'Usuario actualizado' });
      });
  }
});

// DELETE /api/usuarios/:id - eliminar un usuario
router.delete('/:id', requireAuthentication, requireCompletedFirstLogin, requireCoordinator, (req, res) => {
  const { id } = req.params;
  db.query('DELETE FROM usuarios WHERE id_usuario = ?', [id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ mensaje: 'Usuario eliminado' });
  });
});

module.exports = router;
