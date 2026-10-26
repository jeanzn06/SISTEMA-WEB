// prueba.js - Verifica que db.js conecta correctamente a la base de datos
const connection = require('./db');  // Importa la conexión de db.js

// Ejecuta una consulta simple
connection.query('SELECT 1 + 1 AS resultado', (err, results) => {
  if (err) {
    console.error('Error de conexión:', err.message);
    connection.destroy();
    process.exit(1);
  }
  console.log('Conexión exitosa a la base de datos.');
  console.log('Resultado de la prueba (1+1):', results[0].resultado);
  connection.end();
});