-- Permite autenticar varios contactos por empresa y relacionar cada oferta
-- con el contacto que la publica.

ALTER TABLE lideres
  ADD COLUMN cedula VARCHAR(30) NULL AFTER telefono,
  ADD COLUMN id_usuario INT NULL AFTER cedula;

UPDATE lideres l
INNER JOIN empresas e ON e.id_empresa = l.id_empresa
INNER JOIN usuarios u ON u.id_usuario = e.id_usuario
SET l.cedula = u.cedula,
    l.id_usuario = u.id_usuario
WHERE l.cedula IS NULL;

ALTER TABLE ofertas
  ADD COLUMN id_lider INT NULL AFTER id_empresa,
  ADD COLUMN perfil VARCHAR(100) NULL AFTER titulo,
  ADD COLUMN funciones TEXT NULL AFTER descripcion,
  ADD COLUMN experiencia VARCHAR(150) NULL AFTER funciones,
  ADD COLUMN herramientas VARCHAR(255) NULL AFTER experiencia,
  ADD COLUMN genero VARCHAR(30) NULL AFTER herramientas,
  ADD COLUMN fecha_inicio DATE NULL AFTER fecha_publicacion;

ALTER TABLE ofertas
  ADD CONSTRAINT fk_ofertas_lider
  FOREIGN KEY (id_lider) REFERENCES lideres(id_lider);
