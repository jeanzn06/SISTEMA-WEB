-- Ejecutar una sola vez sobre gestion_practicantes.
-- Mantiene el orden de la planilla y evita duplicados de cuentas/listas por semestre.

USE gestion_practicantes;

ALTER TABLE estudiantes
  ADD COLUMN orden_lista INT NOT NULL DEFAULT 0 AFTER semestre;

ALTER TABLE estudiantes
  ADD UNIQUE INDEX uq_estudiantes_usuario_semestre (id_usuario, semestre);

ALTER TABLE usuarios
  ADD UNIQUE INDEX uq_usuarios_correo (correo);

ALTER TABLE hojas_vida
  ADD UNIQUE INDEX uq_hojas_vida_estudiante (id_estudiante);
