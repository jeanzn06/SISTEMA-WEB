const test = require('node:test');
const assert = require('node:assert/strict');
const generarHojaVidaPdf = require('../utils/generarHojaVidaPdf');

test('genera PDF para hojas completas y para textos extensos de varias páginas', async () => {
  const datos = {
    informacion_general: {
      nombres: 'María', apellidos: 'Pérez', programa_academico: 'Ingeniería Informática',
      documento: '12345678', correo: 'maria@example.com', celular: '3001234567',
    },
    perfil_practicante: { competencias_personales: 'Trabajo en equipo. '.repeat(140) },
    experiencias: [{ empresa: 'Empresa', cargo: 'Auxiliar', funciones: 'Desarrollo de software. '.repeat(80) }],
    referencias_laborales: [{ nombre: 'Ana Pérez', email: 'ana@example.com' }],
    fecha_elaboracion: '2026-11-13',
  };
  for (const datos_formulario of [datos, JSON.stringify(datos)]) {
    const pdf = await generarHojaVidaPdf({ datos_formulario });
    assert.ok(pdf.subarray(0, 5).equals(Buffer.from('%PDF-')));
    assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length > 1);
    assert.ok(pdf.toString('latin1').includes('%%EOF'));
  }
  const foto_archivo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  const pdfConFoto = await generarHojaVidaPdf({ datos_formulario: datos, foto_archivo });
  assert.ok(pdfConFoto.toString('latin1').includes('/Subtype /Image'));
});

test('rechaza datos ilegibles o sin información general', () => {
  assert.throws(() => generarHojaVidaPdf({ datos_formulario: '{' }), /No fue posible leer/);
  assert.throws(() => generarHojaVidaPdf({ datos_formulario: '{}' }), /no contiene la información necesaria/);
});
