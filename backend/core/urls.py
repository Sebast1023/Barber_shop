"""
URL configuration for core project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path
from barberia import views

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/servicios/', views.listar_servicios, name='listar_servicios'),
    path('api/barberos/', views.listar_barberos, name='listar_barberos'),
    path('api/citas/crear/', views.crear_cita, name='crear_cita'),
    path('api/registro/', views.registro_cliente, name='registro_cliente'), 
    path('api/login/', views.login_general, name='login_general'),
    path('api/recuperar/', views.solicitar_recuperacion, name='solicitar_recuperacion'),
    path('api/restablecer/', views.restablecer_contrasena, name='restablecer_contrasena'),
    path('api/citas/cliente/<int:cliente_id>/', views.listar_citas_cliente, name='listar_citas_cliente'),
    path('api/citas/cancelar/<int:cita_id>/', views.cancelar_cita, name='cancelar_cita'),
    path('api/perfil/<int:cliente_id>/', views.obtener_perfil, name='obtener_perfil'),
    path('api/perfil/actualizar/<int:cliente_id>/', views.actualizar_perfil, name='actualizar_perfil'),
    path('api/citas/barbero/<int:barbero_id>/', views.listar_citas_barbero, name='listar_citas_barbero'),
    path('api/citas/completar/<int:cita_id>/', views.actualizar_estado_cita, name='completar_cita'),
    path('api/citas/ocupadas/', views.horas_ocupadas, name='horas_ocupadas'),
    path('api/citas/barbero/<int:barbero_id>/historial/', views.historial_barbero, name='historial_barbero'),

    # --- Recepción: agenda global y clientes presenciales ---
    path('api/citas/todas/', views.listar_todas_citas, name='listar_todas_citas'),
    path('api/clientes/publico/', views.listar_clientes_publico, name='listar_clientes_publico'),
    path('api/clientes/presencial/', views.registrar_cliente_presencial, name='registrar_cliente_presencial'),

    # --- Productos (catálogo + CRUD) ---
    path('api/productos/', views.listar_productos, name='listar_productos'),
    path('api/productos/crear/', views.crear_producto, name='crear_producto'),
    path('api/productos/<int:producto_id>/', views.editar_producto, name='editar_producto'),

    # --- Servicios (CRUD administración) ---
    path('api/servicios/crear/', views.crear_servicio, name='crear_servicio'),
    path('api/servicios/<int:servicio_id>/', views.editar_servicio, name='editar_servicio'),
    path('api/servicios/<int:servicio_id>/eliminar/', views.eliminar_servicio, name='eliminar_servicio'),

    # --- Reposiciones ---
    path('api/reposiciones/', views.crear_reposicion, name='crear_reposicion'),

    # --- Empleados (usuario + perfil atómico) ---
    path('api/usuarios/empleado/', views.crear_empleado, name='crear_empleado'),
    path('api/empleados/', views.listar_empleados, name='listar_empleados'),
    path('api/empleados/<str:rol>/<int:empleado_id>/', views.eliminar_empleado, name='eliminar_empleado'),

    # --- Ventas ---
    path('api/ventas/', views.crear_venta, name='crear_venta'),
    path('api/ventas/cliente/<int:cliente_id>/', views.historial_ventas_cliente, name='historial_ventas_cliente'),
    path('api/ventas/recogido/', views.listar_pedidos_recogido, name='listar_pedidos_recogido'),
    path('api/ventas/<int:venta_id>/entregar/', views.marcar_pedido_entregado, name='marcar_pedido_entregado'),

    # --- Reportes ---
    path('api/reportes/general/', views.reporte_general, name='reporte_general'),
]
