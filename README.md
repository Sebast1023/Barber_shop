# Barber Shop — The Gentleman's

**[ Ver página del proyecto](https://sebast1023.github.io/Barber_shop/)**

## Descripción

Barber Shop es un sistema de gestión para una barbería que permite agendar citas, administrar el catálogo de servicios y productos, registrar ventas con control de inventario y generar reportes financieros. Lo usan clientes (para reservar citas y comprar productos), barberos (para gestionar su agenda), recepcionistas (para la atención presencial y la entrega de pedidos), administradores (para gestionar empleados, inventario y servicios) y analistas (para consultar reportes). Está construido con una arquitectura desacoplada: un backend tipo API REST y un frontend estático que la consume.

## Integrantes

| # | Nombre completo | Código |
|---|---|---|
| 1 | Sebastian David Trujillo Vargas | 20242020217 |
| 2 | Miguel Angel Rodríguez Huertas | 20242020227 |
| 3 | Yhoan Mauricio Bermudez Tique | 20242020242 |
| 4 | Juan Camilo Mora Barragan | 20242020168 |

## Arquitectura del proyecto

![Diagrama de arquitectura](frontend/img/Diagram.png)

- **Backend:** API REST desarrollada con Django y Django REST Framework.
- **Frontend:** HTML, CSS y JavaScript nativo.
- **Base de datos:** PostgreSQL.

---

## Requisitos previos

| Herramienta | Versión / Requisito |
|---|---|
| Python | 3.10 o superior |
| PostgreSQL | 14 o superior |
| pgAdmin 4 | Para administrar la base de datos |
| Visual Studio Code | Con extensión Live Server |
| Git | Para clonar el repositorio |

---

## Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/sebast1023/Barber_shop.git
cd Barber_shop
```

### 2. Crear la base de datos y ejecutar el script SQL

1. Abre **pgAdmin 4** y crea una nueva base de datos:

   ```sql
   barber_shop
   ```

2. Selecciona la base de datos creada y abre la herramienta **Query Tool**.

3. Copia y ejecuta el script `Barber_shop.sql` incluido en la raíz del proyecto. Este contiene las instrucciones necesarias para crear:

   - Tablas (`CREATE TABLE`).
   - Vistas (`CREATE VIEW`).
   - Restricciones e integridad referencial.

### 3. Configurar la conexión (Backend Django)

Abre una terminal en la raíz del proyecto y entra al backend:

```bash
cd backend
```

Crea y activa el entorno virtual:

```bash
python -m venv venv
```

**Windows (PowerShell):**

```powershell
.\venv\Scripts\Activate.ps1
```

**Windows (CMD):**

```cmd
venv\Scripts\activate
```

**Linux / macOS:**

```bash
source venv/bin/activate
```

Instala las dependencias:

```bash
pip install django djangorestframework psycopg2-binary django-cors-headers
```

Configura las credenciales de PostgreSQL en `backend/core/settings.py`, en el bloque `DATABASES`:

```python
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'barber_shop',
        'USER': 'tu_usuario',
        'PASSWORD': 'tu_contraseña',
        'HOST': 'localhost',
        'PORT': '5432',
    }
}
```

**Importante:** Reemplaza `tu_usuario` y `tu_contraseña` por tus credenciales locales.

### 4. Ejecutar la aplicación

Como las tablas ya fueron creadas con el script SQL, sincroniza las migraciones iniciales de Django y arranca el servidor:

```bash
python manage.py migrate --fake-initial
python manage.py runserver
```

La API quedará disponible en:

```text
http://127.0.0.1:8000/
```

### 5. Ejecutar el Frontend

1. Abre la carpeta raíz del proyecto en **Visual Studio Code**.
2. Ubica la carpeta `frontend` y abre `index.html`.
3. Haz clic derecho y selecciona **Open with Live Server**.

**Nota:** Mantén el servidor de Django ejecutándose para que el frontend pueda comunicarse con la API REST.

---

## Diagrama ER

El diagrama entidad-relación de la base de datos se encuentra en el repositorio:

![Diagrama ER](frontend/img/Diagram.png)

> Archivo: `frontend/img/Diagram.png`

---

## Endpoints

Todos los endpoints tienen el prefijo base `http://127.0.0.1:8000`.

### Autenticación y cuentas

| Método | URL | Descripción |
|---|---|---|
| POST | `/api/registro/` | Registra un cliente nuevo con cuenta web. |
| POST | `/api/login/` | Inicia sesión para cualquier rol (cliente, barbero, recepcionista, admin, analista). |
| POST | `/api/recuperar/` | Solicita el enlace de recuperación de contraseña por correo. |
| POST | `/api/restablecer/` | Restablece la contraseña usando el token recibido. |

### Perfil del cliente

| Método | URL | Descripción |
|---|---|---|
| GET | `/api/perfil/<cliente_id>/` | Obtiene los datos del cliente y su próxima cita. |
| PATCH | `/api/perfil/actualizar/<cliente_id>/` | Actualiza el teléfono del cliente. |

### Citas

| Método | URL | Descripción |
|---|---|---|
| POST | `/api/citas/crear/` | Agenda una cita (desde cliente o recepción). |
| GET | `/api/citas/ocupadas/` | Devuelve las horas ya reservadas de un barbero en una fecha. |
| GET | `/api/citas/cliente/<cliente_id>/` | Lista las citas de un cliente. |
| PATCH | `/api/citas/cancelar/<cita_id>/` | Cancela una cita pendiente. |
| GET | `/api/citas/barbero/<barbero_id>/` | Lista las citas pendientes de un barbero. |
| PATCH | `/api/citas/completar/<cita_id>/` | Marca una cita como ATENDIDA o NO ASISTIÓ. |
| GET | `/api/citas/barbero/<barbero_id>/historial/` | Historial mensual de citas del barbero con resumen. |
| GET | `/api/citas/todas/` | Agenda global del día para recepción (filtros por fecha/barbero). |

### Clientes (recepción)

| Método | URL | Descripción |
|---|---|---|
| GET | `/api/clientes/publico/` | Lista pública de clientes para autocompletar en mostrador. |
| POST | `/api/clientes/presencial/` | Registra un cliente presencial sin cuenta web. |

### Servicios

| Método | URL | Descripción |
|---|---|---|
| GET | `/api/servicios/` | Lista todos los servicios. |
| POST | `/api/servicios/crear/` | Crea un servicio. |
| PATCH / PUT | `/api/servicios/<servicio_id>/` | Edita un servicio. |
| DELETE | `/api/servicios/<servicio_id>/eliminar/` | Elimina un servicio. |

### Barberos

| Método | URL | Descripción |
|---|---|---|
| GET | `/api/barberos/` | Lista todos los barberos. |

### Productos e inventario

| Método | URL | Descripción |
|---|---|---|
| GET | `/api/productos/` | Catálogo de productos (disponibles por defecto; `?todos=1` para el listado completo). |
| POST | `/api/productos/crear/` | Crea un producto. |
| PATCH / PUT | `/api/productos/<producto_id>/` | Edita un producto (precio, descripción, etc.). |
| POST | `/api/reposiciones/` | Registra una reposición y suma al stock del producto. |

### Ventas

| Método | URL | Descripción |
|---|---|---|
| POST | `/api/ventas/` | Registra una venta con sus ítems y descuenta el stock. |
| GET | `/api/ventas/cliente/<cliente_id>/` | Historial de compras de un cliente. |
| GET | `/api/ventas/recogido/` | Lista pedidos de modalidad RECOGIDO (filtrable por estado). |
| PATCH | `/api/ventas/<venta_id>/entregar/` | Marca un pedido RECOGIDO como ENTREGADO. |

### Empleados (administración)

| Método | URL | Descripción |
|---|---|---|
| POST | `/api/usuarios/empleado/` | Crea un empleado (usuario + perfil de barbero o recepcionista). |
| GET | `/api/empleados/` | Lista barberos y recepcionistas. |
| DELETE | `/api/empleados/<rol>/<empleado_id>/` | Da de baja a un empleado y su usuario asociado. |

### Reportes

| Método | URL | Descripción |
|---|---|---|
| GET | `/api/reportes/general/` | Reporte consolidado: productos, ventas del mes y citas atendidas. |

### Consultas con subconsultas

| Método | URL | Descripción |
|---|---|---|
| GET | `/api/servicios/sobre-promedio/` | Servicios con precio mayor al promedio general (subconsulta escalar en WHERE). |
| GET | `/api/clientes/sin-citas/` | Clientes registrados que nunca han agendado una cita (subconsulta NOT EXISTS). |

---

## Requerimientos funcionales (R5)

Las funcionalidades principales del sistema, con el endpoint que las ejecuta y las tablas que modifican:

### 1. Agendamiento de citas

Un cliente (o la recepción en su nombre) reserva una cita con un barbero para un servicio, fecha y hora. Antes de guardar valida que el horario no esté ya tomado por otra cita activa del mismo barbero.

- **Endpoint:** `POST /api/citas/crear/`
- **Tablas que modifica:** `citas` (inserta la nueva cita; lee `barberos`, `servicios` y `clientes`).

### 2. Registro de ventas con control de inventario

Registra una venta de productos (cabecera + detalle) dentro de una transacción atómica, descontando la cantidad vendida del stock y respetando la restricción de stock no negativo.

- **Endpoint:** `POST /api/ventas/`
- **Tablas que modifica:** `ventas` (cabecera), `detalle_ventas` (ítems) y `productos` (descuento de stock).

### 3. Reposición de stock

El administrador registra el ingreso de unidades de un producto. La operación guarda la reposición y suma la cantidad al stock de forma atómica, bloqueando la fila del producto para evitar condiciones de carrera.

- **Endpoint:** `POST /api/reposiciones/`
- **Tablas que modifica:** `reposiciones` (inserta el registro) y `productos` (aumento de stock).

### 4. Gestión de empleados

El administrador crea cuentas de empleado (barbero o recepcionista) generando el usuario y su perfil en una sola transacción, o da de baja a un empleado eliminando su perfil y su usuario asociado.

- **Endpoints:** `POST /api/usuarios/empleado/` (alta) y `DELETE /api/empleados/<rol>/<empleado_id>/` (baja).
- **Tablas que modifica:** `usuarios` y, según el rol, `barberos` o `recepcionistas`.

### 5. Reportes financieros

Genera un reporte consolidado por mes y año: unidades vendidas e ingresos por producto, detalle de ventas del período y total de citas atendidas. Es de solo lectura (consulta vistas y agrega datos), por lo que no modifica tablas.

- **Endpoint:** `GET /api/reportes/general/`
- **Tablas / vistas que consulta:** `v_reporte_productos`, `v_ventas_detalladas`, `detalle_ventas` y `citas`. No modifica datos.

### Consultas con subconsultas

Dos endpoints de solo lectura que ejecutan consultas con subconsultas (tomadas de la sección 5 del script `Barber_shop.sql`):

- **Servicios por encima del promedio** — `GET /api/servicios/sobre-promedio/`. Subconsulta escalar en el `WHERE`: `precio > (SELECT AVG(precio) FROM servicios)`. Consulta la tabla `servicios`. No modifica datos.
- **Clientes sin citas** — `GET /api/clientes/sin-citas/`. Subconsulta correlacionada con `NOT EXISTS` sobre `citas`. Consulta las tablas `clientes` y `citas`. No modifica datos.

### Funcionalidad adicional: recuperación de contraseña

Flujo en dos pasos: el usuario solicita el enlace con su correo (se genera un token temporal válido una hora) y luego define una nueva contraseña con ese token.

- **Endpoints:** `POST /api/recuperar/` y `POST /api/restablecer/`.
- **Tablas que modifica:** `usuarios` (guarda y limpia `reset_token`, `reset_token_expira` y actualiza `contrasena`).
