import { test } from "node:test";
import assert from "node:assert/strict";
import { agruparHojasPorOferta } from "./hojasRecibidas.js";

test("agrupa por identificador y conserva el orden y las hojas recibidas", () => {
  const hojas = [
    { id_oferta: 1, oferta: "Practicante", id_hv: 10 },
    { id_oferta: 2, oferta: "Practicante", id_hv: 11 },
    { id_oferta: 1, oferta: "Practicante", id_hv: 12 },
    { id_oferta: 2, oferta: "Practicante", id_hv: 10 },
  ];

  assert.deepEqual(agruparHojasPorOferta(hojas), [
    { idOferta: 1, oferta: "Practicante", hojas: [hojas[0], hojas[2]] },
    { idOferta: 2, oferta: "Practicante", hojas: [hojas[1], hojas[3]] },
  ]);
});

test("no crea grupos cuando no hay hojas recibidas", () => {
  assert.deepEqual(agruparHojasPorOferta([]), []);
});
