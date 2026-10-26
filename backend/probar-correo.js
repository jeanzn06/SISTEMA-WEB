require('dotenv').config();
const { enviarCorreo, plantillaCorreo } = require('./services/correo');

const destinatario = process.env.CORREO_PRUEBA || process.env.SMTP_USER;

if (!destinatario) {
  console.error('Falta CORREO_PRUEBA o SMTP_USER en el archivo .env');
  process.exit(1);
}

enviarCorreo({
  para: destinatario,
  asunto: 'Prueba del Sistema de Gestión de Prácticas',
  texto: 'Este es un correo de prueba enviado desde el backend del sistema.',
  html: plantillaCorreo({
    etiqueta: 'Prueba visual',
    titulo: 'Correo institucional del sistema',
    contenido: '<p>Este es un correo de prueba con el mismo estilo visual del sistema web.</p><p>La plantilla usa cuadros, colores institucionales y una estructura clara.</p>',
    detalle: '<strong>Estado:</strong> Diseño de correo verificado.',
  }),
})
  .then((enviado) => {
    if (!enviado) {
      process.exitCode = 1;
      return;
    }
    console.log(`Correo de prueba enviado a ${destinatario}`);
  })
  .catch((error) => {
    console.error('No fue posible enviar el correo:', error.message);
    process.exitCode = 1;
  });
