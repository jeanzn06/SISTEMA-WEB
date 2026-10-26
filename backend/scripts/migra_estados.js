const db = require('../db');
db.query('USE gestion_practicantes', (e) => {
  if (e) { console.error('use', e.message); process.exit(1); }
  db.query("UPDATE postulaciones SET estado='Proceso de contratación' WHERE estado='Seleccionado' OR estado='Proceso de contratacion'", (e2,r2) => {
    if (e2) { console.error('p', e2.message); process.exit(1); }
    console.log('postulaciones', r2.affectedRows);
    db.query("UPDATE seguimiento SET estado='Proceso de contratación' WHERE estado='Seleccionado' OR estado='Proceso de contratacion'", (e3,r3) => {
      if (e3) { console.error('s', e3.message); process.exit(1); }
      console.log('seguimiento', r3.affectedRows);
      db.query("INSERT IGNORE INTO roles (nombre) VALUES ('Asesor')", (e4,r4) => {
        if (e4) { console.error('r', e4.message); process.exit(1); }
        console.log('roles', r4.affectedRows);
        db.end();
      });
    });
  });
});
