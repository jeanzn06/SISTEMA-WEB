-- Ejecutar una sola vez sobre gestion_practicantes antes de desplegar el flujo de envíos.
USE gestion_practicantes;

ALTER TABLE postulaciones
  ADD COLUMN enviado_empresa TINYINT(1) NOT NULL DEFAULT 0 AFTER estado;

-- Las postulaciones existentes conservan la visibilidad que ya tenían para la empresa.
UPDATE postulaciones
SET enviado_empresa = 1;

-- Registrar como históricos los candidatos que ya estaban asignados antes de este flujo.
INSERT INTO envios (id_oferta, id_usuario_responsable, fecha, cantidad, observacion)
SELECT p.id_oferta, MIN(p.id_usuario_responsable), p.fecha, COUNT(*),
       'Envío histórico anterior a la confirmación de envíos'
FROM postulaciones p
LEFT JOIN envio_hv eh ON eh.id_hv = p.id_hv
LEFT JOIN envios e ON e.id_envio = eh.id_envio AND e.id_oferta = p.id_oferta
WHERE p.enviado_empresa = 1
  AND e.id_envio IS NULL
GROUP BY p.id_oferta, p.fecha;

INSERT INTO envio_hv (id_envio, id_hv)
SELECT e.id_envio, p.id_hv
FROM envios e
INNER JOIN postulaciones p
  ON p.id_oferta = e.id_oferta
 AND p.fecha = e.fecha
 AND p.enviado_empresa = 1
WHERE e.observacion = 'Envío histórico anterior a la confirmación de envíos'
  AND NOT EXISTS (
    SELECT 1
    FROM envio_hv eh
    WHERE eh.id_envio = e.id_envio AND eh.id_hv = p.id_hv
  );
