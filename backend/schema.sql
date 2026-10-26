-- Esquema inicial de gestion_practicantes. Incluye estructura solamente, sin registros.
-- Para crear una base nueva; no ejecutar despues de aplicar migraciones a otra base existente.
CREATE DATABASE IF NOT EXISTS `gestion_practicantes` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE `gestion_practicantes`;
SET FOREIGN_KEY_CHECKS = 0;

-- Tabla: areas
CREATE TABLE `areas` (
  `id_area` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(45) NOT NULL,
  PRIMARY KEY (`id_area`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: cartas
CREATE TABLE `cartas` (
  `id_carta` int NOT NULL AUTO_INCREMENT,
  `fecha` date NOT NULL,
  `ruta_pdf` varchar(250) NOT NULL,
  `estado` varchar(45) NOT NULL,
  `id_estudiante` int NOT NULL,
  `id_oferta` int NOT NULL,
  PRIMARY KEY (`id_carta`),
  KEY `fk_cartas_estudiantes1_idx` (`id_estudiante`),
  KEY `fk_cartas_ofertas1_idx` (`id_oferta`),
  CONSTRAINT `fk_cartas_estudiantes1` FOREIGN KEY (`id_estudiante`) REFERENCES `estudiantes` (`id_estudiante`),
  CONSTRAINT `fk_cartas_ofertas1` FOREIGN KEY (`id_oferta`) REFERENCES `ofertas` (`id_oferta`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: empresas
CREATE TABLE `empresas` (
  `id_empresa` int NOT NULL AUTO_INCREMENT,
  `nit` varchar(25) NOT NULL,
  `razon_social` varchar(150) NOT NULL,
  `sector` varchar(100) DEFAULT NULL,
  `pagina_web` varchar(255) DEFAULT NULL,
  `direccion` varchar(150) DEFAULT NULL,
  `telefono` varchar(25) DEFAULT NULL,
  `clave_acceso` varchar(100) DEFAULT NULL,
  `estado` varchar(20) NOT NULL DEFAULT 'Pendiente',
  `fecha_activacion` datetime DEFAULT NULL,
  `id_usuario` int NOT NULL,
  PRIMARY KEY (`id_empresa`),
  KEY `fk_empresas_usuarios1_idx` (`id_usuario`),
  CONSTRAINT `fk_empresas_usuarios1` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: envio_hv
CREATE TABLE `envio_hv` (
  `id_envio` int NOT NULL,
  `id_hv` int NOT NULL,
  PRIMARY KEY (`id_envio`,`id_hv`),
  KEY `fk_envio_hv_hojas_vida1` (`id_hv`),
  CONSTRAINT `fk_envio_hv_envios1` FOREIGN KEY (`id_envio`) REFERENCES `envios` (`id_envio`),
  CONSTRAINT `fk_envio_hv_hojas_vida1` FOREIGN KEY (`id_hv`) REFERENCES `hojas_vida` (`id_hv`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: envios
CREATE TABLE `envios` (
  `id_envio` int NOT NULL AUTO_INCREMENT,
  `fecha` date NOT NULL,
  `cantidad` int NOT NULL,
  `observacion` text,
  `id_oferta` int NOT NULL,
  `id_usuario_responsable` int DEFAULT NULL,
  PRIMARY KEY (`id_envio`),
  KEY `fk_envios_ofertas1_idx` (`id_oferta`),
  KEY `fk_envios_responsable` (`id_usuario_responsable`),
  CONSTRAINT `fk_envios_ofertas1` FOREIGN KEY (`id_oferta`) REFERENCES `ofertas` (`id_oferta`),
  CONSTRAINT `fk_envios_responsable` FOREIGN KEY (`id_usuario_responsable`) REFERENCES `usuarios` (`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: estudiantes
CREATE TABLE `estudiantes` (
  `id_estudiante` int NOT NULL AUTO_INCREMENT,
  `documento` varchar(20) NOT NULL,
  `programa` varchar(150) NOT NULL,
  `nivel` varchar(20) NOT NULL,
  `celular` varchar(20) DEFAULT NULL,
  `semestre` varchar(10) DEFAULT NULL,
  `orden_lista` int NOT NULL DEFAULT '0',
  `id_usuario` int NOT NULL,
  PRIMARY KEY (`id_estudiante`),
  UNIQUE KEY `uq_estudiantes_usuario_semestre` (`id_usuario`,`semestre`),
  KEY `fk_estudiantes_usuarios1_idx` (`id_usuario`),
  CONSTRAINT `fk_estudiantes_usuarios1` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: hojas_vida
CREATE TABLE `hojas_vida` (
  `id_hv` int NOT NULL AUTO_INCREMENT,
  `perfil` varchar(60) NOT NULL,
  `formacion` text,
  `habilidades` text,
  `datos_formulario` json DEFAULT NULL,
  `foto_archivo` mediumblob,
  `foto_mime` varchar(30) DEFAULT NULL,
  `firma_archivo` mediumblob,
  `firma_mime` varchar(30) DEFAULT NULL,
  `id_estudiante` int NOT NULL,
  `estado_revision` varchar(30) NOT NULL DEFAULT 'Pendiente',
  `observaciones_revision` text,
  `fecha_revision` datetime DEFAULT NULL,
  `id_usuario_revisor` int DEFAULT NULL,
  PRIMARY KEY (`id_hv`),
  UNIQUE KEY `uq_hojas_vida_estudiante` (`id_estudiante`),
  KEY `fk_hojas_vida_estudiantes1_idx` (`id_estudiante`),
  KEY `fk_hojas_vida_revisor` (`id_usuario_revisor`),
  CONSTRAINT `fk_hojas_vida_estudiantes1` FOREIGN KEY (`id_estudiante`) REFERENCES `estudiantes` (`id_estudiante`),
  CONSTRAINT `fk_hojas_vida_revisor` FOREIGN KEY (`id_usuario_revisor`) REFERENCES `usuarios` (`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: lideres
CREATE TABLE `lideres` (
  `id_lider` int NOT NULL AUTO_INCREMENT,
  `nombres` varchar(100) NOT NULL,
  `cargo` varchar(100) DEFAULT NULL,
  `correo` varchar(150) NOT NULL,
  `telefono` varchar(25) DEFAULT NULL,
  `cedula` varchar(30) DEFAULT NULL,
  `id_usuario` int DEFAULT NULL,
  `id_empresa` int NOT NULL,
  PRIMARY KEY (`id_lider`),
  KEY `fk_lideres_empresas1_idx` (`id_empresa`),
  CONSTRAINT `fk_lideres_empresas1` FOREIGN KEY (`id_empresa`) REFERENCES `empresas` (`id_empresa`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: listas_estudiantes_pendientes
CREATE TABLE `listas_estudiantes_pendientes` (
  `id_pendiente` bigint unsigned NOT NULL AUTO_INCREMENT,
  `semestre` varchar(10) NOT NULL,
  `datos` json NOT NULL,
  `creado_en` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actualizado_en` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_pendiente`),
  KEY `idx_pendientes_semestre` (`semestre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: notificaciones
CREATE TABLE `notificaciones` (
  `id_notificacion` int NOT NULL AUTO_INCREMENT,
  `id_usuario` int NOT NULL,
  `mensaje` varchar(255) NOT NULL,
  `tipo` varchar(50) NOT NULL,
  `leida` tinyint(1) NOT NULL DEFAULT '0',
  `fecha` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_notificacion`),
  KEY `fk_notificaciones_usuarios` (`id_usuario`),
  CONSTRAINT `fk_notificaciones_usuarios` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: ofertas
CREATE TABLE `ofertas` (
  `id_oferta` int NOT NULL AUTO_INCREMENT,
  `titulo` varchar(150) NOT NULL,
  `perfil` varchar(100) DEFAULT NULL,
  `programa_academico` varchar(150) NOT NULL DEFAULT 'Cualquier programa',
  `prioridad` varchar(15) NOT NULL,
  `descripcion` text,
  `funciones` text,
  `experiencia` varchar(150) DEFAULT NULL,
  `herramientas` varchar(255) DEFAULT NULL,
  `genero` varchar(30) DEFAULT NULL,
  `cupos` int DEFAULT NULL,
  `ciudad` varchar(100) DEFAULT NULL,
  `estado` varchar(25) NOT NULL,
  `fecha_publicacion` date NOT NULL,
  `fecha_inicio` date DEFAULT NULL,
  `id_empresa` int NOT NULL,
  `id_lider` int DEFAULT NULL,
  `id_area` int NOT NULL,
  `vence_en` datetime DEFAULT NULL,
  `pausa_iniciada_en` datetime DEFAULT NULL,
  `motivo_cierre` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`id_oferta`),
  KEY `fk_ofertas_empresas1_idx` (`id_empresa`),
  KEY `fk_ofertas_areas1_idx` (`id_area`),
  KEY `fk_ofertas_lider` (`id_lider`),
  CONSTRAINT `fk_ofertas_areas1` FOREIGN KEY (`id_area`) REFERENCES `areas` (`id_area`),
  CONSTRAINT `fk_ofertas_empresas1` FOREIGN KEY (`id_empresa`) REFERENCES `empresas` (`id_empresa`),
  CONSTRAINT `fk_ofertas_lider` FOREIGN KEY (`id_lider`) REFERENCES `lideres` (`id_lider`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: permisos_asesor
CREATE TABLE `permisos_asesor` (
  `id_usuario` int NOT NULL,
  `puede_editar` tinyint(1) NOT NULL DEFAULT '0',
  `version_sesion` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`id_usuario`),
  CONSTRAINT `fk_permisos_asesor_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: postulaciones
CREATE TABLE `postulaciones` (
  `id_postulacion` int NOT NULL AUTO_INCREMENT,
  `id_hv` int NOT NULL,
  `id_usuario_responsable` int DEFAULT NULL,
  `fecha` date NOT NULL,
  `estado` varchar(35) NOT NULL,
  `enviado_empresa` tinyint(1) NOT NULL DEFAULT '0',
  `id_oferta` int NOT NULL,
  PRIMARY KEY (`id_postulacion`),
  KEY `fk_postulaciones_ofertas1_idx` (`id_oferta`),
  KEY `fk_postulaciones_hojas_vida` (`id_hv`),
  KEY `fk_postulaciones_responsable` (`id_usuario_responsable`),
  CONSTRAINT `fk_postulaciones_hojas_vida` FOREIGN KEY (`id_hv`) REFERENCES `hojas_vida` (`id_hv`),
  CONSTRAINT `fk_postulaciones_ofertas1` FOREIGN KEY (`id_oferta`) REFERENCES `ofertas` (`id_oferta`),
  CONSTRAINT `fk_postulaciones_responsable` FOREIGN KEY (`id_usuario_responsable`) REFERENCES `usuarios` (`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: recuperaciones_contrasena
CREATE TABLE `recuperaciones_contrasena` (
  `id_usuario` int NOT NULL,
  `codigo_hash` varchar(255) NOT NULL,
  `contrasena_hash` char(64) NOT NULL,
  `vence_en` datetime NOT NULL,
  `solicitado_en` datetime NOT NULL,
  `intentos` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id_usuario`),
  CONSTRAINT `fk_recuperacion_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: roles
CREATE TABLE `roles` (
  `id_rol` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(45) NOT NULL,
  PRIMARY KEY (`id_rol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: seguimiento
CREATE TABLE `seguimiento` (
  `id_seguimiento` int NOT NULL AUTO_INCREMENT,
  `estado` varchar(45) NOT NULL,
  `fecha_cambio` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `observacion` text,
  `id_usuario_responsable` int DEFAULT NULL,
  `id_postulacion` int NOT NULL,
  PRIMARY KEY (`id_seguimiento`),
  KEY `fk_seguimiento_postulaciones1_idx` (`id_postulacion`),
  KEY `fk_seguimiento_responsable` (`id_usuario_responsable`),
  CONSTRAINT `fk_seguimiento_postulaciones1` FOREIGN KEY (`id_postulacion`) REFERENCES `postulaciones` (`id_postulacion`),
  CONSTRAINT `fk_seguimiento_responsable` FOREIGN KEY (`id_usuario_responsable`) REFERENCES `usuarios` (`id_usuario`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla: usuarios
CREATE TABLE `usuarios` (
  `id_usuario` int NOT NULL AUTO_INCREMENT,
  `nombres` varchar(100) NOT NULL,
  `cedula` varchar(30) DEFAULT NULL,
  `correo` varchar(150) NOT NULL,
  `contrasena` varchar(255) NOT NULL,
  `id_rol` int NOT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT '1',
  `primer_ingreso` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id_usuario`),
  UNIQUE KEY `uq_usuarios_correo` (`correo`),
  UNIQUE KEY `uq_usuarios_cedula` (`cedula`),
  KEY `fk_usuarios_roles_idx` (`id_rol`),
  CONSTRAINT `fk_usuarios_roles` FOREIGN KEY (`id_rol`) REFERENCES `roles` (`id_rol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Datos de referencia necesarios para el funcionamiento inicial (no personales).
INSERT INTO `roles` (`id_rol`, `nombre`) VALUES
  (1, 'Coordinador'),
  (2, 'Empresa'),
  (3, 'Estudiante'),
  (4, 'Asesor');

INSERT INTO `areas` (`id_area`, `nombre`) VALUES
  (1, 'Desarrollo de Software'),
  (2, 'Documentación de procesos'),
  (3, 'Pruebas y Testing'),
  (4, 'Mantenimiento y Soporte');

SET FOREIGN_KEY_CHECKS = 1;
