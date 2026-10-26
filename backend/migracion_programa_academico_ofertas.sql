-- Guarda el programa académico solicitado, separado del perfil laboral.
ALTER TABLE ofertas
  ADD COLUMN programa_academico VARCHAR(150) NOT NULL
  DEFAULT 'Cualquier programa' AFTER perfil;
