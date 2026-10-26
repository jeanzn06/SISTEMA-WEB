CREATE TABLE IF NOT EXISTS permisos_asesor (
  id_usuario INT NOT NULL,
  puede_editar TINYINT(1) NOT NULL DEFAULT 0,
  version_sesion INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id_usuario),
  CONSTRAINT fk_permisos_asesor_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuarios (id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO permisos_asesor (id_usuario, puede_editar)
SELECT id_usuario, 0 FROM usuarios WHERE id_rol = 4;
