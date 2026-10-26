export function mostrarGrupoMenu(rol, grupo) {
  if (rol === "visitante") return true;
  if (rol === "empresa") return grupo === "emp";
  if (rol === "estudiante") return grupo === "est";
  if (rol === "coordinador" || rol === "asesor") return grupo === "coo";
  return false;
}
