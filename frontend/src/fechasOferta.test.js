import { test } from "node:test";
import assert from "node:assert/strict";
import { fechaHoyColombia, fechaInicioPredeterminada } from "./fechasOferta.js";

test("usa la fecha de Colombia para evitar días anteriores", () => {
  assert.equal(fechaHoyColombia(new Date("2026-11-20T03:00:00Z")), "2026-11-19");
  assert.equal(fechaHoyColombia(new Date("2026-11-20T05:00:00Z")), "2026-11-20");
});

test("suma siete días al crear una oferta, incluso al cambiar de mes o año", () => {
  assert.equal(fechaInicioPredeterminada(new Date("2026-11-07T12:00:00Z")), "2026-11-14");
  assert.equal(fechaInicioPredeterminada(new Date("2026-01-29T12:00:00Z")), "2026-02-05");
  assert.equal(fechaInicioPredeterminada(new Date("2026-12-28T12:00:00Z")), "2027-01-04");
  assert.equal(fechaInicioPredeterminada(new Date("2028-02-25T12:00:00Z")), "2028-03-03");
});
