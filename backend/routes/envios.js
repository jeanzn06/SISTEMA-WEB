// routes/envios.js - Envíos de paquetes de hojas de vida
const express = require('express');
const db = require('../db');
const {
  requireAuthentication,
  requireCompletedFirstLogin,
  requireCompany,
  requireStaffAccess,
} = require('../middleware/auth');
const { isResumeComplete } = require('../utils/resumeCompleteness');
const generarHojaVidaPdf = require('../utils/generarHojaVidaPdf');
const { enviarCorreo, plantillaCorreo, escaparHtml } = require('../services/correo');

const router = express.Router();

// GET /api/envios - listar envíos
router.get('/', requireStaffAccess, (req, res) => {
  const sql = `
    SELECT e.*, o.titulo AS oferta, o.estado AS estado_oferta, u.nombres AS responsable
    FROM envios e
    INNER JOIN ofertas o ON e.id_oferta = o.id_oferta
    LEFT JOIN usuarios u ON e.id_usuario_responsable = u.id_usuario
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// GET /api/envios/empresa/hojas-vida - listar candidatos enviados a la empresa autenticada
router.get(
  '/empresa/hojas-vida',
  requireAuthentication,
  requireCompletedFirstLogin,
  requireCompany,
  (req, res) => {
    const sql = `
      SELECT e.id_envio, e.fecha, e.cantidad,
             o.id_oferta, o.titulo AS oferta,
             hv.id_hv, hv.perfil,
             u.nombres AS estudiante, u.correo AS correo_estudiante
      FROM envios e
      INNER JOIN ofertas o ON o.id_oferta = e.id_oferta
      INNER JOIN envio_hv eh ON eh.id_envio = e.id_envio
      INNER JOIN hojas_vida hv ON hv.id_hv = eh.id_hv
      INNER JOIN estudiantes est ON est.id_estudiante = hv.id_estudiante
      INNER JOIN usuarios u ON u.id_usuario = est.id_usuario
      INNER JOIN postulaciones p
        ON p.id_oferta = e.id_oferta
       AND p.id_hv = hv.id_hv
       AND p.enviado_empresa = 1
      WHERE o.id_empresa = ?
      ORDER BY e.fecha DESC, e.id_envio DESC, u.nombres ASC
    `;

    db.query(sql, [req.auth.id_empresa], (err, results) => {
      if (err) return res.status(500).json({ error: 'No fue posible consultar las hojas de vida recibidas.' });
      return res.json(results);
    });
  },
);

// GET /api/envios/empresa/hojas-vida/:id - consultar una hoja enviada a la empresa autenticada
router.get(
  '/empresa/hojas-vida/:id',
  requireAuthentication,
  requireCompletedFirstLogin,
  requireCompany,
  (req, res) => {
    const idHoja = Number(req.params.id);
    if (!Number.isInteger(idHoja) || idHoja <= 0) {
      return res.status(400).json({ error: 'El identificador de la hoja de vida no es válido.' });
    }

    const sql = `
      SELECT hv.id_hv, hv.perfil, hv.formacion, hv.habilidades,
             hv.datos_formulario, hv.estado_revision,
             CASE WHEN hv.foto_archivo IS NULL THEN 0 ELSE 1 END AS tiene_foto,
             u.nombres, u.correo
      FROM hojas_vida hv
      INNER JOIN estudiantes est ON est.id_estudiante = hv.id_estudiante
      INNER JOIN usuarios u ON u.id_usuario = est.id_usuario
      INNER JOIN envio_hv eh ON eh.id_hv = hv.id_hv
      INNER JOIN envios en ON en.id_envio = eh.id_envio
      INNER JOIN ofertas o ON o.id_oferta = en.id_oferta
      INNER JOIN postulaciones p
        ON p.id_oferta = o.id_oferta
       AND p.id_hv = hv.id_hv
       AND p.enviado_empresa = 1
      WHERE hv.id_hv = ? AND o.id_empresa = ?
      LIMIT 1
    `;

    db.query(sql, [idHoja, req.auth.id_empresa], (err, results) => {
      if (err) return res.status(500).json({ error: 'No fue posible consultar la hoja de vida.' });
      if (!results.length) return res.status(404).json({ error: 'No se encontró una hoja enviada a las ofertas de tu empresa.' });
      return res.json(results[0]);
    });
  },
);

// GET /api/envios/empresa/hojas-vida/:id/foto - consultar la foto de una hoja enviada a la empresa autenticada
router.get(
  '/empresa/hojas-vida/:id/foto',
  requireAuthentication,
  requireCompletedFirstLogin,
  requireCompany,
  (req, res) => {
    const idHoja = Number(req.params.id);
    if (!Number.isInteger(idHoja) || idHoja <= 0) {
      return res.status(400).json({ error: 'El identificador de la hoja de vida no es válido.' });
    }

    const sql = `
      SELECT hv.foto_archivo, hv.foto_mime
      FROM hojas_vida hv
      INNER JOIN envio_hv eh ON eh.id_hv = hv.id_hv
      INNER JOIN envios en ON en.id_envio = eh.id_envio
      INNER JOIN ofertas o ON o.id_oferta = en.id_oferta
      INNER JOIN postulaciones p
        ON p.id_oferta = o.id_oferta
       AND p.id_hv = hv.id_hv
       AND p.enviado_empresa = 1
      WHERE hv.id_hv = ? AND o.id_empresa = ?
      LIMIT 1
    `;

    db.query(sql, [idHoja, req.auth.id_empresa], (err, results) => {
      if (err) return res.status(500).json({ error: 'No fue posible consultar la foto de la hoja de vida.' });
      if (!results.length) return res.status(404).json({ error: 'No se encontró una hoja enviada a las ofertas de tu empresa.' });
      if (!results[0].foto_archivo) return res.status(404).json({ error: 'La hoja de vida no tiene foto registrada.' });
      res.set('Content-Type', results[0].foto_mime);
      res.set('X-Content-Type-Options', 'nosniff');
      return res.send(results[0].foto_archivo);
    });
  },
);

// GET /api/envios/:id - consultar un envío con sus hojas de vida
router.get('/:id', requireStaffAccess, (req, res) => {
  const { id } = req.params;

  const envioSql = `
    SELECT e.*, o.titulo AS oferta, o.estado AS estado_oferta, u.nombres AS responsable
    FROM envios e
    INNER JOIN ofertas o ON e.id_oferta = o.id_oferta
    LEFT JOIN usuarios u ON e.id_usuario_responsable = u.id_usuario
    WHERE e.id_envio = ?
  `;

  db.query(envioSql, [id], (err, envios) => {
    if (err) return res.status(500).json({ error: err.message });
    if (envios.length === 0) {
      return res.status(404).json({ error: 'Envío no encontrado' });
    }

    const hojasSql = `
      SELECT hv.id_hv, hv.perfil, u.nombres, u.correo
      FROM envio_hv eh
      INNER JOIN hojas_vida hv ON eh.id_hv = hv.id_hv
      INNER JOIN estudiantes est ON hv.id_estudiante = est.id_estudiante
      INNER JOIN usuarios u ON est.id_usuario = u.id_usuario
      WHERE eh.id_envio = ?
    `;

    db.query(hojasSql, [id], (err, hojas) => {
      if (err) return res.status(500).json({ error: err.message });

      res.json({
        ...envios[0],
        hojas_vida: hojas
      });
    });
  });
});

// POST /api/envios - crear un paquete de hojas de vida
router.post('/', requireStaffAccess, (req, res) => {
  const idOferta = Number(req.body.id_oferta);
  const idsHv = req.body.ids_hv;
  const observacion = typeof req.body.observacion === 'string'
    ? req.body.observacion.trim()
    : '';

  if (!Number.isInteger(idOferta) || idOferta <= 0 || !Array.isArray(idsHv) || idsHv.length === 0) {
    return res.status(400).json({ error: 'Debe indicar una oferta y al menos una hoja de vida.' });
  }

  const idsHoja = idsHv.map(Number);
  if (idsHoja.some((id) => !Number.isInteger(id) || id <= 0)) {
    return res.status(400).json({ error: 'Los identificadores de hojas de vida no son válidos.' });
  }
  if (new Set(idsHoja).size !== idsHoja.length) {
    return res.status(400).json({ error: 'No se pueden enviar hojas de vida duplicadas.' });
  }
  if (!req.auth?.id_usuario) {
    return res.status(401).json({ error: 'No fue posible identificar al usuario responsable.' });
  }

  db.getConnection(async (connectionError, connection) => {
    if (connectionError) return res.status(500).json({ error: connectionError.message });

    const query = (sql, values = []) => new Promise((resolve, reject) => {
      connection.query(sql, values, (err, result) => (err ? reject(err) : resolve(result)));
    });
    const fail = (status, message) => Object.assign(new Error(message), { status });
    let transactionStarted = false;

    try {
      await new Promise((resolve, reject) => connection.beginTransaction((err) => (err ? reject(err) : resolve())));
      transactionStarted = true;

      const ofertas = await query(
        `SELECT o.titulo, o.estado, o.programa_academico,
                (o.vence_en IS NOT NULL AND o.vence_en <= NOW()) AS vencida,
                e.razon_social, u.correo
         FROM ofertas o
         INNER JOIN empresas e ON e.id_empresa = o.id_empresa
         INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
         WHERE o.id_oferta = ?
         FOR UPDATE`,
        [idOferta],
      );
      if (!ofertas.length) throw fail(404, 'Oferta no encontrada.');
      const oferta = ofertas[0];
      if (!['Disponible', 'Publicada'].includes(oferta.estado) || Number(oferta.vencida) === 1) {
        throw fail(409, 'Solo se pueden enviar hojas de vida a ofertas aprobadas y activas.');
      }

      const placeholders = idsHoja.map(() => '?').join(', ');
      const candidatos = await query(
        `SELECT hv.id_hv, hv.datos_formulario, hv.estado_revision, hv.foto_archivo,
                u.id_usuario, u.nombres AS estudiante
         FROM hojas_vida hv
         INNER JOIN estudiantes est ON est.id_estudiante = hv.id_estudiante
         INNER JOIN usuarios u ON u.id_usuario = est.id_usuario
         WHERE hv.id_hv IN (${placeholders})
         FOR UPDATE`,
        idsHoja,
      );
      if (candidatos.length !== idsHoja.length || candidatos.some((hoja) => hoja.estado_revision !== 'Aprobada')) {
        throw fail(409, 'Verifica que todas las hojas existan y estén aprobadas.');
      }
      if (candidatos.some((hoja) => !isResumeComplete(hoja.datos_formulario))) {
        throw fail(409, 'Solo se pueden enviar hojas de vida completas.');
      }

      const postulacionesExistentes = await query(
        `SELECT id_hv, id_postulacion, estado, enviado_empresa
         FROM postulaciones
         WHERE id_oferta = ? AND id_hv IN (${placeholders})
         FOR UPDATE`,
        [idOferta, ...idsHoja],
      );
      const postulacionPorHoja = new Map(postulacionesExistentes.map((postulacion) => [
        Number(postulacion.id_hv),
        postulacion,
      ]));
      if (postulacionesExistentes.some((postulacion) => Number(postulacion.enviado_empresa) === 1)) {
        throw fail(409, 'Una o más hojas ya fueron enviadas a esta empresa.');
      }

      const postulaciones = new Map();
      for (const hoja of candidatos) {
        const postulacionExistente = postulacionPorHoja.get(Number(hoja.id_hv));
        let idPostulacion = postulacionExistente?.id_postulacion;
        if (!idPostulacion) {
          const postulacionResult = await query(
            `INSERT INTO postulaciones
             (id_oferta, id_hv, id_usuario_responsable, fecha, estado, enviado_empresa)
             VALUES (?, ?, ?, CURDATE(), 'Pendiente', 0)`,
            [idOferta, hoja.id_hv, req.auth.id_usuario],
          );
          idPostulacion = postulacionResult.insertId;
          await query(
            `INSERT INTO seguimiento
             (id_postulacion, estado, fecha_cambio, observacion, id_usuario_responsable)
             VALUES (?, 'Pendiente', NOW(), 'Asignación y envío inicial de la hoja a la empresa', ?)`,
            [idPostulacion, req.auth.id_usuario],
          );
          await query(
            'INSERT INTO notificaciones (id_usuario, mensaje, tipo) VALUES (?, ?, ?)',
            [hoja.id_usuario, `Fuiste asignado a la oferta "${oferta.titulo}".`, 'Asignación a oferta'],
          );
        }
        postulaciones.set(Number(hoja.id_hv), {
          id_hv: Number(hoja.id_hv),
          id_postulacion: Number(idPostulacion),
          estado: postulacionExistente?.estado || 'Pendiente',
          enviado_empresa: 1,
          oferta: oferta.titulo,
          empresa: oferta.razon_social,
          estudiante: hoja.estudiante,
        });
      }

      const nombresPorHoja = new Map(candidatos.map((hoja) => [Number(hoja.id_hv), hoja.estudiante]));
      const nombresEstudiantes = idsHoja.map((idHv) => nombresPorHoja.get(idHv));
      const listaTexto = nombresEstudiantes.map((nombre) => `- ${nombre}`).join('\n');
      const listaHtml = nombresEstudiantes
        .map((nombre) => `<li>${escaparHtml(nombre)}</li>`)
        .join('');
      const adjuntosPdf = await Promise.all(candidatos.map(async (hoja) => {
        const pdf = await generarHojaVidaPdf(hoja);
        const nombreArchivo = String(hoja.estudiante || 'Estudiante')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'Estudiante';
        return {
          filename: `Hoja_de_vida_${nombreArchivo}.pdf`,
          content: pdf,
          contentType: 'application/pdf',
        };
      }));

      const envioResult = await query(
        `INSERT INTO envios
         (id_oferta, id_usuario_responsable, fecha, cantidad, observacion)
         VALUES (?, ?, CURDATE(), ?, ?)`,
        [idOferta, req.auth.id_usuario, idsHoja.length, observacion || null],
      );
      const idEnvio = envioResult.insertId;
      const valoresEnvio = idsHoja.map((idHv) => [idEnvio, idHv]);
      await query('INSERT INTO envio_hv (id_envio, id_hv) VALUES ?', [valoresEnvio]);

      const enviados = await query(
        `UPDATE postulaciones
         SET enviado_empresa = 1
         WHERE id_oferta = ? AND id_hv IN (${placeholders}) AND enviado_empresa = 0`,
        [idOferta, ...idsHoja],
      );
      if (enviados.affectedRows !== idsHoja.length) {
        throw fail(409, 'Algunas postulaciones cambiaron; actualiza la pantalla e inténtalo nuevamente.');
      }

      await new Promise((resolve, reject) => connection.commit((err) => (err ? reject(err) : resolve())));
      transactionStarted = false;
      connection.release();

      let correoEnviado = false;
      let mensaje = 'Las hojas de vida fueron enviadas a la empresa.';
      try {
        correoEnviado = await enviarCorreo({
          para: oferta.correo,
          asunto: `Nuevas hojas de vida para ${oferta.titulo}`,
          texto: `La Coordinación envió ${idsHoja.length} hoja(s) de vida para la oferta "${oferta.titulo}". Se adjunta un PDF por estudiante.\n\nEstudiantes enviados:\n${listaTexto}\n\nIngresa al sistema para consultar sus hojas de vida.`,
          adjuntos: adjuntosPdf,
          html: plantillaCorreo({
            etiqueta: 'Nuevos candidatos',
            titulo: 'Recibiste hojas de vida',
            contenido: `<p>La Coordinación envió <strong>${idsHoja.length}</strong> hoja(s) de vida para la oferta <strong>${escaparHtml(oferta.titulo)}</strong>. Se adjunta un archivo PDF por cada estudiante.</p><p><strong>Estudiantes enviados:</strong></p><ul>${listaHtml}</ul><p>Ingresa al Sistema de Gestión de Prácticas Profesionales para consultar sus hojas de vida y actualizar su seguimiento.</p>`,
            detalle: `<strong>Empresa:</strong> ${escaparHtml(oferta.razon_social)}<br><strong>Candidatos enviados:</strong> ${idsHoja.length}`,
          }),
        });
      } catch (emailError) {
        console.error('El envío se registró, pero no fue posible notificar a la empresa por correo:', emailError.message);
      }
      if (correoEnviado) {
        mensaje += ` Se notificó a la empresa por correo con ${adjuntosPdf.length} PDF adjunto(s).`;
      } else {
        mensaje += ' No fue posible enviar el correo de notificación.';
      }

      return res.status(201).json({
        id_envio: idEnvio,
        cantidad: idsHoja.length,
        correo_enviado: correoEnviado,
        postulaciones: idsHoja.map((idHv) => postulaciones.get(idHv)),
        mensaje,
      });
    } catch (error) {
      if (transactionStarted) {
        await new Promise((resolve) => connection.rollback(() => resolve()));
      }
      connection.release();
      return res.status(error.status || 500).json({
        error: error.status ? error.message : 'No fue posible registrar el envío.',
      });
    }
  });
});

// PUT /api/envios/:id - actualizar observación
router.put('/:id', requireStaffAccess, (req, res) => {
  const { id } = req.params;
  const { observacion } = req.body;

  db.query(
    'UPDATE envios SET observacion = ? WHERE id_envio = ?',
    [observacion || null, id],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ mensaje: 'Envío actualizado' });
    }
  );
});

// DELETE /api/envios/:id - eliminar un envío
router.delete('/:id', requireStaffAccess, (req, res) => {
  const { id } = req.params;

  db.beginTransaction((err) => {
    if (err) return res.status(500).json({ error: err.message });

    db.query('DELETE FROM envio_hv WHERE id_envio = ?', [id], (err) => {
      if (err) {
        return db.rollback(() => {
          res.status(500).json({ error: err.message });
        });
      }

      db.query('DELETE FROM envios WHERE id_envio = ?', [id], (err) => {
        if (err) {
          return db.rollback(() => {
            res.status(500).json({ error: err.message });
          });
        }

        db.commit((err) => {
          if (err) {
            return db.rollback(() => {
              res.status(500).json({ error: err.message });
            });
          }

          res.json({ mensaje: 'Envío eliminado' });
        });
      });
    });
  });
});

module.exports = router;
