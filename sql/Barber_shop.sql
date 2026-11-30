

-- ==========================================
-- 1. LIMPIEZA DE VISTAS Y TABLAS EN ORDEN (SIN CASCADE)
-- ==========================================
DROP VIEW IF EXISTS v_barberos_publico;
DROP VIEW IF EXISTS v_catalogo_publico;
DROP VIEW IF EXISTS v_servicios_publicos;
DROP VIEW IF EXISTS v_clientes_publico;
DROP VIEW IF EXISTS v_productos_disponibles;
DROP VIEW IF EXISTS v_reporte_productos;
DROP VIEW IF EXISTS v_ventas_detalladas;

-- Primero tablas dependientes (hijas) y al final tablas base (padres)
DROP TABLE IF EXISTS citas;
DROP TABLE IF EXISTS reposiciones;
DROP TABLE IF EXISTS detalle_ventas;
DROP TABLE IF EXISTS ventas;
DROP TABLE IF EXISTS clientes;
DROP TABLE IF EXISTS barberos;
DROP TABLE IF EXISTS recepcionistas;
DROP TABLE IF EXISTS administradores;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS servicios;
DROP TABLE IF EXISTS productos;

-- ==========================================
-- 2. CREACIÓN DE TABLAS Y RESTRICCIONES
-- ==========================================
CREATE TABLE usuarios (
    id_usuario SERIAL PRIMARY KEY,
    correo VARCHAR(200) NOT NULL UNIQUE,
    contrasena VARCHAR(200) NOT NULL,
    rol VARCHAR(80) NOT NULL DEFAULT 'CLIENTE' CHECK (rol IN('ADMIN','CLIENTE','BARBERO','RECEPCIONISTA','ANALISTA','ADMINISTRADOR')),
    fecha_registro DATE NOT NULL DEFAULT CURRENT_DATE CHECK (fecha_registro <= CURRENT_DATE),
    reset_token VARCHAR(100),
    reset_token_expira TIMESTAMPTZ
);

CREATE TABLE clientes (
    id_cliente SERIAL PRIMARY KEY,
    nombre VARCHAR(20) NOT NULL,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    telefono VARCHAR(20) NOT NULL,
    fecha_registro DATE NOT NULL DEFAULT CURRENT_DATE CHECK (fecha_registro <= CURRENT_DATE),
    correo VARCHAR(200) NOT NULL UNIQUE,
    id_usuario INT UNIQUE REFERENCES usuarios(id_usuario) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE barberos (
    id_barbero SERIAL PRIMARY KEY,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    nombre VARCHAR(20) NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    experiencia VARCHAR(50),
    id_usuario INT NOT NULL UNIQUE REFERENCES usuarios(id_usuario) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE recepcionistas (
    id_recepcionista SERIAL PRIMARY KEY,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    nombre VARCHAR(20) NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    id_usuario INT NOT NULL UNIQUE REFERENCES usuarios(id_usuario) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE administradores (
    id_administrador SERIAL PRIMARY KEY,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    nombre VARCHAR(20) NOT NULL,
    id_usuario INT NOT NULL UNIQUE REFERENCES usuarios(id_usuario) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE servicios (
    id_servicio SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion VARCHAR(200),
    precio NUMERIC(10, 2) NOT NULL CHECK(precio >= 0)
);

CREATE TABLE productos (
    id_producto SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion VARCHAR(200),
    stock INT NOT NULL DEFAULT 0 CHECK(stock >= 0),
    precio NUMERIC(10, 2) NOT NULL CHECK(precio >= 0)
);

CREATE TABLE ventas (
    id_venta SERIAL PRIMARY KEY,
    fecha DATE NOT NULL DEFAULT CURRENT_DATE CHECK (fecha <= CURRENT_DATE),
    metodo_pago VARCHAR(200) NOT NULL CHECK(metodo_pago IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA')),
    direccion_entrega VARCHAR(200),
    modalidad_entrega VARCHAR(200) NOT NULL CHECK(modalidad_entrega IN ('ENVIO', 'RECOGIDO')),
    estado_entrega VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE' CHECK(estado_entrega IN ('PENDIENTE', 'ENTREGADO')),
    id_cliente INT NOT NULL REFERENCES clientes(id_cliente) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE detalle_ventas (
    id_venta INT REFERENCES ventas(id_venta) ON DELETE CASCADE ON UPDATE CASCADE,
    id_producto INT REFERENCES productos(id_producto) ON DELETE RESTRICT ON UPDATE CASCADE,
    cantidad INT NOT NULL CHECK(cantidad > 0),
    precio_unitario NUMERIC(10, 2) NOT NULL CHECK (precio_unitario > 0),
    PRIMARY KEY (id_venta, id_producto)
);

CREATE TABLE reposiciones (
    id_reposicion SERIAL PRIMARY KEY,
    fecha DATE NOT NULL DEFAULT CURRENT_DATE CHECK (fecha <= CURRENT_DATE),
    cantidad INT NOT NULL CHECK(cantidad > 0),
    id_administrador INT NOT NULL REFERENCES administradores(id_administrador) ON DELETE RESTRICT ON UPDATE CASCADE,
    id_producto INT NOT NULL REFERENCES productos(id_producto) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE citas (
    id_cita SERIAL PRIMARY KEY,
    estado VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE' CHECK(estado IN ('PENDIENTE', 'ATENDIDA', 'CANCELADA', 'NO ASISTIO')),
    hora_inicio INT NOT NULL CHECK (hora_inicio BETWEEN 8 AND 12 OR hora_inicio BETWEEN 14 AND 19),
    fecha DATE NOT NULL CHECK (fecha >= CURRENT_DATE),
    id_cliente INT NOT NULL REFERENCES clientes(id_cliente) ON DELETE RESTRICT ON UPDATE CASCADE,
    id_barbero INT NOT NULL REFERENCES barberos(id_barbero) ON DELETE RESTRICT ON UPDATE CASCADE,
    id_recepcionista INT REFERENCES recepcionistas(id_recepcionista) ON DELETE SET NULL ON UPDATE CASCADE,
    id_servicio INT NOT NULL REFERENCES servicios(id_servicio) ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ==========================================
-- 3. RENOMBRADO DE CONSTRAINTS
-- ==========================================
-- Tabla 1: usuarios
ALTER TABLE usuarios RENAME CONSTRAINT usuarios_pkey TO pk_usuarios;
ALTER TABLE usuarios RENAME CONSTRAINT usuarios_correo_key TO uq_usuarios_correo;
ALTER TABLE usuarios RENAME CONSTRAINT usuarios_rol_check TO chk_usuarios_rol;
ALTER TABLE usuarios RENAME CONSTRAINT usuarios_fecha_registro_check TO chk_usuarios_fecha_registro_valida;

-- Tabla 2: clientes
ALTER TABLE clientes RENAME CONSTRAINT clientes_pkey TO pk_clientes;
ALTER TABLE clientes RENAME CONSTRAINT clientes_cedula_key TO uq_clientes_cedula;
ALTER TABLE clientes RENAME CONSTRAINT clientes_correo_key TO uq_clientes_correo;
ALTER TABLE clientes RENAME CONSTRAINT clientes_id_usuario_key TO uq_clientes_id_usuario;
ALTER TABLE clientes RENAME CONSTRAINT clientes_id_usuario_fkey TO fk_clientes_id_usuario;
ALTER TABLE clientes RENAME CONSTRAINT clientes_fecha_registro_check TO chk_cliente_fecha_registro_valida;

-- Tabla 3: barberos
ALTER TABLE barberos RENAME CONSTRAINT barberos_pkey TO pk_barberos;
ALTER TABLE barberos RENAME CONSTRAINT barberos_cedula_key TO uq_barberos_cedula;
ALTER TABLE barberos RENAME CONSTRAINT barberos_id_usuario_key TO uq_barberos_id_usuario;
ALTER TABLE barberos RENAME CONSTRAINT barberos_id_usuario_fkey TO fk_barberos_id_usuario;

-- Tabla 4: recepcionistas
ALTER TABLE recepcionistas RENAME CONSTRAINT recepcionistas_pkey TO pk_recepcionistas;
ALTER TABLE recepcionistas RENAME CONSTRAINT recepcionistas_cedula_key TO uq_recepcionistas_cedula;
ALTER TABLE recepcionistas RENAME CONSTRAINT recepcionistas_id_usuario_key TO uq_recepcionistas_id_usuario;
ALTER TABLE recepcionistas RENAME CONSTRAINT recepcionistas_id_usuario_fkey TO fk_recepcionistas_id_usuario;

-- Tabla 5: administradores
ALTER TABLE administradores RENAME CONSTRAINT administradores_pkey TO pk_administradores;
ALTER TABLE administradores RENAME CONSTRAINT administradores_cedula_key TO uq_administradores_cedula;
ALTER TABLE administradores RENAME CONSTRAINT administradores_id_usuario_key TO uq_administradores_id_usuario;
ALTER TABLE administradores RENAME CONSTRAINT administradores_id_usuario_fkey TO fk_administradores_id_usuario;

-- Tabla 6: servicios
ALTER TABLE servicios RENAME CONSTRAINT servicios_pkey TO pk_servicios;
ALTER TABLE servicios RENAME CONSTRAINT servicios_nombre_key TO uq_servicio_nombre;
ALTER TABLE servicios RENAME CONSTRAINT servicios_precio_check TO chk_servicios_precio;

-- Tabla 7: productos
ALTER TABLE productos RENAME CONSTRAINT productos_pkey TO pk_productos;
ALTER TABLE productos RENAME CONSTRAINT productos_nombre_key TO uq_producto_nombre;
ALTER TABLE productos RENAME CONSTRAINT productos_stock_check TO chk_productos_stock;
ALTER TABLE productos RENAME CONSTRAINT productos_precio_check TO chk_productos_precio;

-- Tabla 8: ventas
ALTER TABLE ventas RENAME CONSTRAINT ventas_pkey TO pk_ventas;
ALTER TABLE ventas RENAME CONSTRAINT ventas_fecha_check TO chk_cliente_fecha_valida;
ALTER TABLE ventas RENAME CONSTRAINT ventas_metodo_pago_check TO chk_ventas_metodo_pago;
ALTER TABLE ventas RENAME CONSTRAINT ventas_modalidad_entrega_check TO chk_ventas_modalidad_entrega;
ALTER TABLE ventas RENAME CONSTRAINT ventas_id_cliente_fkey TO fk_ventas_id_cliente;

-- Tabla 9: detalle_ventas
ALTER TABLE detalle_ventas RENAME CONSTRAINT detalle_ventas_pkey TO pk_detalle_ventas;
ALTER TABLE detalle_ventas RENAME CONSTRAINT detalle_ventas_cantidad_check TO chk_detalle_ventas_cantidad;
ALTER TABLE detalle_ventas RENAME CONSTRAINT detalle_ventas_precio_unitario_check TO chk_detalle_venta_precio_positivo;
ALTER TABLE detalle_ventas RENAME CONSTRAINT detalle_ventas_id_venta_fkey TO fk_detalle_ventas_id_venta;
ALTER TABLE detalle_ventas RENAME CONSTRAINT detalle_ventas_id_producto_fkey TO fk_detalle_ventas_id_producto;

-- Tabla 10: reposiciones
ALTER TABLE reposiciones RENAME CONSTRAINT reposiciones_pkey TO pk_reposiciones;
ALTER TABLE reposiciones RENAME CONSTRAINT reposiciones_fecha_check TO chk_reposicion_fecha_valida;
ALTER TABLE reposiciones RENAME CONSTRAINT reposiciones_cantidad_check TO chk_reposiciones_cantidad;
ALTER TABLE reposiciones RENAME CONSTRAINT reposiciones_id_administrador_fkey TO fk_reposiciones_id_administrador;
ALTER TABLE reposiciones RENAME CONSTRAINT reposiciones_id_producto_fkey TO fk_reposiciones_id_producto;

-- Tabla 11: citas
ALTER TABLE citas RENAME CONSTRAINT citas_pkey TO pk_citas;
ALTER TABLE citas RENAME CONSTRAINT citas_estado_check TO chk_citas_estado;
ALTER TABLE citas RENAME CONSTRAINT citas_hora_inicio_check TO chk_citas_hora_inicio;
ALTER TABLE citas RENAME CONSTRAINT citas_fecha_check TO chk_cita_fecha_valida;
ALTER TABLE citas RENAME CONSTRAINT citas_id_cliente_fkey TO fk_citas_id_cliente;
ALTER TABLE citas RENAME CONSTRAINT citas_id_barbero_fkey TO fk_citas_id_barbero;
ALTER TABLE citas RENAME CONSTRAINT citas_id_recepcionista_fkey TO fk_citas_id_recepcionista;
ALTER TABLE citas RENAME CONSTRAINT citas_id_servicio_fkey TO fk_citas_id_servicio;

-- ==========================================
-- 4. DATOS DE PRUEBA
-- ==========================================

-- 1. USUARIOS (IDs 1..20)
INSERT INTO usuarios (correo, contrasena, rol, fecha_registro) VALUES
('carlos.perez@mail.com', 'hash123', 'CLIENTE', '2026-01-10'),
('maria.gomez@mail.com', 'hash456', 'CLIENTE', '2026-01-15'),
('luis.aislado@mail.com', 'hash000', 'CLIENTE', '2026-02-01'),
('sofia.luna@mail.com', 'hash111', 'CLIENTE', '2026-02-05'),
('david.ruiz@mail.com', 'hash222', 'CLIENTE', '2026-02-10'),
('juan.barbero@mail.com', 'hash789', 'BARBERO', '2025-11-01'),
('mateo.ruiz@mail.com', 'hash333', 'BARBERO', '2025-11-05'),
('andres.silva@mail.com', 'hash444', 'BARBERO', '2025-11-10'),
('felipe.morales@mail.com', 'hash555', 'BARBERO', '2025-11-15'),
('santiago.vargas@mail.com', 'hash666', 'BARBERO', '2025-11-20'),
('ana.recepcion@mail.com', 'hash321', 'RECEPCIONISTA', '2025-12-01'),
('laura.torres@mail.com', 'hash777', 'RECEPCIONISTA', '2025-12-05'),
('camila.rojas@mail.com', 'hash888', 'RECEPCIONISTA', '2025-12-10'),
('valeria.mendez@mail.com', 'hash999', 'RECEPCIONISTA', '2025-12-15'),
('daniela.ortiz@mail.com', 'hash010', 'RECEPCIONISTA', '2025-12-20'),
('admin.boss@mail.com', 'hash999', 'ADMINISTRADOR', '2025-10-01'),
('diana.admin@mail.com', 'hash121', 'ADMINISTRADOR', '2025-10-05'),
('esteban.admin@mail.com', 'hash131', 'ADMINISTRADOR', '2025-10-10'),
('paola.admin@mail.com', 'hash141', 'ADMINISTRADOR', '2025-10-15'),
('ricardo.admin@mail.com', 'hash151', 'ADMINISTRADOR', '2025-10-20');

-- 2. CLIENTES (IDs 1..5)
INSERT INTO clientes (nombre, cedula, telefono, fecha_registro, correo, id_usuario) VALUES
('Carlos Pérez', '10123456', '3001234567', '2026-01-10', 'carlos.perez@mail.com', 1),
('María Gómez', '10234567', '3109876543', '2026-01-15', 'maria.gomez@mail.com', 2),
('Luis Aislado', '10567890', '3183334455', '2026-02-01', 'luis.aislado@mail.com', 3),
('Pedro Rodríguez', '10345678', '3201112233', '2026-01-20', 'pedro.rodriguez@mail.com', NULL),
('Sofia Castro', '10456789', '3152223344', '2026-01-25', 'sofia.castro@mail.com', NULL);

-- 3. BARBEROS (IDs 1..5 -> usuarios 6..10)
INSERT INTO barberos (cedula, nombre, telefono, experiencia, id_usuario) VALUES
('20111222', 'Juan Barbero', '3114445566', '5 años', 6),
('20222333', 'Mateo Ruiz', '3125556677', '3 años', 7),
('20333444', 'Andrés Silva', '3136667788', '7 años', 8),
('20444556', 'Felipe Morales', '3147778899', '2 años', 9),
('20555667', 'Santiago Vargas', '3158889900', '4 años', 10);

-- 4. RECEPCIONISTAS (IDs 1..5 -> usuarios 11..15)
INSERT INTO recepcionistas (cedula, nombre, telefono, id_usuario) VALUES
('30111222', 'Ana Recepción', '3161112233', 11),
('30222333', 'Laura Torres', '3172223344', 12),
('30333444', 'Camila Rojas', '3183334455', 13),
('30444555', 'Valeria Mendez', '3194445566', 14),
('30555666', 'Daniela Ortiz', '3205556677', 15);

-- 5. ADMINISTRADORES (IDs 1..5 -> usuarios 16..20)
INSERT INTO administradores (cedula, nombre, id_usuario) VALUES
('40111222', 'Admin Boss', 16),
('40222333', 'Diana Admin', 17),
('40333444', 'Esteban Admin', 18),
('40444555', 'Paola Admin', 19),
('40555666', 'Ricardo Admin', 20);

-- 6. SERVICIOS (IDs 1..5)
INSERT INTO servicios (nombre, descripcion, precio) VALUES
('Corte clásico', 'Un corte limpio y personalizado según tu estilo.', 25000.00),
('Corte + barba', 'Corte de cabello acompañado de perfilado de barba.', 35000.00),
('Diseño de barba', 'Perfilado y cuidado para darle forma a tu estilo.', 18000.00),
('Afeitado Tradicional', 'Afeitado con navaja y toallas calientes', 20000.00),
('Tratamiento Capilar', 'Hidratación profunda para el cabello', 50000.00);

-- 7. PRODUCTOS (IDs 1..5)
INSERT INTO productos (nombre, descripcion, stock, precio) VALUES
('Cera Mate para Cabello', 'Cera fijadora de alta duración con efecto mate', 15, 30000.00),
('Aceite para Barba', 'Aceite hidratante con aroma a sándalo', 20, 25000.00),
('Champú Anticaída', 'Champú especializado para el fortalecimiento capilar', 10, 45000.00),
('Peine de Madera', 'Peine antiestática para barba y cabello', 25, 15000.00),
('Pomada Exclusiva', 'Pomada importada de edición limitada', 8, 60000.00);

-- 8. VENTAS (IDs 1..5)
INSERT INTO ventas (fecha, metodo_pago, direccion_entrega, modalidad_entrega, id_cliente) VALUES
('2026-02-10', 'EFECTIVO', NULL, 'RECOGIDO', 1),
('2026-02-12', 'TARJETA', 'Calle 100 #15-20', 'ENVIO', 2),
('2026-02-15', 'TRANSFERENCIA', 'Carrera 45 #80-12', 'ENVIO', 1),
('2026-02-18', 'EFECTIVO', NULL, 'RECOGIDO', 3),
('2026-02-20', 'TARJETA', NULL, 'RECOGIDO', 4);

-- 9. DETALLE_VENTAS
INSERT INTO detalle_ventas (id_venta, id_producto, cantidad, precio_unitario) VALUES
(1, 1, 2, 30000.00),
(1, 2, 1, 25000.00),
(2, 3, 1, 45000.00),
(3, 4, 3, 15000.00),
(4, 1, 1, 30000.00);

-- 10. REPOSICIONES (id_administrador 1..5)
INSERT INTO reposiciones (fecha, cantidad, id_administrador, id_producto) VALUES
('2026-01-05', 10, 1, 1),
('2026-01-10', 15, 2, 2),
('2026-01-15', 5, 2, 3),
('2026-01-20', 20, 1, 4),
('2026-01-25', 8, 5, 5);

-- 11. CITAS: quitamos temporalmente chk_cita_fecha_valida, insertamos y la reintegramos con NOT VALID
ALTER TABLE citas DROP CONSTRAINT IF EXISTS chk_cita_fecha_valida;

INSERT INTO citas (estado, hora_inicio, fecha, id_cliente, id_barbero, id_recepcionista, id_servicio) VALUES
('ATENDIDA', 9, '2026-02-10', 1, 1, 1, 1),
('ATENDIDA', 11, '2026-02-11', 2, 2, NULL, 2),
('PENDIENTE', 15, '2026-02-25', 3, 1, 2, 3),
('CANCELADA', 16, '2026-02-15', 2, 3, NULL, 1),
('NO ASISTIO', 10, '2026-02-18', 1, 2, 1, 2),
('PENDIENTE', 15, '2026-04-22', 1, 1, 2, 3);

ALTER TABLE citas ADD CONSTRAINT chk_cita_fecha_valida CHECK (fecha >= CURRENT_DATE) NOT VALID;

-- ==========================================
-- 5. SUBCONSULTAS
-- ==========================================

-- 1. Subconsulta escalar en WHERE: servicios con precio mayor al promedio general
SELECT id_servicio, nombre, precio
FROM servicios
WHERE precio > (SELECT AVG(precio) FROM servicios);

-- 2. Subconsulta con IN en WHERE: clientes que han agendado 'Corte clásico'
SELECT id_cliente, nombre, telefono, correo
FROM clientes
WHERE id_cliente IN (
    SELECT ci.id_cliente
    FROM citas ci
    JOIN servicios s ON ci.id_servicio = s.id_servicio
    WHERE s.nombre = 'Corte clásico'
);

-- 3. NOT EXISTS en WHERE: clientes registrados sin citas
SELECT id_cliente, nombre, telefono, correo
FROM clientes c
WHERE NOT EXISTS (
    SELECT 1 FROM citas ci WHERE ci.id_cliente = c.id_cliente
);

-- ==========================================
-- 6. CREACIÓN Y CONSULTA DE VISTAS
-- ==========================================

-- 1.2 Vista de simplificación
CREATE VIEW v_ventas_detalladas AS
SELECT 
    v.id_venta, 
    v.fecha, 
    c.nombre AS cliente, 
    v.metodo_pago, 
    v.modalidad_entrega, 
    p.nombre AS producto, 
    dv.cantidad, 
    dv.precio_unitario, 
    (dv.cantidad * dv.precio_unitario) AS subtotal
FROM ventas v
JOIN clientes c ON v.id_cliente = c.id_cliente
JOIN detalle_ventas dv ON v.id_venta = dv.id_venta
JOIN productos p ON dv.id_producto = p.id_producto;

SELECT * FROM v_ventas_detalladas WHERE modalidad_entrega = 'ENVIO';
SELECT id_venta, SUM(subtotal) AS total_venta FROM v_ventas_detalladas GROUP BY id_venta;

-- 1.3 Vista de reporte
CREATE VIEW v_reporte_productos AS
SELECT 
    p.id_producto, 
    p.nombre AS producto, 
    p.stock, 
    p.precio,
    COALESCE(SUM(dv.cantidad), 0) AS unidades_vendidas,
    COALESCE(SUM(dv.cantidad * dv.precio_unitario), 0) AS ingresos
FROM productos p
LEFT JOIN detalle_ventas dv ON p.id_producto = dv.id_producto
GROUP BY p.id_producto, p.nombre, p.stock, p.precio;

SELECT * FROM v_reporte_productos WHERE unidades_vendidas > 0;
SELECT * FROM v_reporte_productos ORDER BY unidades_vendidas DESC;

-- 1.4 Vista actualizable con WITH CHECK OPTION
CREATE VIEW v_productos_disponibles AS
SELECT id_producto, nombre, descripcion, stock, precio
FROM productos
WHERE stock > 0
WITH CHECK OPTION;

SELECT * FROM v_productos_disponibles;

-- 1.5 Vistas públicas / seguridad
CREATE VIEW v_clientes_publico AS
SELECT id_cliente, nombre, fecha_registro
FROM clientes;

SELECT * FROM v_clientes_publico;
SELECT * FROM v_clientes_publico WHERE nombre LIKE 'Carlos%';

CREATE VIEW v_servicios_publicos AS
SELECT id_servicio, nombre, descripcion, precio
FROM servicios;

SELECT * FROM v_servicios_publicos;

CREATE VIEW v_catalogo_publico AS
SELECT
    id_producto,
    nombre,
    descripcion,
    precio,
    CASE
        WHEN stock > 0 THEN 'Disponible'
        ELSE 'Agotado'
    END AS disponibilidad
FROM productos;

SELECT * FROM v_catalogo_publico;

CREATE VIEW v_barberos_publico AS
SELECT
    id_barbero,
    nombre,
    experiencia
FROM barberos;

SELECT * FROM v_barberos_publico;