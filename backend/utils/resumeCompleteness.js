const { CUALQUIER_PROGRAMA, normalizarNombrePrograma, programaAdmitido } = require('./programas');

const hasText = (value) => typeof value === 'string' && value.trim().length > 0;

const parseResumeData = (datosFormulario) => {
  if (!datosFormulario) return null;
  if (typeof datosFormulario === 'object') return datosFormulario;

  try {
    return JSON.parse(datosFormulario);
  } catch (error) {
    return null;
  }
};

const isResumeCompatibleWithProgram = (datosFormulario, programaOferta) => {
  const programaRequerido = normalizarNombrePrograma(programaOferta);
  const datos = parseResumeData(datosFormulario);
  const programaEstudiante = datos?.informacion_general?.programa_academico;
  if (programaRequerido === normalizarNombrePrograma(CUALQUIER_PROGRAMA)) return programaAdmitido(programaEstudiante);
  return Boolean(programaRequerido) && normalizarNombrePrograma(programaEstudiante) === programaRequerido;
};

const isResumeComplete = (datosFormulario) => {
  const datos = parseResumeData(datosFormulario);
  if (!datos || typeof datos !== 'object') return false;

  const general = datos.informacion_general;
  if (!general || typeof general !== 'object') return false;

  const requiredGeneralFields = [
    'nombres',
    'apellidos',
    'documento',
    'fecha_nacimiento',
    'estado_civil',
    'direccion',
    'celular',
    'correo',
    'programa_academico',
  ];

  return requiredGeneralFields.every((field) => hasText(general[field]))
    && Boolean(datos.perfil_practicante && typeof datos.perfil_practicante === 'object')
    && hasText(datos.fecha_elaboracion);
};

module.exports = {
  isResumeComplete,
  isResumeCompatibleWithProgram,
};
