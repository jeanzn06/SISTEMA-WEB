const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SMTP_HOST = 'smtp.example.com';
process.env.SMTP_USER = 'test@example.com';
process.env.SMTP_PASSWORD = 'test';
let intentos = 0;
let tipoFallo = 'UPGRADE_TIMEOUT';
const nodemailerPath = require.resolve('nodemailer');
require.cache[nodemailerPath] = {
  id: nodemailerPath, filename: nodemailerPath, loaded: true,
  exports: { createTransport: () => ({
    sendMail: async () => {
      intentos += 1;
      if (tipoFallo && (tipoFallo !== 'UPGRADE_TIMEOUT' || intentos < 3)) {
        throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT', timeoutType: tipoFallo });
      }
    },
  }) },
};
const { enviarCorreo } = require('../services/correo');

test('reintenta únicamente fallos de conexión inicial', async () => {
  assert.equal(await enviarCorreo({ para: 'test@example.com' }), true);
  assert.equal(intentos, 3);
  intentos = 0;
  tipoFallo = 'SOCKET_TIMEOUT';
  await assert.rejects(enviarCorreo({ para: 'test@example.com' }), /timeout/);
  assert.equal(intentos, 1);
});
