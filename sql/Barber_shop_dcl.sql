-- Crear roles y usuarios en PostgreSQL

--DROP OWNED BY usuario_app, usuario_reportes, rol_web_publico, rol_lectura;
--DROP ROLE usuario_app, usuario_reportes, rol_web_publico, rol_lectura;

-- CREACIÓN DE USUARIOS
CREATE ROLE rol_lectura;
CREATE ROLE rol_web_publico;
CREATE USER usuario_app WITH PASSWORD 'clave_app';
CREATE USER usuario_reportes WITH PASSWORD 'clave_reportes';
GRANT rol_lectura TO usuario_reportes;
GRANT rol_web_publico TO usuario_app;

-- USUARIO DE OPERACIÓN
-- Consultar catálogos y clientes
GRANT SELECT ON productos, servicios, clientes TO usuario_app;

-- Registrar ventas
GRANT SELECT, INSERT ON ventas TO usuario_app;
GRANT SELECT, INSERT ON detalle_ventas TO usuario_app;
GRANT USAGE ON SEQUENCE ventas_id_venta_seq TO usuario_app;

-- Registrar y actualizar citas
GRANT SELECT, INSERT ON citas TO usuario_app;
GRANT UPDATE (estado, id_recepcionista) ON citas TO usuario_app;
GRANT USAGE ON SEQUENCE citas_id_cita_seq TO usuario_app;

-- USUARIO DE REPORTES
GRANT SELECT ON v_ventas_detalladas, v_reporte_productos, v_clientes_publico TO rol_lectura;

-- USUARIO WEB SIN CUENTA
GRANT SELECT ON v_catalogo_publico, v_servicios_publicos, v_barberos_publico TO rol_web_publico;

-- Permisos de cada usuario/rol sobre tablas y vistas:
SELECT grantee, table_name, privilege_type
FROM   information_schema.role_table_grants
WHERE  grantee IN ('usuario_app', 'usuario_reportes', 'rol_lectura', 'rol_web_publico')
  AND  table_schema = 'public'
ORDER BY grantee, table_name;

-- Permisos por columna (los GRANT UPDATE (columna)):
SELECT grantee, table_name, column_name, privilege_type
FROM   information_schema.column_privileges
WHERE  grantee = 'usuario_app' AND privilege_type = 'UPDATE';

-- Roles heredados (solo los suyos: sin el WHERE también
-- aparecen roles internos de PostgreSQL como pg_monitor):
SELECT u.rolname AS usuario, r.rolname AS rol_heredado
FROM   pg_auth_members m
JOIN   pg_roles r ON m.roleid = r.oid
JOIN   pg_roles u ON m.member = u.oid
WHERE  u.rolname IN ('usuario_app', 'usuario_reportes');
