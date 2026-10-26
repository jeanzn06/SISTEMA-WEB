const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireCoordinatorAccess, destroyUserSessions } = require('../middleware/auth');
const { esCedulaEmpresaValida } = require('../utils/validaciones');

const router = express.Router();
router.use(requireCoordinatorAccess);

const datosValidos = ({ nombres, correo, cedula }) =>
  typeof nombres === 'string' && nombres.trim().length >= 3 && nombres.trim().length <= 100
  && !/\d/.test(nombres) && typeof correo === 'string' && correo.trim().length <= 150
  && /^\S+@\S+\.\S+$/.test(correo.trim()) && typeof cedula === 'string'
  && esCedulaEmpresaValida(cedula);

router.get('/', async (req, res) => {
  try {
    const [rows] = await db.promise().query(
      'SELECT u.id_usuario, u.nombres, u.correo, u.cedula, u.activo, p.puede_editar FROM usuarios u LEFT JOIN permisos_asesor p ON p.id_usuario = u.id_usuario WHERE u.id_rol = 4 ORDER BY u.nombres',
    );
    return res.json(rows);
  } catch (error) {
    console.error('No fue posible consultar asesores:', error.message);
    return res.status(500).json({ error: 'No fue posible consultar los asesores.' });
  }
});

router.post('/', async (req, res) => {
  const { nombres, correo, cedula, puede_editar: editar } = req.body || {};
  if (!datosValidos({ nombres, correo, cedula }) || typeof editar !== 'boolean') {
    return res.status(400).json({ error: 'Revisa el nombre, correo, cédula y permiso del asesor.' });
  }
  let connection;
  try {
    const hash = await bcrypt.hash(cedula.trim(), 10);
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'INSERT INTO usuarios (nombres, correo, cedula, contrasena, id_rol, activo, primer_ingreso) VALUES (?, ?, ?, ?, 4, 1, 1)',
      [nombres.trim(), correo.trim().toLowerCase(), cedula.trim(), hash],
    );
    await connection.execute('INSERT INTO permisos_asesor (id_usuario, puede_editar) VALUES (?, ?)', [result.insertId, editar ? 1 : 0]);
    await connection.commit();
    return res.status(201).json({ mensaje: 'Asesor registrado. Debe ingresar con su cédula y cambiar la contraseña.' });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'El correo o la cédula ya pertenece a una cuenta.' });
    console.error('No fue posible registrar el asesor:', error.message);
    return res.status(500).json({ error: 'No fue posible registrar el asesor.' });
  } finally {
    if (connection) connection.release();
  }
});

router.patch('/:id/datos', async (req, res) => {
  const id = Number(req.params.id);
  const { nombres, correo, cedula } = req.body || {};
  if (!Number.isSafeInteger(id) || id <= 0 || !datosValidos({ nombres, correo, cedula })) {
    return res.status(400).json({ error: 'Revisa el nombre, correo y cédula del asesor.' });
  }
  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT id_usuario FROM usuarios WHERE id_usuario = ? AND id_rol = 4 FOR UPDATE', [id]);
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Asesor no encontrado.' });
    }
    await connection.execute('UPDATE usuarios SET nombres = ?, correo = ?, cedula = ? WHERE id_usuario = ?', [nombres.trim(), correo.trim().toLowerCase(), cedula.trim(), id]);
    await connection.execute('UPDATE permisos_asesor SET version_sesion = version_sesion + 1 WHERE id_usuario = ?', [id]);
    await connection.commit();
    destroyUserSessions(id);
    return res.json({ mensaje: 'Datos actualizados. La contraseña no ha cambiado.' });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'El correo o la cédula ya pertenece a una cuenta.' });
    console.error('No fue posible actualizar los datos del asesor:', error.message);
    return res.status(500).json({ error: 'No fue posible actualizar los datos del asesor.' });
  } finally {
    if (connection) connection.release();
  }
});

router.patch('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { puede_editar: editar, activo } = req.body || {};
  if (!Number.isSafeInteger(id) || id <= 0 || typeof editar !== 'boolean' || typeof activo !== 'boolean') {
    return res.status(400).json({ error: 'Indica un asesor y permisos válidos.' });
  }
  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT id_usuario FROM usuarios WHERE id_usuario = ? AND id_rol = 4 FOR UPDATE', [id]);
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Asesor no encontrado.' });
    }
    await connection.execute('UPDATE usuarios SET activo = ? WHERE id_usuario = ?', [activo ? 1 : 0, id]);
    await connection.execute('INSERT INTO permisos_asesor (id_usuario, puede_editar) VALUES (?, ?) ON DUPLICATE KEY UPDATE puede_editar = VALUES(puede_editar), version_sesion = version_sesion + 1', [id, editar ? 1 : 0]);
    await connection.commit();
    destroyUserSessions(id);
    return res.json({ mensaje: 'Permisos actualizados. El asesor debe iniciar sesión nuevamente.' });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('No fue posible actualizar el asesor:', error.message);
    return res.status(500).json({ error: 'No fue posible actualizar el asesor.' });
  } finally {
    if (connection) connection.release();
  }
});

router.post('/:id/restablecer', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Indica un asesor válido.' });
  let connection;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT cedula FROM usuarios WHERE id_usuario = ? AND id_rol = 4 FOR UPDATE', [id]);
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Asesor no encontrado.' });
    }
    if (!esCedulaEmpresaValida(rows[0].cedula)) {
      await connection.rollback();
      return res.status(400).json({ error: 'El asesor no tiene una cédula válida. Corrige sus datos antes de restablecer.' });
    }
    const hash = await bcrypt.hash(rows[0].cedula, 10);
    await connection.execute('UPDATE usuarios SET contrasena = ?, primer_ingreso = 1 WHERE id_usuario = ?', [hash, id]);
    await connection.execute('UPDATE permisos_asesor SET version_sesion = version_sesion + 1 WHERE id_usuario = ?', [id]);
    await connection.commit();
    destroyUserSessions(id);
    return res.json({ mensaje: 'Contraseña restablecida a la cédula. El asesor deberá cambiarla al ingresar.' });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('No fue posible restablecer la contraseña del asesor:', error.message);
    return res.status(500).json({ error: 'No fue posible restablecer la contraseña.' });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
