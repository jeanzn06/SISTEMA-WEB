export async function leerRespuestaJson(response, mensajeError = "El servidor no respondió como se esperaba. Si realizaste una operación, verifica el resultado antes de intentarlo nuevamente.") {
  try {
    const texto = await response.text();
    if (!texto.trim()) throw new SyntaxError("Respuesta vacía");
    const data = JSON.parse(texto);
    if (data === null || typeof data !== "object") throw new SyntaxError("Respuesta con formato inesperado");
    if (!Array.isArray(data) && typeof data.error === "string"
      && /unexpected token|is not valid json|unexpected end of json|<!doctype|<html/i.test(data.error)) {
      console.error("El servidor informó un error técnico de formato.", { estado: response.status });
      return { ...data, error: mensajeError };
    }
    return data;
  } catch (error) {
    console.error("Respuesta inesperada del servidor", {
      estado: response.status,
      tipo: response.headers.get("content-type"),
      error,
    });
    throw new Error(mensajeError, { cause: error });
  }
}
