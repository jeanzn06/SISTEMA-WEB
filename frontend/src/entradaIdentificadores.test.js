import test from "node:test";
import assert from "node:assert/strict";
import { formatearNit, insertarTexto, limitarDigitos, normalizarNit } from "./entradaIdentificadores.js";

test("el NIT conserva los diez dígitos al escribir o pegar con separadores", () => {
  assert.equal(formatearNit("9001234568"), "9001234568");
  assert.equal(formatearNit("900123456-8"), "900123456-8");
  assert.equal(formatearNit("900.123.456-8"), "900123456-8");
  assert.equal(formatearNit("900123456-"), "900123456-");
  assert.equal(formatearNit("900-"), "900-");
  assert.equal(formatearNit("900-1234568"), "900-1234568");
  assert.equal(formatearNit("900123456--8"), "900123456-8");
  assert.equal(formatearNit("900123456-812"), "900123456-8");
  assert.equal(formatearNit(insertarTexto("900123456-", 10, 10, "8")), "900123456-8");
});

test("acepta NIT de prueba entre uno y diez dígitos sin verificar el último", () => {
  for (const [entrada, esperado] of [["1", "1"], ["123456789", "123456789"], ["900123456-0", "900123456-0"], ["900.123.456-8", "900123456-8"]]) {
    assert.equal(normalizarNit(entrada), esperado);
  }
  for (const entrada of ["", "-", "abc123", "12345678901"]) {
    assert.equal(normalizarNit(entrada), null);
  }
});

test("los teléfonos solo admiten hasta diez dígitos", () => {
  assert.equal(limitarDigitos("604 123 4567"), "6041234567");
  assert.equal(limitarDigitos("300123456789"), "3001234567");
  assert.equal(limitarDigitos("abc300"), "300");
  assert.equal(limitarDigitos(insertarTexto("3001234567", 0, 10, "604 123 4567")), "6041234567");
});
