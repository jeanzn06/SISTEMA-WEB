const nodemailer = require('nodemailer');
const path = require('path');

const escudoPath = path.join(__dirname, '..', 'assets', 'escudo.png');

const smtpHost = process.env.SMTP_HOST?.trim();
const smtpUser = process.env.SMTP_USER?.trim();
const smtpPassword = process.env.SMTP_PASSWORD?.trim();

const transportador = smtpHost
  ? nodemailer.createTransport({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      auth: {
        user: smtpUser,
        pass: smtpPassword,
      },
    })
  : null;

async function enviarCorreo({ para, asunto, texto, html, adjuntos = [] }) {
  if (!transportador) {
    console.warn('Correo no enviado: faltan variables SMTP en el archivo .env');
    return false;
  }

  const mensaje = {
    from: process.env.SMTP_FROM?.trim() || smtpUser,
    to: para,
    subject: asunto,
    text: texto,
    html,
    textEncoding: 'quoted-printable',
    attachments: [
      {
        filename: 'escudo-politecnico.png',
        path: escudoPath,
        cid: 'escudo-politecnico',
      },
      ...adjuntos,
    ],
  };
  for (let intento = 1; intento <= 3; intento += 1) {
    try {
      await transportador.sendMail(mensaje);
      return true;
    } catch (error) {
      const falloConexionInicial = error.code === 'ETIMEDOUT'
        && ['CONNECT_TIMEOUT', 'GREETING_TIMEOUT', 'UPGRADE_TIMEOUT'].includes(error.timeoutType);
      if (!falloConexionInicial || intento === 3) throw error;
      console.warn(`No se pudo conectar al servidor de correo; reintentando (${intento}/2).`);
      await new Promise((resolve) => setTimeout(resolve, intento * 2000));
    }
  }
}

function escaparHtml(valor) {
  return String(valor).replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  }[caracter]));
}

function plantillaCorreo({ etiqueta, titulo, contenido, detalle }) {
  return `
    <!doctype html>
    <html lang="es">
    <head><meta charset="UTF-8"></head>
    <body style="margin:0;padding:32px 16px;background:#f6f3ec;font-family:Arial,Helvetica,sans-serif;color:#1c2b24">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e7e2d6;border-radius:16px;overflow:hidden">
        <div style="padding:24px 28px;background:#0f3b2e;color:#ffffff">
          <div style="display:inline-block;padding:7px 9px;border-radius:9px;background:#ffffff"><img src="cid:escudo-politecnico" alt="Escudo del Politécnico Colombiano Jaime Isaza Cadavid" style="display:block;width:42px;height:42px;object-fit:contain"></div>
          <div style="display:inline-block;vertical-align:top;margin:3px 0 0 10px;font-size:14px;font-weight:700">POLITÉCNICO COLOMBIANO<br><span style="color:#e3b23c;font-size:12px;font-weight:400">Jaime Isaza Cadavid</span></div>
        </div>
        <div style="padding:30px 28px">
          <div style="font-size:11px;letter-spacing:1.5px;font-weight:700;color:#b88a12;text-transform:uppercase">${escaparHtml(etiqueta)}</div>
          <h1 style="margin:12px 0;color:#0f3b2e;font-size:26px;line-height:1.2">${escaparHtml(titulo)}</h1>
          <div style="font-size:15px;line-height:1.7;color:#66736c">${contenido}</div>
          ${detalle ? `<div style="margin-top:22px;padding:15px;border-radius:10px;background:#eef2ee;color:#17543f;font-size:14px">${detalle}</div>` : ''}
        </div>
        <div style="padding:18px 28px;border-top:1px solid #e7e2d6;color:#66736c;font-size:12px">Sistema de Gestión de Prácticas Profesionales</div>
      </div>
    </body>
    </html>`;
}

module.exports = { enviarCorreo, plantillaCorreo, escaparHtml, correoConfigurado: Boolean(transportador) };
