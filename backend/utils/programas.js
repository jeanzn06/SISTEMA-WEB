const programas = require('./programas.json');
const CUALQUIER_PROGRAMA = 'Cualquier programa';
const normalizarNombrePrograma = (value) => typeof value === 'string' ? value.trim().toLocaleLowerCase('es') : '';
const programaAdmitido = (value) => programas.some((programa) => normalizarNombrePrograma(programa) === normalizarNombrePrograma(value));
const normalizarOfertaPrograma = (value) => {
  if (typeof value !== 'string') return null;
  const normalizado = normalizarNombrePrograma(value);
  if (normalizado === normalizarNombrePrograma(CUALQUIER_PROGRAMA)) return CUALQUIER_PROGRAMA;
  return programas.find((programa) => normalizarNombrePrograma(programa) === normalizado) || null;
};

const normalize = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();

const inferLevel = (program, level) => {
  const explicitLevel = normalize(level);
  if (explicitLevel.includes('tecnolog')) return 'Tecnólogo';
  if (explicitLevel.includes('tecnic')) return 'Técnico';
  if (explicitLevel.includes('profesional') || explicitLevel.includes('ingenier')) return 'Profesional';

  const normalizedProgram = normalize(program);
  if (normalizedProgram.startsWith('tecnolog')) return 'Tecnólogo';
  if (normalizedProgram.startsWith('tecnic')) return 'Técnico';
  if (normalizedProgram.startsWith('ingenier')) return 'Profesional';
  return '';
};

module.exports = { CUALQUIER_PROGRAMA, inferLevel, normalizarNombrePrograma, normalizarOfertaPrograma, programaAdmitido };
