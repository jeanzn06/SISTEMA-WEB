const PDFDocument = require('pdfkit');

const COLORES = {
  verde: '#0f3b2e',
  tinta: '#1c2b24',
  gris: '#66736c',
  dorado: '#e3b23c',
};

function espacioDisponible(documento, alto) {
  if (documento.y + alto > documento.page.height - documento.page.margins.bottom) {
    documento.addPage();
  }
}

function tituloSeccion(documento, titulo) {
  espacioDisponible(documento, 56);
  const x = documento.page.margins.left;
  const y = documento.y + 13;
  documento.roundedRect(x, y, 4, 17, 2).fill(COLORES.dorado);
  documento.font('Helvetica-Bold').fontSize(13).fillColor(COLORES.verde)
    .text(titulo, x + 13, y, { width: documento.page.width - x - documento.page.margins.right - 13 });
  documento.moveDown(0.55);
}

function lineaCampo(documento, etiqueta, dato) {
  if (dato == null || dato === '') return;
  espacioDisponible(documento, 32);
  documento.font('Helvetica-Bold').fontSize(9).fillColor(COLORES.gris)
    .text(etiqueta.toUpperCase());
  documento.font('Helvetica').fontSize(10).fillColor(COLORES.tinta)
    .text(String(dato), { lineGap: 2 });
  documento.moveDown(0.45);
}

function agregarSeccion(documento, titulo, lineas) {
  const contenido = lineas.filter(([, dato]) => dato != null && dato !== '');
  if (!contenido.length) return;
  tituloSeccion(documento, titulo);
  contenido.forEach(([etiqueta, dato]) => lineaCampo(documento, etiqueta, dato));
}

function agregarRegistros(documento, titulo, registros, campos) {
  if (!Array.isArray(registros)) return;
  const completos = registros.filter((registro) => registro && campos.some(([campo]) => registro[campo]));
  if (!completos.length) return;
  tituloSeccion(documento, titulo);
  completos.forEach((registro, index) => {
    espacioDisponible(documento, 60);
    documento.font('Helvetica-Bold').fontSize(10).fillColor(COLORES.verde).text(`REGISTRO ${index + 1}`);
    documento.moveDown(0.35);
    campos.forEach(([campo, etiqueta]) => lineaCampo(documento, etiqueta, registro[campo]));
    documento.moveDown(0.2);
  });
}

function generarHojaVidaPdf(hoja) {
  let datos;
  try {
    datos = typeof hoja.datos_formulario === 'object'
      ? hoja.datos_formulario
      : JSON.parse(hoja.datos_formulario || '{}');
  } catch {
    throw new Error('No fue posible leer los datos de la hoja de vida para generar el PDF.');
  }

  if (!datos || !datos.informacion_general) {
    throw new Error('La hoja de vida no contiene la información necesaria para generar el PDF.');
  }

  return new Promise((resolve, reject) => {
    const documento = new PDFDocument({ size: 'LETTER', margins: { top: 48, bottom: 48, left: 52, right: 52 } });
    const partes = [];
    documento.on('data', (parte) => partes.push(parte));
    documento.on('error', reject);
    documento.on('end', () => resolve(Buffer.concat(partes)));

    const general = datos.informacion_general;
    const perfil = datos.perfil_practicante || {};
    const nombre = `${general.nombres || ''} ${general.apellidos || ''}`.trim() || 'Estudiante';
    const x = documento.page.margins.left;
    const ancho = documento.page.width - x - documento.page.margins.right;
    const tieneFoto = Buffer.isBuffer(hoja.foto_archivo) && hoja.foto_archivo.length > 0;
    const anchoTexto = ancho - (tieneFoto ? 142 : 38);
    const programa = general.programa_academico || 'Programa académico no informado';
    documento.font('Helvetica-Bold').fontSize(23);
    const altoNombre = documento.heightOfString(nombre, { width: anchoTexto });
    documento.font('Helvetica').fontSize(10);
    const altoPrograma = documento.heightOfString(programa, { width: anchoTexto });
    const altoCabecera = Math.max(130, 83 + altoNombre + altoPrograma);

    documento.roundedRect(x, documento.y, ancho, altoCabecera, 12).fill(COLORES.verde);
    documento.roundedRect(x, documento.y, 6, altoCabecera, 3).fill(COLORES.dorado);
    if (tieneFoto) {
      const centroX = x + ancho - 58;
      const centroY = documento.y + 65;
      documento.save().circle(centroX, centroY, 43).fill(COLORES.dorado).restore();
      documento.save().circle(centroX, centroY, 40).clip()
        .image(hoja.foto_archivo, centroX - 40, centroY - 40, { fit: [80, 80], align: 'center', valign: 'center' })
        .restore();
    }
    const inicio = documento.y + 20;
    documento.font('Helvetica-Bold').fontSize(9).fillColor(COLORES.dorado)
      .text('HOJA DE VIDA INSTITUCIONAL', x + 19, inicio, { width: anchoTexto });
    documento.font('Helvetica-Bold').fontSize(23).fillColor('#ffffff')
      .text(nombre, x + 19, documento.y + 9, { width: anchoTexto });
    documento.font('Helvetica').fontSize(10).fillColor('#e0eae4')
      .text(programa, x + 19, documento.y + 6, { width: anchoTexto });
    documento.fontSize(8).fillColor('#e0eae4')
      .text('Politécnico Colombiano Jaime Isaza Cadavid', x + 19, documento.y + 9, { width: anchoTexto });
    documento.x = x;
    documento.y = inicio - 20 + altoCabecera + 5;

    agregarSeccion(documento, 'Información general', [
      ['Documento', general.documento],
      ['Fecha de nacimiento', general.fecha_nacimiento],
      ['Estado civil', general.estado_civil],
      ['Dirección', general.direccion],
      ['Teléfono', general.telefono],
      ['Celular', general.celular],
      ['Correo electrónico', general.correo],
      ['Programa académico', general.programa_academico],
    ]);
    agregarSeccion(documento, 'Perfil del practicante', [
      ['Competencias personales', perfil.competencias_personales],
      ['Competencias académicas', perfil.competencias_academicas],
      ['Competencias laborales', perfil.competencias_laborales],
    ]);
    agregarRegistros(documento, 'Otros estudios realizados', datos.otros_estudios, [
      ['curso', 'Curso'], ['institucion', 'Institución'], ['anio_terminacion', 'Año de terminación'],
    ]);
    agregarRegistros(documento, 'Experiencia laboral e investigativa', datos.experiencias, [
      ['empresa', 'Empresa'], ['cargo', 'Cargo'], ['funciones', 'Funciones'], ['tiempo_laborado', 'Tiempo laborado'],
      ['jefe_inmediato', 'Jefe inmediato'], ['telefono', 'Teléfono'],
    ]);
    agregarRegistros(documento, 'Referencias laborales', datos.referencias_laborales, [
      ['nombre', 'Nombre'], ['entidad', 'Entidad'], ['cargo', 'Cargo'], ['telefono', 'Teléfono'], ['email', 'Correo electrónico'],
    ]);
    agregarRegistros(documento, 'Referencias personales', datos.referencias_personales, [
      ['nombre', 'Nombre'], ['parentesco', 'Parentesco'], ['telefono', 'Teléfono'],
    ]);
    agregarRegistros(documento, 'Competencias en segunda lengua', datos.idiomas, [
      ['idioma', 'Idioma'], ['lee', 'Lectura'], ['escribe', 'Escritura'], ['habla', 'Conversación'],
    ]);

    espacioDisponible(documento, 35);
    documento.moveDown(0.7);
    documento.font('Helvetica').fontSize(8).fillColor(COLORES.gris)
      .text(`Fecha de elaboración: ${datos.fecha_elaboracion || 'No informado'}`);
    documento.end();
  });
}

module.exports = generarHojaVidaPdf;
