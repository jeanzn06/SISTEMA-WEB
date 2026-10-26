// server.js - Servidor web con Express
require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const { cerrarExpiradas } = require('./utils/vigenciaOfertas');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware: sirve para que Express entienda JSON en las peticiones
const configuredOrigins = process.env.FRONTEND_ORIGINS
  ?.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: configuredOrigins?.length ? configuredOrigins : true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning'],
}));
app.use(express.json());
app.use('/api/empresas', require('./routes/empresas'));
app.use('/api/usuarios', require('./routes/usuarios'));
app.use('/api/asesores', require('./routes/asesores'));
app.use('/api/recuperacion', require('./routes/recuperacion'));
app.use('/api/estudiantes', require('./routes/estudiantes'));
app.use('/api/contactos', require('./routes/contactos'));
app.use('/api/ofertas', require('./routes/ofertas'));
app.use('/api/hojas-vida', require('./routes/hojas_vida'));
app.use('/api/postulaciones', require('./routes/postulaciones'));
app.use('/api/envios', require('./routes/envios'));
app.use('/api/cartas', require('./routes/cartas'));
app.use('/api/seguimiento', require('./routes/seguimiento'));
app.use('/api/notificaciones', require('./routes/notificaciones'));


// Ruta de prueba (raíz)

app.get('/', (req, res) => {
  res.send('¡Servidor funcionando!');
});

// Pone el servidor a escuchar en el puerto indicado
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  const actualizar = () => cerrarExpiradas((error) => {
    if (error) console.error('No fue posible cerrar las ofertas vencidas:', error);
  });
  actualizar();
  setInterval(actualizar, 60000);
});
