CREATE TABLE IF NOT EXISTS recuperaciones_contrasena (
  id_usuario INT NOT NULL,
  codigo_hash VARCHAR(255) NOT NULL,
  contrasena_hash CHAR(64) NOT NULL,
  vence_en DATETIME NOT NULL,
  solicitado_en DATETIME NOT NULL,
  intentos INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id_usuario),
  CONSTRAINT fk_recuperacion_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuarios (id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
