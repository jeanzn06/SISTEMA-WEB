-- Ajuste para permitir que el estudiante suba su hoja de vida institucional.
-- Ejecutar una sola vez sobre gestion_practicantes.

USE gestion_practicantes;

ALTER TABLE hojas_vida
  ADD COLUMN ruta_archivo VARCHAR(255) NULL AFTER habilidades,
  ADD COLUMN nombre_archivo VARCHAR(255) NULL AFTER ruta_archivo,
  ADD COLUMN fecha_subida DATETIME NULL AFTER nombre_archivo;
