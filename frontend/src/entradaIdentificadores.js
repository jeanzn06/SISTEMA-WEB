export const limitarDigitos = (valor, maximo = 10) => valor.replace(/\D/g, "").slice(0, maximo);

export const normalizarNit = (valor) => {
  const entrada = String(valor ?? "").trim();
  if (!/^[\d.\s-]+$/.test(entrada)) return null;
  const digitos = entrada.replace(/[.\s-]/g, "");
  if (!/^\d{1,10}$/.test(digitos)) return null;
  return digitos.length === 10 ? `${digitos.slice(0, 9)}-${digitos.slice(9)}` : digitos;
};

export const formatearNit = (valor) => {
  let digitos = 0;
  let guion = false;
  return [...valor].filter((caracter) => {
    if (/\d/.test(caracter) && digitos < 10) {
      digitos += 1;
      return true;
    }
    if (caracter === "-" && !guion) {
      guion = true;
      return true;
    }
    return false;
  }).join("");
};

export const insertarTexto = (valor, inicio, fin, texto) =>
  valor.slice(0, inicio) + texto + valor.slice(fin);
