// test-db.js - Comprueba la conexión sin modificar la base de datos
const connection = require('./db');

connection.query('SELECT DATABASE() AS nombre', (error, rows) => {
  if (error) {
    console.error('Error de conexión:', error.message);
    connection.end();
    process.exitCode = 1;
    return;
  }
  if (!rows[0]?.nombre) {
    console.error('No hay una base de datos seleccionada. Revisa DB_NAME en .env.');
    connection.end();
    process.exitCode = 1;
    return;
  }
  console.log(`Conexión exitosa con la base de datos ${rows[0].nombre}.`);
  connection.end();
});