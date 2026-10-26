-- Ejecutar una sola vez sobre gestion_practicantes.
-- Permite registrar empresas pendientes y activar el primer ingreso.

ALTER TABLE usuarios
  ADD COLUMN cedula VARCHAR(30) NULL AFTER nombres,
  ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1 AFTER id_rol,
  ADD COLUMN primer_ingreso TINYINT(1) NOT NULL DEFAULT 0 AFTER activo;

ALTER TABLE empresas
  ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'Pendiente' AFTER clave_acceso,
  ADD COLUMN fecha_activacion DATETIME NULL AFTER estado;

CREATE UNIQUE INDEX uq_usuarios_cedula ON usuarios (cedula);
