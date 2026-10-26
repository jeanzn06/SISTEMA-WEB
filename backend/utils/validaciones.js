const esCedulaValida = (valor) => /^\d{1,10}$/.test(String(valor ?? '').trim());
const esCedulaEmpresaValida = (valor) => /^\d{5,10}$/.test(String(valor ?? '').trim());

const normalizarNit = (valor) => {
  const entrada = String(valor ?? '').trim();
  if (!/^[\d.\s-]+$/.test(entrada)) return null;
  const digitos = entrada.replace(/[.\s-]/g, '');
  if (!/^\d{1,10}$/.test(digitos)) return null;
  return digitos.length === 10 ? `${digitos.slice(0, 9)}-${digitos.slice(9)}` : digitos;
};

const nitSinFormatoSql = (columna) =>
  `REPLACE(REPLACE(REPLACE(${columna}, '-', ''), '.', ''), ' ', '')`;

const normalizarTelefono = (valor) => {
  const entrada = String(valor ?? '').trim();
  if (!/^\+?[\d\s().-]+$/.test(entrada)) return null;

  let digitos = entrada.replace(/\D/g, '');
  if (digitos.length === 12 && digitos.startsWith('57')) digitos = digitos.slice(2);
  return /^\d{7,10}$/.test(digitos) ? digitos : null;
};

const normalizarFechaISO = (valor) => {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor
    ? valor
    : null;
};

const normalizarCupos = (valor) => {
  if (valor === null || valor === undefined || valor === '') return null;
  if (!(typeof valor === 'number' || (typeof valor === 'string' && /^\d+$/.test(valor)))) return null;
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero > 0 && numero <= 2147483647
    ? numero
    : null;
};

module.exports = {
  esCedulaValida,
  esCedulaEmpresaValida,
  normalizarNit,
  nitSinFormatoSql,
  normalizarTelefono,
  normalizarFechaISO,
  normalizarCupos,
};
