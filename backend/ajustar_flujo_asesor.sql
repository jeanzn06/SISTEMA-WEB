-- Ajustes derivados del levantamiento de requisitos con el asesor.
-- Ejecutar una sola vez sobre gestion_practicantes.

USE gestion_practicantes;

-- Nuevo rol independiente para los asesores.
INSERT INTO roles (nombre)
SELECT 'Asesor'
WHERE NOT EXISTS (
  SELECT 1 FROM roles WHERE nombre = 'Asesor'
);

-- Responsable que realizó la selección o el envío.
ALTER TABLE postulaciones
  ADD COLUMN id_usuario_responsable INT NULL AFTER id_hv;

ALTER TABLE postulaciones
  ADD CONSTRAINT fk_postulaciones_responsable
  FOREIGN KEY (id_usuario_responsable) REFERENCES usuarios(id_usuario);

-- Historial con marca de tiempo y usuario responsable de cada cambio.
ALTER TABLE seguimiento
  MODIFY COLUMN fecha_cambio DATETIME NOT NULL,
  ADD COLUMN id_usuario_responsable INT NULL AFTER id_postulacion;

ALTER TABLE seguimiento
  ADD CONSTRAINT fk_seguimiento_responsable
  FOREIGN KEY (id_usuario_responsable) REFERENCES usuarios(id_usuario);

ALTER TABLE envios
  ADD COLUMN id_usuario_responsable INT NULL AFTER id_oferta;

ALTER TABLE envios
  ADD CONSTRAINT fk_envios_responsable
  FOREIGN KEY (id_usuario_responsable) REFERENCES usuarios(id_usuario);

-- Revisor responsable de la última decisión sobre la hoja de vida.
ALTER TABLE hojas_vida
  ADD COLUMN id_usuario_revisor INT NULL AFTER fecha_revision;

ALTER TABLE hojas_vida
  ADD CONSTRAINT fk_hojas_vida_revisor
  FOREIGN KEY (id_usuario_revisor) REFERENCES usuarios(id_usuario);
