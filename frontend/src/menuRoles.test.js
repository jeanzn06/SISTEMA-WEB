import test from "node:test";
import assert from "node:assert/strict";
import { mostrarGrupoMenu } from "./menuRoles.js";

test("cada perfil autenticado muestra solo su grupo de navegación", () => {
  for (const [rol, esperado] of [["empresa", "emp"], ["estudiante", "est"], ["coordinador", "coo"], ["asesor", "coo"]]) {
    for (const grupo of ["emp", "est", "coo"]) {
      assert.equal(mostrarGrupoMenu(rol, grupo), grupo === esperado, `${rol}: ${grupo}`);
    }
  }
  for (const grupo of ["emp", "est", "coo"]) assert.equal(mostrarGrupoMenu("visitante", grupo), true);
});
