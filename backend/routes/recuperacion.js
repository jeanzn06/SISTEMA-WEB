const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { enviarCorreo, plantillaCorreo, correoConfigurado } = require('../services/correo');
const { destroyUserSessions } = require('../middleware/auth');

const router = express.Router();
const solicitudes = new Map();
const mensajeSolicitud = 'Si el correo corresponde a una cuenta habilitada, recibirás un código. Revisa también la carpeta de correo no deseado.';
const mensajeCodigo = 'El código no es válido, venció o alcanzó el límite de intentos. Solicita uno nuevo.';
const cuentaPermitida = `
  u.activo = 1 AND (
    u.id_rol = 3 OR (u.id_rol = 2 AND (
      EXISTS (SELECT 1 FROM empresas e WHERE e.id_usuario = u.id_usuario AND e.estado = 'Activa')
      OR EXISTS (SELECT 1 FROM lideres l JOIN empresas e ON e.id_empresa = l.id_empresa
                 WHERE l.id_usuario = u.id_usuario AND e.estado = 'Activa')
    ))
  )`;

function correoValido(valor) {
  return typeof valor === 'string' && valor.length <= 150 && /^\S+@\S+\.\S+$/.test(valor);
}

function limitarSolicitud(correo) {
  const ahora = Date.now();
  for (const [clave, vence] of solicitudes) {
    if (vence <= ahora) solicitudes.delete(clave);
  }
  if (solicitudes.has(correo) || solicitudes.size >= 10000) return false;
  solicitudes.set(correo, ahora + 60000);
  return true;
}

router.post('/solicitar', async (req, res) => {
  const body = req.body || {};
  const correo = typeof body.correo === 'string' ? body.correo.trim().toLowerCase() : '';
  if (!correoValido(correo)) return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
  if (!correoConfigurado) return res.status(503).json({ error: 'El servicio de correo no está configurado. Contacta a coordinación.' });
  if (!limitarSolicitud(correo)) return res.json({ mensaje: mensajeSolicitud });

  let connection;
  let idUsuario;
  let codigoHash;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [usuarios] = await connection.execute(
      `SELECT u.id_usuario, u.contrasena FROM usuarios u WHERE u.correo = ? AND ${cuentaPermitida} FOR UPDATE`, [correo],
    );
    if (!usuarios.length) {
      await connection.commit();
      return res.json({ mensaje: mensajeSolicitud });
    }
    idUsuario = usuarios[0].id_usuario;
    const [previas] = await connection.execute(
      'SELECT solicitado_en > DATE_SUB(NOW(), INTERVAL 60 SECOND) AS reciente FROM recuperaciones_contrasena WHERE id_usuario = ? FOR UPDATE',
      [idUsuario],
    );
    if (previas.length && previas[0].reciente) {
      await connection.commit();
      return res.json({ mensaje: mensajeSolicitud });
    }
    const codigo = String(crypto.randomInt(0, 100000000)).padStart(8, '0');
    codigoHash = await bcrypt.hash(codigo, 10);
    await connection.execute(
      `INSERT INTO recuperaciones_contrasena (id_usuario, codigo_hash, contrasena_hash, vence_en, solicitado_en, intentos)
       VALUES (?, ?, SHA2(?, 256), DATE_ADD(NOW(), INTERVAL 15 MINUTE), NOW(), 0)
       ON DUPLICATE KEY UPDATE codigo_hash = VALUES(codigo_hash), contrasena_hash = VALUES(contrasena_hash), vence_en = VALUES(vence_en),
         solicitado_en = VALUES(solicitado_en), intentos = 0`,
      [idUsuario, codigoHash, usuarios[0].contrasena],
    );
    await connection.commit();
    connection.release();
    connection = null;
    try {
      const enviado = await enviarCorreo({
        para: correo,
        asunto: 'Código para recuperar tu contraseña',
        texto: `Tu código de recuperación es ${codigo}. Vence en 15 minutos. Si no solicitaste este código, ignora este correo y no lo compartas.`,
        html: plantillaCorreo({
          etiqueta: 'Recuperación de cuenta',
          titulo: 'Recupera tu contraseña',
          contenido: `<p>Tu código de recuperación es <strong>${codigo}</strong>. Vence en 15 minutos.</p><p>Si no lo solicitaste, ignora este correo y no compartas el código.</p>`,
        }),
      });
      if (!enviado) throw new Error('El servicio de correo no envió el mensaje.');
    } catch (error) {
      console.error('No fue posible enviar el código de recuperación:', error.message);
      await db.promise().execute('DELETE FROM recuperaciones_contrasena WHERE id_usuario = ? AND codigo_hash = ?', [idUsuario, codigoHash]);
    }
    return res.json({ mensaje: mensajeSolicitud });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('Error al solicitar recuperación:', error.message);
    return res.status(500).json({ error: 'No fue posible procesar la solicitud. Inténtalo más tarde.' });
  } finally {
    if (connection) connection.release();
  }
});

router.post('/confirmar', async (req, res) => {
  const body = req.body || {};
  const correo = typeof body.correo === 'string' ? body.correo.trim().toLowerCase() : '';
  const { codigo, nueva_contrasena: nueva } = body;
  if (!correoValido(correo) || typeof codigo !== 'string' || !/^\d{8}$/.test(codigo)) {
    return res.status(400).json({ error: 'Ingresa un correo válido y un código de 8 dígitos.' });
  }
  if (typeof nueva !== 'string' || nueva.length < 6 || nueva.length > 15) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener entre 6 y 15 caracteres.' });
  }

  let connection;
  let actualizada = false;
  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT u.id_usuario, u.cedula, u.primer_ingreso, r.codigo_hash, r.intentos,
              (r.vence_en > NOW() AND r.contrasena_hash = SHA2(u.contrasena, 256)) AS vigente
       FROM usuarios u JOIN recuperaciones_contrasena r ON r.id_usuario = u.id_usuario
       WHERE u.correo = ? AND ${cuentaPermitida} FOR UPDATE`, [correo],
    );
    const row = rows[0];
    if (!row || !row.vigente || row.intentos >= 5) {
      await connection.commit();
      return res.status(400).json({ error: mensajeCodigo });
    }
    if (!await bcrypt.compare(codigo, row.codigo_hash)) {
      await connection.execute('UPDATE recuperaciones_contrasena SET intentos = intentos + 1 WHERE id_usuario = ?', [row.id_usuario]);
      await connection.commit();
      return res.status(400).json({ error: mensajeCodigo });
    }
    if (row.primer_ingreso && nueva === row.cedula) {
      await connection.commit();
      return res.status(400).json({ error: 'La nueva contraseña debe ser distinta a la cédula.' });
    }
    const hash = await bcrypt.hash(nueva, 10);
    await connection.execute('UPDATE usuarios SET contrasena = ?, primer_ingreso = 0 WHERE id_usuario = ?', [hash, row.id_usuario]);
    await connection.execute('DELETE FROM recuperaciones_contrasena WHERE id_usuario = ?', [row.id_usuario]);
    await connection.commit();
    actualizada = true;
    destroyUserSessions(row.id_usuario);
    return res.json({ mensaje: 'Contraseña actualizada. Ya puedes iniciar sesión.' });
  } catch (error) {
    if (connection && !actualizada) await connection.rollback();
    console.error('Error al confirmar recuperación:', error.message);
    return res.status(500).json({ error: actualizada
      ? 'La contraseña se cambió, pero no se pudieron cerrar todas las sesiones. Contacta a coordinación.'
      : 'No fue posible completar la recuperación. Inténtalo nuevamente.' });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
