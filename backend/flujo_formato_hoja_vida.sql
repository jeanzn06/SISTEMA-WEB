-- Campos estructurados del formato institucional y sus archivos escaneados.
-- Ejecutar una sola vez sobre gestion_practicantes.

USE gestion_practicantes;

ALTER TABLE hojas_vida
  ADD COLUMN datos_formulario JSON NULL AFTER habilidades,
  ADD COLUMN foto_archivo MEDIUMBLOB NULL AFTER datos_formulario,
  ADD COLUMN foto_mime VARCHAR(30) NULL AFTER foto_archivo,
  ADD COLUMN firma_archivo MEDIUMBLOB NULL AFTER foto_mime,
  ADD COLUMN firma_mime VARCHAR(30) NULL AFTER firma_archivo;
