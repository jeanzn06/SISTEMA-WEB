export function agruparHojasPorOferta(hojas) {
  const grupos = new Map();

  for (const hoja of hojas) {
    if (!grupos.has(hoja.id_oferta)) {
      grupos.set(hoja.id_oferta, {
        idOferta: hoja.id_oferta,
        oferta: hoja.oferta,
        hojas: [],
      });
    }
    grupos.get(hoja.id_oferta).hojas.push(hoja);
  }

  return [...grupos.values()];
}
