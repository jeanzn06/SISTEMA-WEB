export const fechaInicioPredeterminada = (fecha = new Date()) => {
  const siguiente = new Date(`${fechaHoyColombia(fecha)}T00:00:00Z`);
  siguiente.setUTCDate(siguiente.getUTCDate() + 7);
  return siguiente.toISOString().slice(0, 10);
};
export const fechaHoyColombia = (fecha = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(fecha);
