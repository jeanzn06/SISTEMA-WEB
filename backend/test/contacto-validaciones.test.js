const test = require('node:test');
const assert = require('node:assert/strict');
const { validarNombreCargoContacto } = require('../utils/validacionesEmpresa');

test('nombre y cargo respetan los límites y no contienen números', () => {
  assert.deepEqual(validarNombreCargoContacto('N'.repeat(120), 'C'.repeat(70)), {
    nombreNormalizado: 'N'.repeat(120),
    cargoNormalizado: 'C'.repeat(70),
  });
  assert.doesNotThrow(() => validarNombreCargoContacto('Ana María', '', false));
  for (const [nombre, cargo] of [
    ['N'.repeat(121), 'Gerente'],
    ['Ana', 'C'.repeat(71)],
    ['Ana 1', 'Gerente'],
    ['Ana', 'Cargo ٢'],
    ['An', 'Gerente'],
    ['Ana', 'A'],
  ]) {
    assert.throws(() => validarNombreCargoContacto(nombre, cargo));
  }
});
