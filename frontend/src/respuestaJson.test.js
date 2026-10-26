import test from "node:test";
import assert from "node:assert/strict";
import { leerRespuestaJson } from "./respuestaJson.js";

test("lee las respuestas JSON, incluidos los mensajes de validación", async () => {
  const response = new Response(JSON.stringify({ error: "NIT inválido" }), { status: 400 });
  assert.deepEqual(await leerRespuestaJson(response), { error: "NIT inválido" });
});

test("una respuesta HTML, vacía o con formato incorrecto no se interpreta como éxito", async () => {
  const mensaje = "No pudimos confirmar el registro.";
  for (const body of ["<!DOCTYPE html><html></html>", "", "null", '"texto"', "5"]) {
    const response = new Response(body, { status: 200 });
    await assert.rejects(leerRespuestaJson(response, mensaje), { message: mensaje });
  }
});

test("una respuesta inesperada ofrece un mensaje comprensible y no expone el error técnico", async () => {
  const response = new Response("<!DOCTYPE html>", { status: 502 });
  await assert.rejects(leerRespuestaJson(response), (error) => {
    assert.match(error.message, /servidor no respondió/i);
    assert.doesNotMatch(error.message, /Unexpected token|DOCTYPE|JSON/);
    return true;
  });
});

test("no expone errores de análisis JSON que lleguen dentro de un mensaje del servidor", async () => {
  const response = new Response(JSON.stringify({ error: `Unexpected token '<', "<!DOCTYPE "... is not valid JSON` }), { status: 500 });
  const data = await leerRespuestaJson(response);
  assert.match(data.error, /servidor no respondió/i);
  assert.doesNotMatch(data.error, /Unexpected token|DOCTYPE|JSON/);
});
