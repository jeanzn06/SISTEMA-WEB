const {
  esCedulaEmpresaValida,
  normalizarNit,
  normalizarTelefono,
} = require('./validaciones');

const texto = (valor, campo, maximo, obligatorio = false, minimo = 1) => {
  if (valor === undefined || valor === null) {
    if (obligatorio) throw new Error(`${campo} es obligatorio.`);
    return '';
  }
  if (typeof valor !== 'string' && typeof valor !== 'number') {
    throw new Error(`${campo} no es válido.`);
  }
  const normalizado = String(valor).trim();
  if (obligatorio && !normalizado) throw new Error(`${campo} es obligatorio.`);
  if (normalizado && normalizado.length < minimo) {
    throw new Error(`${campo} debe tener al menos ${minimo} caracteres.`);
  }
  if (normalizado.length > maximo) throw new Error(`${campo} no puede superar ${maximo} caracteres.`);
  return normalizado;
};

const validarCorreo = (valor, campo) => {
  const correo = valor.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    throw new Error(`${campo} no es válido.`);
  }
  return correo;
};

const validarUrl = (valor) => {
  if (!valor) return null;
  const urlTexto = /^https?:\/\//i.test(valor) ? valor : `https://${valor}`;
  if (urlTexto.length > 255) throw new Error('La página web no puede superar 255 caracteres.');
  try {
    const url = new URL(urlTexto);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) throw new Error();
  } catch {
    throw new Error('La página web no es válida.');
  }
  return urlTexto;
};

const validarNombreCargoContacto = (nombre, cargo, cargoObligatorio = true) => {
  const nombreNormalizado = texto(nombre, 'Nombre del contacto', 120, true, 3);
  const cargoNormalizado = texto(cargo, 'Cargo del contacto', 70, cargoObligatorio, 2);
  if (/\p{N}/u.test(nombreNormalizado) || /\p{N}/u.test(cargoNormalizado)) {
    throw new Error('El nombre y el cargo del contacto no pueden contener números.');
  }
  return { nombreNormalizado, cargoNormalizado };
};

function validarRegistroEmpresa(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Los datos del registro de empresa no son válidos.');
  }

  const nombreEmpresa = texto(body.razon_social || body.empresa, 'Razón social', 150, true, 2);
  const { nombreNormalizado: nombreLider, cargoNormalizado: cargoLider } =
    validarNombreCargoContacto(body.nombres_lider || body.lider, body.cargo_lider);
  const correoUsuario = validarCorreo(
    texto(body.correo || body.correoEmp, 'Correo electrónico', 150, true, 5),
    'El correo electrónico',
  );
  const correoLider = validarCorreo(
    texto(body.correo_lider || correoUsuario, 'Correo del contacto', 150, true, 5),
    'El correo del contacto',
  );
  const cedulaEmpresa = texto(body.cedula, 'Cédula', 10, true);
  if (!esCedulaEmpresaValida(cedulaEmpresa)) {
    throw new Error('La cédula debe tener entre 5 y 10 números.');
  }

  const nitNormalizado = normalizarNit(texto(body.nit, 'NIT', 20, true));
  if (!nitNormalizado) throw new Error('El NIT debe tener entre 1 y 10 números; los puntos y el guion son opcionales.');

  const sector = texto(body.sector, 'Actividad económica', 150, true, 3);
  const direccion = texto(body.direccion, 'Dirección', 200, true, 5);
  const telefonoEntrada = texto(body.telefono, 'Teléfono de la empresa', 20, true);
  const telefonoNormalizado = normalizarTelefono(telefonoEntrada);
  if (!telefonoNormalizado) {
    throw new Error('El teléfono de la empresa debe tener entre 7 y 10 dígitos.');
  }

  const telefonoLiderEntrada = texto(body.telefono_lider, 'Teléfono del contacto', 20, true);
  const telefonoLiderNormalizado = normalizarTelefono(telefonoLiderEntrada);
  if (!telefonoLiderNormalizado) {
    throw new Error('El teléfono del contacto debe tener entre 7 y 10 dígitos.');
  }

  return {
    nombreEmpresa,
    nombreLider,
    cargoLider,
    correoUsuario,
    correoLider,
    cedulaEmpresa,
    nitNormalizado,
    sector,
    direccion,
    telefonoNormalizado,
    telefonoLiderNormalizado,
    paginaWeb: validarUrl(texto(body.pagina_web, 'Página web', 255, false, 3)),
  };
}

module.exports = { validarRegistroEmpresa, validarUrl, validarNombreCargoContacto };
