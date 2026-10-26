// routes/contactos.js - Autenticacion de contactos de empresas
const express = require('express');
const db = require('../db');
const bcrypt = require('bcryptjs');
const { requireAuthentication, requireCompletedFirstLogin, requireCompany, createSession } = require('../middleware/auth');
const { esCedulaValida, nitSinFormatoSql, normalizarNit, normalizarTelefono } = require('../utils/validaciones');
const { validarNombreCargoContacto } = require('../utils/validacionesEmpresa');

const router = express.Router();

// GET /api/contactos/empresa/:id - lista los contactos de una empresa activa
router.get('/empresa/:id', requireAuthentication, requireCompletedFirstLogin, requireCompany, (req, res) => {
  if (Number(req.params.id) !== Number(req.auth.id_empresa)) {
    return res.status(403).json({ error: 'Solo puedes consultar los contactos de tu empresa.' });
  }
  db.query(
    `SELECT id_lider, nombres, cargo, correo, telefono
     FROM lideres WHERE id_empresa = ? ORDER BY nombres`,
    [req.params.id],
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      return res.json(results);
    },
  );
});

// POST /api/contactos - registra otro contacto para una empresa
router.post('/', requireAuthentication, requireCompletedFirstLogin, requireCompany, (req, res) => {
  const { id_empresa, nombres, cargo, correo, telefono, cedula } = req.body;
  const datos = [nombres, correo, cedula].map((valor) => String(valor || '').trim());
  const telefonoNormalizado = telefono ? normalizarTelefono(telefono) : null;

  if (!id_empresa || datos.some((valor) => !valor)) {
    return res.status(400).json({ error: 'Faltan empresa, nombre, correo y cédula del contacto' });
  }
  let datosContacto;
  try {
    datosContacto = validarNombreCargoContacto(nombres, cargo, false);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
  if (!/^\S+@\S+\.\S+$/.test(datos[1])) {
    return res.status(400).json({ error: 'El correo del contacto no es válido' });
  }
  if (!esCedulaValida(datos[2])) {
    return res.status(400).json({ error: 'La cédula debe contener solo números y máximo 10 dígitos.' });
  }
  if (telefono && !telefonoNormalizado) {
    return res.status(400).json({ error: 'El teléfono debe tener entre 7 y 10 dígitos.' });
  }

  if (Number(id_empresa) !== Number(req.auth.id_empresa)) {
    return res.status(403).json({ error: 'Solo puedes administrar los contactos de tu empresa.' });
  }

  db.query('SELECT id_empresa FROM empresas WHERE id_empresa = ? AND estado = \'Activa\'', [id_empresa], (companyError, companies) => {
    if (companyError) return res.status(500).json({ error: companyError.message });
    if (!companies.length) return res.status(403).json({ error: 'La empresa no está activa' });

    db.query('SELECT id_lider FROM lideres WHERE correo = ? OR cedula = ? LIMIT 1', [datos[1], datos[2]], (duplicateError, duplicates) => {
      if (duplicateError) return res.status(500).json({ error: duplicateError.message });
      if (duplicates.length) return res.status(409).json({ error: 'El correo o la cédula ya pertenece a un contacto' });

      db.query('SELECT id_rol FROM roles WHERE nombre = \'Empresa\' LIMIT 1', (roleError, roles) => {
        if (roleError) return res.status(500).json({ error: roleError.message });
        if (!roles.length) return res.status(500).json({ error: 'No existe el rol Empresa' });

        const hash = bcrypt.hashSync(datos[2], 10);
        db.query(
          'INSERT INTO usuarios (nombres, cedula, correo, contrasena, id_rol, activo, primer_ingreso) VALUES (?, ?, ?, ?, ?, 1, 1)',
          [datos[0], datos[2], datos[1], hash, roles[0].id_rol],
          (userError, userResult) => {
            if (userError) return res.status(500).json({ error: userError.message });
            db.query(
              'INSERT INTO lideres (nombres, cargo, correo, telefono, cedula, id_usuario, id_empresa) VALUES (?, ?, ?, ?, ?, ?, ?)',
              [datosContacto.nombreNormalizado, datosContacto.cargoNormalizado || null, datos[1], telefonoNormalizado, datos[2], userResult.insertId, id_empresa],
              (insertError, result) => {
                if (insertError) {
                  db.query('DELETE FROM usuarios WHERE id_usuario = ?', [userResult.insertId]);
                  return res.status(500).json({ error: insertError.message });
                }
                return res.status(201).json({ id_lider: result.insertId, mensaje: 'Contacto registrado correctamente' });
              },
            );
          },
        );
      });
    });
  });
});

// POST /api/contactos/login - valida NIT, correo y contraseña del contacto
router.post('/login', (req, res) => {
  const nit = String(req.body.nit || '').trim();
  const correo = String(req.body.correo || '').trim().toLowerCase();
  const contrasena = String(req.body.contrasena || '');

  if (!nit || !correo || !contrasena) {
    return res.status(400).json({ error: 'Debe indicar NIT, correo y contraseña del contacto' });
  }
  const nitNormalizado = normalizarNit(nit);
  if (!nitNormalizado) return res.status(400).json({ error: 'El NIT debe tener entre 1 y 10 números.' });

  const sql = `
    SELECT l.id_lider, l.nombres, l.cargo, l.correo, l.telefono,
           e.id_empresa, e.nit, e.razon_social, e.direccion, e.telefono AS telefono_empresa,
           u.id_usuario, u.contrasena, u.id_rol, u.activo, u.primer_ingreso
    FROM lideres l
    INNER JOIN empresas e ON e.id_empresa = l.id_empresa
    INNER JOIN usuarios u ON u.id_usuario = l.id_usuario
    WHERE ${nitSinFormatoSql('e.nit')} = ? AND LOWER(l.correo) = ? AND e.estado = 'Activa'
  `;

  db.query(sql, [nitNormalizado.replace(/\D/g, ''), correo], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) {
      return res.status(401).json({ error: 'Los datos del contacto no coinciden con una empresa activa' });
    }

    const contacto = results[0];
    if (!contacto.activo || !bcrypt.compareSync(contrasena, contacto.contrasena)) {
      return res.status(401).json({ error: 'Correo, contraseña o empresa incorrectos' });
    }

    const token = createSession({
      id_usuario: contacto.id_usuario,
      id_rol: contacto.id_rol,
      correo: contacto.correo,
      cedula: null,
      primer_ingreso: contacto.primer_ingreso,
      id_empresa: contacto.id_empresa,
      id_lider: contacto.id_lider,
    });
    return res.json({
      token,
      id_usuario: contacto.id_usuario,
      id_rol: contacto.id_rol,
      rol: 'Empresa',
      primer_ingreso: Boolean(contacto.primer_ingreso),
      id_empresa: contacto.id_empresa,
      contacto: {
        id_lider: contacto.id_lider,
        id_empresa: contacto.id_empresa,
        nombres: contacto.nombres,
        cargo: contacto.cargo,
        correo: contacto.correo,
        telefono: contacto.telefono,
        razon_social: contacto.razon_social,
      },
      mensaje: 'Contacto autenticado correctamente',
    });
  });
});

module.exports = router;
