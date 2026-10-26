const test = require('node:test');
const assert = require('node:assert/strict');
const { inferLevel, normalizarOfertaPrograma } = require('../utils/programas');
const catalogo = require('../utils/programas.json');
const { isResumeCompatibleWithProgram } = require('../utils/resumeCompleteness');

const programs = [
  ['Técnica Profesional en Programación de Sistemas de Información', 'Técnico'],
  ['Tecnología en Sistematización de Datos', 'Tecnólogo'],
  ['Ingeniería Informática', 'Profesional'],
  ['Tecnología en Desarrollo de Software', 'Tecnólogo'],
  ['Ingeniería en Ciencia de Datos', 'Profesional'],
];

test('reconoce el nivel de los programas oficiales', () => {
  assert.deepEqual(catalogo, programs.map(([program]) => program));
  for (const [program, level] of programs) {
    assert.equal(inferLevel(program, ''), level);
  }
  assert.equal(inferLevel('Ingeniería Informática', 'Profesional'), 'Profesional');
  assert.equal(inferLevel('Programa anterior', 'Técnico'), 'Técnico');
  assert.equal(inferLevel('Programa desconocido', ''), '');
});

test('valida y normaliza los programas permitidos para ofertas', () => {
  for (const [program] of programs) {
    assert.equal(normalizarOfertaPrograma(` ${program.toLowerCase()} `), program);
  }
  assert.equal(normalizarOfertaPrograma(' cualquier programa '), 'Cualquier programa');
  for (const invalid of ['', null, undefined, {}, 'Tecnología en Electrónica']) {
    assert.equal(normalizarOfertaPrograma(invalid), null);
  }
});

test('compara los nombres oficiales sin equiparar programas diferentes', () => {
  for (const [program] of programs) {
    const resume = { informacion_general: { programa_academico: program } };
    assert.equal(isResumeCompatibleWithProgram(resume, ` ${program.toLowerCase()} `), true);
    assert.equal(isResumeCompatibleWithProgram(resume, 'Cualquier programa'), true);
  }
  const resume = { informacion_general: { programa_academico: programs[0][0] } };
  assert.equal(isResumeCompatibleWithProgram(resume, programs[2][0]), false);
  assert.equal(isResumeCompatibleWithProgram(resume, 'Técnico en Programación de Sistemas'), false);
  const antiguo = { informacion_general: { programa_academico: 'Técnico en Programación de Sistemas' } };
  assert.equal(isResumeCompatibleWithProgram(antiguo, 'Cualquier programa'), false);
  assert.equal(isResumeCompatibleWithProgram(antiguo, 'Técnico en Programación de Sistemas'), true);
  assert.equal(isResumeCompatibleWithProgram(null, 'Cualquier programa'), false);
  assert.equal(isResumeCompatibleWithProgram(resume, ''), false);
});
