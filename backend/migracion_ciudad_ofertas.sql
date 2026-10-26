-- Conserva las ofertas existentes sin atribuirles una ciudad desconocida.
ALTER TABLE ofertas ADD COLUMN ciudad VARCHAR(100) NULL AFTER cupos;
