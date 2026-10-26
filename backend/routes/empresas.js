// routes/empresas.js - Endpoints del módulo de empresas
const express = require('express');
const crypto = require('node:crypto');
const db = require('../db');        // la conexión a MySQL que ya tenemos
const bcrypt = require('bcryptjs');
const { enviarCorreo, plantillaCorreo, escaparHtml } = require('../services/correo');
const {
  requireStaffAccess,
  requireCoordinatorAccess,
  requireAuthentication,
  requireCompletedFirstLogin,
  requireCompany,
} = require('../middleware/auth');
const { validarRegistroEmpresa, validarUrl, validarNombreCargoContacto } = require('../utils/validacionesEmpresa');
const { esCedulaEmpresaValida, nitSinFormatoSql, normalizarNit, normalizarTelefono } = require('../utils/validaciones');
const { verificarPaginaWeb } = require('../utils/verificarPaginaWeb');

const router = express.Router();    // crea el router
const updateTokens = new Map();
const UPDATE_TOKEN_DURATION_MS = 5 * 60 * 1000;
const hashUpdateToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const urlSistema = () => {
  const valor = (process.env.FRONTEND_URL || 'https://gestion-practicas-poli.netlify.app/').trim();
  let url;
  try {
    url = new URL(valor);
  } catch {
    throw new Error('FRONTEND_URL debe ser una dirección web válida.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('FRONTEND_URL debe usar HTTP o HTTPS y no contener credenciales.');
  }
  return url.href;
};
const enviarCorreoActivacion = (empresa) => {
  const enlace = urlSistema();
  return enviarCorreo({
    para: empresa.correo,
    asunto: 'Tu empresa ya puede ingresar al sistema',
    texto: `La empresa ${empresa.razon_social} fue habilitada por la Coordinación. Tu empresa está activa para crear ofertas de empleo.\n\nIngresa al sistema: ${enlace}\n\nPuedes ingresar con:\nCorreo: ${empresa.correo}\nContraseña temporal (cédula registrada): ${empresa.cedula}\n\nEn el primer ingreso el sistema te solicitará cambiar la contraseña.`,
    html: plantillaCorreo({
      etiqueta: 'Cuenta habilitada',
      titulo: 'Tu empresa ya puede ingresar',
      contenido: `<p>La empresa <strong>${escaparHtml(empresa.razon_social)}</strong> fue habilitada por la Coordinación. Tu empresa está activa para crear ofertas de empleo.</p><p>Ya puedes ingresar al sistema con el correo registrado.</p>`,
      detalle: `<a href="${escaparHtml(enlace)}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#17543f;color:#ffffff;text-decoration:none;font-weight:bold">Ingresar al sistema</a><br><br><strong>Correo:</strong> ${escaparHtml(empresa.correo)}<br><strong>Contraseña temporal (cédula registrada):</strong> ${escaparHtml(empresa.cedula)}<br><br><span style="color:#b42323"><strong>Importante:</strong> en el primer ingreso el sistema te solicitará cambiar la contraseña.</span>`,
    }),
  });
};
let verificacionesActivas = 0;

router.post('/verificar-pagina-web', async (req, res) => {
  const direccion = req.body?.pagina_web;
  if (typeof direccion !== 'string' || !direccion.trim() || direccion.length > 255) {
    return res.status(400).json({ error: 'Ingresa una página web válida de hasta 255 caracteres.' });
  }
  if (verificacionesActivas >= 10) {
    return res.status(503).json({ error: 'La verificación está ocupada. Inténtalo nuevamente.' });
  }
  verificacionesActivas += 1;
  try {
    const accesible = await verificarPaginaWeb(direccion.trim());
    return res.json({ accesible });
  } catch (error) {
    console.warn('No fue posible verificar la página web:', error.message);
    return res.json({ accesible: false });
  } finally {
    verificacionesActivas -= 1;
  }
});

const requireCompanyUpdateToken = (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^CompanyUpdate\s+([a-f0-9]{64})$/i);
  const tokenHash = match ? hashUpdateToken(match[1]) : null;
  const updateToken = tokenHash ? updateTokens.get(tokenHash) : null;

  if (!updateToken || updateToken.expiresAt <= Date.now() || String(updateToken.idEmpresa) !== String(req.params.id)) {
    if (updateToken?.expiresAt <= Date.now()) updateTokens.delete(tokenHash);
    return res.status(401).json({ error: 'La verificación para actualizar expiró o no es válida. Verifica los datos nuevamente.' });
  }

  req.companyUpdateTokenHash = tokenHash;
  return next();
};

// GET /api/empresas - listar todas las empresas
router.get('/', (req, res) => {
  const sql = `
  SELECT e.*, u.correo,
         l.nombres AS lider,
         l.cargo AS cargo_lider,
         l.correo AS correo_lider,
         l.telefono AS telefono_lider
  FROM empresas e
  INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
  LEFT JOIN lideres l ON l.id_empresa = e.id_empresa AND l.id_usuario = e.id_usuario
  ORDER BY CASE e.estado WHEN 'Pendiente' THEN 0 ELSE 1 END, e.razon_social ASC
`;
  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/empresas/:id - traer una empresa por su id
router.get('/:id', (req, res) => {
  const { id } = req.params;
  const sql = 'SELECT * FROM empresas WHERE id_empresa = ?';
  db.query(sql, [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) return res.status(404).json({ error: 'Empresa no encontrada' });
    res.json(results[0]);
  });
});

// POST /api/empresas - registra la empresa como pendiente de habilitación
router.post('/', (req, res) => {
  let registro;
  try {
    registro = validarRegistroEmpresa(req.body);
  } catch (validationError) {
    return res.status(400).json({ error: validationError.message });
  }
  const {
    nombreEmpresa,
    nombreLider,
    cargoLider,
    correoUsuario,
    correoLider,
    cedulaEmpresa,
    nitNormalizado,
    sector,
    direccion,
    telefonoNormalizado,
    telefonoLiderNormalizado,
    paginaWeb,
  } = registro;

  db.getConnection((conexionError, connection) => {
    if (conexionError) {
      console.error('No fue posible obtener una conexión para registrar la empresa:', conexionError);
      return res.status(500).json({ error: 'No fue posible registrar la empresa. Inténtalo más tarde.' });
    }

    const consulta = (sql, valores) => new Promise((resolve, reject) => {
      connection.query(sql, valores, (err, resultado) => (err ? reject(err) : resolve(resultado)));
    });

    connection.beginTransaction(async (inicioError) => {
      if (inicioError) {
        connection.release();
        console.error('No fue posible iniciar el registro de la empresa:', inicioError);
        return res.status(500).json({ error: 'No fue posible registrar la empresa. Inténtalo más tarde.' });
      }

    try {
      const roles = await consulta('SELECT id_rol FROM roles WHERE nombre = ? LIMIT 1', ['Empresa']);
      if (roles.length === 0) {
        throw new Error('No existe el rol Empresa en la base de datos');
      }

      const duplicados = await consulta(
        `SELECT u.id_usuario FROM usuarios u LEFT JOIN empresas e ON e.id_usuario = u.id_usuario WHERE u.correo = ? OR u.cedula = ? OR ${nitSinFormatoSql('e.nit')} = ? LIMIT 1`,
        [correoUsuario, cedulaEmpresa, nitNormalizado.replace(/\D/g, '')],
      );
      if (duplicados.length > 0) {
        const error = new Error('El correo o el NIT ya está registrado');
        error.code = 'ER_DUP_ENTRY';
        throw error;
      }

      // La contraseña se asigna al activar la empresa, no durante el registro.
      const hashPendiente = bcrypt.hashSync(`${cedulaEmpresa}-${Date.now()}`, 10);
      const usuario = await consulta(
        'INSERT INTO usuarios (nombres, cedula, correo, contrasena, id_rol, activo, primer_ingreso) VALUES (?, ?, ?, ?, ?, 0, 1)',
        [nombreEmpresa, cedulaEmpresa, correoUsuario, hashPendiente, roles[0].id_rol],
      );

      const empresaCreada = await consulta(
  'INSERT INTO empresas (id_usuario, nit, razon_social, sector, direccion, telefono, pagina_web, estado) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  [
    usuario.insertId,
    nitNormalizado,
    nombreEmpresa,
    sector || null,
    direccion || null,
    telefonoNormalizado,
    paginaWeb,
    'Pendiente',
  ],
);

    await consulta(
  'INSERT INTO lideres (nombres, cargo, correo, telefono, cedula, id_usuario, id_empresa) VALUES (?, ?, ?, ?, ?, ?, ?)',
  [
    nombreLider,
    cargoLider,
    correoLider,
    telefonoLiderNormalizado,
    cedulaEmpresa,
    usuario.insertId,
    empresaCreada.insertId,
  ],
);
      connection.commit(async (commitError) => {
        if (commitError) {
          return connection.rollback(() => {
            connection.release();
            console.error('No fue posible confirmar el registro de la empresa:', commitError);
            return res.status(500).json({ error: 'No pudimos confirmar el registro. Consulta con coordinación antes de intentarlo de nuevo.' });
          });
        }
        connection.release();

        const notificaciones = [
          {
            destinatario: 'coordinación',
            correo: {
              para: process.env.CORREO_PRUEBA
                || process.env.SMTP_USER
                || process.env.CORREO_VALIDACION
                || 'validaciondecompetencias@elpoli.edu.co',
              asunto: 'Nueva empresa pendiente de habilitación',
              texto: `La empresa ${nombreEmpresa} se registró y está pendiente de revisión.\nCorreo: ${correoUsuario}`,
              html: plantillaCorreo({
                etiqueta: 'Nueva solicitud',
                titulo: 'Empresa pendiente de validación',
                contenido: `<p>Se registró una nueva empresa en el Sistema de Gestión de Prácticas Profesionales.</p><p><strong>Razón social:</strong> ${escaparHtml(nombreEmpresa)}<br><strong>NIT:</strong> ${escaparHtml(nitNormalizado)}<br><strong>Correo:</strong> ${escaparHtml(correoUsuario)}<br><strong>Contacto:</strong> ${escaparHtml(nombreLider)}</p>`,
                detalle: '<strong>Estado actual:</strong> Pendiente de revisión por Coordinación.',
              }),
            },
          },
          {
            destinatario: 'empresa',
            correo: {
              para: correoUsuario,
              asunto: 'Registro de empresa recibido',
              texto: `La solicitud de registro de ${nombreEmpresa} fue recibida y está pendiente de revisión por Coordinación. Cuando la empresa sea habilitada, recibirás otro correo con las instrucciones de ingreso.`,
              html: plantillaCorreo({
                etiqueta: 'Registro recibido',
                titulo: 'Tu empresa está pendiente de revisión',
                contenido: `<p>Recibimos la solicitud de registro de <strong>${escaparHtml(nombreEmpresa)}</strong>.</p><p>Coordinación revisará la solicitud y te avisará cuando la empresa sea habilitada.</p>`,
                detalle: '<strong>Estado actual:</strong> Pendiente de revisión por Coordinación.',
              }),
            },
          },
        ];
        const resultados = await Promise.allSettled(notificaciones.map(({ correo }) => enviarCorreo(correo)));
        const fallidos = resultados.flatMap((resultado, indice) => {
          if (resultado.status === 'fulfilled' && resultado.value === true) return [];
          console.error(`No fue posible enviar el correo a ${notificaciones[indice].destinatario}:`, resultado.status === 'rejected' ? resultado.reason : 'Servicio de correo no disponible');
          return [notificaciones[indice].destinatario];
        });

        return res.status(201).json({
          id_usuario: usuario.insertId,
          id_empresa: empresaCreada.insertId,
          estado: 'Pendiente',
          mensaje: fallidos.length
            ? `Empresa registrada y pendiente de habilitación, pero no se pudo enviar el correo a ${fallidos.join(' y ')}. Contacta a coordinación; no necesitas registrarla de nuevo.`
            : 'Empresa registrada. Se envió una confirmación y debe esperar la habilitación de Coordinación.',
          correos_enviados: {
            coordinacion: !fallidos.includes('coordinación'),
            empresa: !fallidos.includes('empresa'),
          },
        });
      });
    } catch (error) {
      connection.rollback(() => {
        connection.release();
        if (error.code === 'ER_DUP_ENTRY') {
          return res.status(409).json({ error: 'El correo o un dato único ya está registrado' });
        }
        console.error('No fue posible registrar la empresa:', error);
        return res.status(500).json({ error: 'No fue posible registrar la empresa. Inténtalo más tarde.' });
      });
    }
    });
  });
});
// POST /api/empresas/verificar-actualizacion
router.post('/verificar-actualizacion', (req, res) => {
  const { tipo, valor } = req.body;
  if (!['nit', 'correo', 'cedula'].includes(tipo) || typeof valor !== 'string' || !valor.trim()) {
    return res.status(400).json({ error: 'Selecciona NIT, correo o cédula e ingresa el dato registrado.' });
  }
  let identificador = valor.trim();
  let condicion;
  if (tipo === 'nit') {
    const nit = normalizarNit(identificador);
    if (!nit) return res.status(400).json({ error: 'El NIT debe tener entre 1 y 10 números.' });
    identificador = nit.replace(/\D/g, '');
    condicion = `${nitSinFormatoSql('e.nit')} = ?`;
  } else if (tipo === 'correo') {
    identificador = identificador.toLowerCase();
    if (identificador.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identificador)) {
      return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
    }
    condicion = 'LOWER(u.correo) = ?';
  } else {
    if (!esCedulaEmpresaValida(identificador)) return res.status(400).json({ error: 'La cédula debe tener entre 5 y 10 números.' });
    condicion = 'u.cedula = ?';
  }

  const sql = `
    SELECT
      e.id_empresa,
      e.nit,
      e.razon_social,
      e.sector,
      e.direccion,
      e.telefono,
      e.pagina_web,
      u.id_usuario,
      u.correo,
      l.id_lider,
      l.nombres AS contacto,
      l.cargo AS cargo_contacto,
      l.correo AS correo_contacto,
      l.telefono AS telefono_contacto
    FROM empresas e
    INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
    LEFT JOIN lideres l ON l.id_usuario = u.id_usuario
    WHERE ${condicion}
    LIMIT 1
  `;

  db.query(sql, [identificador], (error, results) => {
    if (error) {
      return res.status(500).json({ error: error.message });
    }

    if (!results.length) {
      return res.status(401).json({
        error: 'No se encontró una empresa con el dato ingresado.',
      });
    }

    for (const [tokenHash, token] of updateTokens) {
      if (token.expiresAt <= Date.now()) updateTokens.delete(tokenHash);
    }
    const updateToken = crypto.randomBytes(32).toString('hex');
    updateTokens.set(hashUpdateToken(updateToken), {
      idEmpresa: results[0].id_empresa,
      expiresAt: Date.now() + UPDATE_TOKEN_DURATION_MS,
    });

    return res.json({ ...results[0], updateToken });
  });
});
// PATCH /api/empresas/:id/activar - habilita el acceso inicial de la empresa
router.patch('/:id/activar', requireCoordinatorAccess, (req, res) => {
  const { id } = req.params;

  db.getConnection((conexionError, connection) => {
    if (conexionError) return res.status(500).json({ error: conexionError.message });

    const consulta = (sql, valores) => new Promise((resolve, reject) => {
      connection.query(sql, valores, (err, resultado) => (err ? reject(err) : resolve(resultado)));
    });

    connection.beginTransaction(async (inicioError) => {
      if (inicioError) {
        connection.release();
        return res.status(500).json({ error: inicioError.message });
      }

      try {
        const empresas = await consulta(
          `SELECT e.id_empresa, e.razon_social, e.estado, e.id_usuario, u.correo, u.cedula
           FROM empresas e INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
           WHERE e.id_empresa = ? FOR UPDATE`,
          [id],
        );
        if (empresas.length === 0) throw Object.assign(new Error('Empresa no encontrada'), { code: 'NOT_FOUND' });

        const empresa = empresas[0];
        if (empresa.estado === 'Activa') throw Object.assign(new Error('La empresa ya está activa'), { code: 'ALREADY_ACTIVE' });
        if (!empresa.cedula) throw Object.assign(new Error('No se puede activar la empresa porque no tiene una cédula registrada'), { code: 'MISSING_CEDULA' });

        const hashCedula = bcrypt.hashSync(empresa.cedula, 10);
        await consulta('UPDATE usuarios SET contrasena = ?, activo = 1, primer_ingreso = 1 WHERE id_usuario = ?', [hashCedula, empresa.id_usuario]);
        await consulta("UPDATE empresas SET estado = 'Activa', fecha_activacion = NOW() WHERE id_empresa = ?", [id]);
        await consulta("INSERT INTO notificaciones (id_usuario, mensaje, tipo) VALUES (?, ?, 'Empresa habilitada')", [empresa.id_usuario, 'Tu empresa está activa para crear ofertas de empleo. Ingresa con tu correo y usa tu cédula como contraseña inicial.']);

        connection.commit(async (commitError) => {
          connection.release();
          if (commitError) return res.status(500).json({ error: commitError.message });

          let correoEnviado = false;
          try {
            correoEnviado = await enviarCorreoActivacion(empresa);
          } catch (correoError) {
            console.error('No fue posible enviar el correo de habilitación:', correoError.message);
          }
          return res.json({
            mensaje: correoEnviado
              ? 'Empresa activada y correo de habilitación enviado.'
              : 'Empresa activada, pero no se pudo confirmar el envío del correo. Comprueba el servicio y usa «Reenviar correo»; no actives la empresa de nuevo.',
            id_empresa: id,
            correo_enviado: correoEnviado,
          });
        });
      } catch (error) {
        connection.rollback(() => {
          connection.release();
          if (error.code === 'NOT_FOUND') return res.status(404).json({ error: error.message });
          if (error.code === 'ALREADY_ACTIVE') return res.status(409).json({ error: error.message });
          if (error.code === 'MISSING_CEDULA') return res.status(400).json({ error: error.message });
          return res.status(500).json({ error: error.message });
        });
      }
    });
  });
});

router.post('/:id/reenviar-habilitacion', requireCoordinatorAccess, (req, res) => {
  db.query(
    `SELECT e.razon_social, e.estado, u.correo, u.cedula, u.primer_ingreso, u.activo
     FROM empresas e INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
     WHERE e.id_empresa = ?`,
    [req.params.id],
    async (error, rows) => {
      if (error) return res.status(500).json({ error: 'No fue posible consultar la empresa.' });
      if (!rows.length) return res.status(404).json({ error: 'Empresa no encontrada.' });
      const empresa = rows[0];
      if (empresa.estado !== 'Activa' || !empresa.activo || !empresa.primer_ingreso || !empresa.cedula) {
        return res.status(409).json({ error: 'El correo solo se puede reenviar a una cuenta activa que aún no haya cambiado su contraseña inicial.' });
      }
      try {
        if (!await enviarCorreoActivacion(empresa)) {
          return res.status(503).json({ error: 'No se pudo enviar el correo. Revisa la configuración del servicio e intenta de nuevo.' });
        }
        return res.json({ mensaje: 'Correo de habilitación enviado.' });
      } catch (correoError) {
        console.error('No fue posible reenviar el correo de habilitación:', correoError.message);
        return res.status(503).json({ error: 'No se pudo confirmar el envío del correo. Revisa el servicio antes de intentar nuevamente.' });
      }
    },
  );
});

// PUT /api/empresas/:id - actualiza datos de la empresa y del contacto
router.put('/:id', requireCompanyUpdateToken, (req, res) => {
  const { id } = req.params;
  const {
    razon_social,
    sector,
    direccion,
    telefono,
    pagina_web,
    contacto,
  } = req.body;
  const telefonoNormalizado = normalizarTelefono(telefono);
  const telefonoContactoNormalizado = normalizarTelefono(contacto?.telefono);
  let paginaWeb;
  try {
    if (pagina_web != null && typeof pagina_web !== 'string') throw new Error('La página web no es válida.');
    paginaWeb = validarUrl(pagina_web?.trim() || '');
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  if (!razon_social || !sector || !direccion || !telefono) {
    return res.status(400).json({
      error: 'Razón social, actividad económica, dirección y teléfono son obligatorios',
    });
  }
  if (!telefonoNormalizado || !telefonoContactoNormalizado) {
    return res.status(400).json({ error: 'Los teléfonos de la empresa y del contacto deben tener entre 7 y 10 dígitos.' });
  }

  if (!contacto || !contacto.nombres || !contacto.cargo || !contacto.telefono) {
    return res.status(400).json({
      error: 'Nombre, cargo y teléfono del contacto son obligatorios',
    });
  }
  let datosContacto;
  try {
    datosContacto = validarNombreCargoContacto(contacto.nombres, contacto.cargo);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  const updateToken = updateTokens.get(req.companyUpdateTokenHash);
  if (!updateToken || updateToken.expiresAt <= Date.now()) {
    updateTokens.delete(req.companyUpdateTokenHash);
    return res.status(401).json({ error: 'La verificación para actualizar expiró. Verifica los datos nuevamente.' });
  }
  updateTokens.delete(req.companyUpdateTokenHash);

  db.getConnection((connectionError, connection) => {
    if (connectionError) return res.status(500).json({ error: connectionError.message });

    connection.beginTransaction((transactionError) => {
      if (transactionError) {
        connection.release();
        return res.status(500).json({ error: transactionError.message });
      }

      connection.query(
      `SELECT id_usuario
       FROM empresas
       WHERE id_empresa = ?`,
      [id],
      (searchError, companies) => {
        if (searchError) {
          return connection.rollback(() => { connection.release(); res.status(500).json({ error: searchError.message }); });
        }

        if (!companies.length) {
          return connection.rollback(() => {
            connection.release();
            res.status(404).json({ error: 'Empresa no encontrada' });
          });
        }

        const idUsuario = companies[0].id_usuario;

        connection.query(
          `UPDATE empresas
           SET razon_social = ?, sector = ?, direccion = ?, telefono = ?, pagina_web = ?
           WHERE id_empresa = ?`,
          [
            razon_social.trim(),
            sector.trim(),
            direccion.trim(),
            telefonoNormalizado,
            paginaWeb,
            id,
          ],
          (companyError) => {
            if (companyError) {
              return connection.rollback(() => { connection.release(); res.status(500).json({ error: companyError.message }); });
            }

            connection.query(
              `UPDATE lideres
               SET nombres = ?, cargo = ?, telefono = ?
               WHERE id_empresa = ? AND id_usuario = ?`,
              [
                datosContacto.nombreNormalizado,
                datosContacto.cargoNormalizado,
                telefonoContactoNormalizado,
                id,
                idUsuario,
              ],
              (contactError) => {
                if (contactError) {
                  return connection.rollback(() => { connection.release(); res.status(500).json({ error: contactError.message }); });
                }

                connection.commit((commitError) => {
                      if (commitError) {
                        return connection.rollback(() => {
                          connection.release();
                          res.status(500).json({ error: commitError.message });
                        });
                      }
                      connection.release();
                      return res.json({
                        mensaje: 'Datos de la empresa y del contacto actualizados',
                      });
                    });
              },
            );
          },
        );
      },
    );
    });
  });
});

// DELETE /api/empresas/:id - eliminar una empresa
router.delete('/:id', requireCoordinatorAccess, (req, res) => {
  const { id } = req.params;
  db.query('DELETE FROM empresas WHERE id_empresa = ?', [id], (err, result) => {
    if (err) return res.status(500).json({ error: err.message });
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Empresa no encontrada' });
    res.json({ mensaje: 'Empresa eliminada' });
  });
});

module.exports = router;  // exporta el router para usarlo en server.js
