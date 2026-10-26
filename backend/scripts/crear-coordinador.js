const readline = require('node:readline');
const bcrypt = require('bcryptjs');
const db = require('../db');

const prompt = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (question) => new Promise((resolve) => prompt.question(question, resolve));

const askSecret = (label) => new Promise((resolve, reject) => {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    reject(new Error('Ejecuta este asistente desde una terminal interactiva.'));
    return;
  }

  prompt.close();
  process.stdout.write(label);
  input.setRawMode(true);
  input.resume();
  let value = '';

  const finish = (error) => {
    input.setRawMode(false);
    input.pause();
    input.removeListener('data', onData);
    process.stdout.write('\n');
    if (error) reject(error);
    else resolve(value);
  };

  const onData = (chunk) => {
    for (const character of chunk.toString('utf8')) {
      if (character === '\u0003') {
        finish(new Error('Operación cancelada.'));
        return;
      }
      if (character === '\r' || character === '\n') {
        finish();
        return;
      }
      if (character === '\u0008' || character === '\u007f') {
        if (value.length) {
          value = value.slice(0, -1);
          process.stdout.write('\b \b');
        }
        continue;
      }
      if (character >= ' ' && character !== '\u007f') {
        value += character;
        process.stdout.write('*');
      }
    }
  };

  input.on('data', onData);
});

const query = (sql, values = []) => new Promise((resolve, reject) => {
  db.query(sql, values, (error, rows) => (error ? reject(error) : resolve(rows)));
});

async function main() {
  const nombres = (await ask('Nombre completo de Coordinación: ')).trim();
  const correo = (await ask('Correo de acceso: ')).trim();
  prompt.close();

  if (!nombres || nombres.length > 100) {
    throw new Error('El nombre es obligatorio y admite máximo 100 caracteres.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || correo.length > 150) {
    throw new Error('Ingresa un correo válido de máximo 150 caracteres.');
  }

  const password = await askSecret('Contraseña (6 a 15 caracteres): ');
  const confirmation = await askSecret('Confirma la contraseña: ');
  if (password.length < 6 || password.length > 15) {
    throw new Error('La contraseña debe tener entre 6 y 15 caracteres.');
  }
  if (password !== confirmation) {
    throw new Error('Las contraseñas no coinciden.');
  }

  const roles = await query(
    "SELECT id_rol FROM roles WHERE id_rol = 1 AND nombre = 'Coordinador' LIMIT 1",
  );
  if (!roles.length) {
    throw new Error('No existe el rol Coordinador. Ejecuta primero backend/schema.sql.');
  }

  const coordinadores = await query('SELECT id_usuario FROM usuarios WHERE id_rol = 1 LIMIT 1');
  if (coordinadores.length) {
    throw new Error('Ya existe una cuenta de Coordinación. No se creó otra.');
  }

  const hash = await bcrypt.hash(password, 10);
  await query(
    'INSERT INTO usuarios (nombres, correo, contrasena, id_rol, activo, primer_ingreso) VALUES (?, ?, ?, 1, 1, 0)',
    [nombres, correo, hash],
  );
  console.log('Cuenta de Coordinación creada. Guarda la contraseña en un lugar seguro.');
}

main()
  .catch((error) => {
    console.error('No fue posible crear la cuenta:', error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    prompt.close();
    db.end();
  });
