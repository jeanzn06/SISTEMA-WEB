-- Ejecutar una sola vez, después de respaldar la base de datos.
-- Las ofertas existentes disponibles comienzan un nuevo plazo al ejecutar la migración.
ALTER TABLE ofertas
  ADD COLUMN vence_en DATETIME NULL,
  ADD COLUMN pausa_iniciada_en DATETIME NULL,
  ADD COLUMN motivo_cierre VARCHAR(20) NULL;

UPDATE ofertas
SET vence_en = DATE_ADD(NOW(), INTERVAL 15 DAY),
    pausa_iniciada_en = CASE WHEN estado = 'Pausada' THEN NOW() ELSE NULL END
WHERE estado IN ('Disponible', 'Publicada', 'Pausada');
