const db = require('../db');

const actualizarPostulacionSql = `
  UPDATE postulaciones p
  INNER JOIN ofertas o ON o.id_oferta = p.id_oferta
  SET p.estado = ?,
      o.motivo_cierre = CASE WHEN ? IN ('Proceso de contratación', 'Exámenes médicos', 'Contratado', 'Práctica iniciada', 'Completada')
        AND o.estado IN ('Disponible', 'Publicada', 'Pausada') THEN 'Contratación' ELSE o.motivo_cierre END,
      o.estado = CASE WHEN ? IN ('Proceso de contratación', 'Exámenes médicos', 'Contratado', 'Práctica iniciada', 'Completada')
        AND o.estado IN ('Disponible', 'Publicada', 'Pausada') THEN 'Cerrada' ELSE o.estado END
  WHERE p.id_postulacion = ?`;

const cerrarExpiradas = (callback) => db.query(
  `UPDATE ofertas SET estado = 'Cerrada', motivo_cierre = 'Vencimiento'
   WHERE estado IN ('Disponible', 'Publicada') AND vence_en IS NOT NULL AND vence_en <= NOW()`,
  (error) => callback(error),
);

const actualizarVencidas = (_req, res, next) => {
  cerrarExpiradas((error) => {
    if (error) {
      console.error('No fue posible actualizar las ofertas vencidas:', error);
      return res.status(500).json({ error: 'No fue posible actualizar las ofertas vencidas.' });
    }
    return next();
  });
};

module.exports = { cerrarExpiradas, actualizarVencidas, actualizarPostulacionSql };
