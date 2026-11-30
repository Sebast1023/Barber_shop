from django.db import models

class Usuario(models.Model):
    id_usuario = models.AutoField(primary_key=True)
    correo = models.CharField(max_length=200, unique=True)
    contrasena = models.CharField(max_length=200)
    rol = models.CharField(max_length=80, default='CLIENTE')
    fecha_registro = models.DateField(auto_now_add=True)
    # Recuperación de contraseña: token temporal y su expiración.
    reset_token = models.CharField(max_length=100, null=True, blank=True)
    reset_token_expira = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'usuarios'

class Cliente(models.Model):
    id_cliente = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=20)
    cedula = models.CharField(max_length=20, unique=True)
    telefono = models.CharField(max_length=20)
    fecha_registro = models.DateField(auto_now_add=True)
    correo = models.CharField(max_length=200, unique=True)
    # Relación 1 a 1 con Usuario
    usuario = models.OneToOneField(Usuario, on_delete=models.SET_NULL, null=True, db_column='id_usuario')

    class Meta:
        db_table = 'clientes'

class Barbero(models.Model):
    id_barbero = models.AutoField(primary_key=True)
    cedula = models.CharField(max_length=20, unique=True)
    nombre = models.CharField(max_length=20)
    telefono = models.CharField(max_length=20)
    experiencia = models.CharField(max_length=50, null=True, blank=True)
    usuario = models.OneToOneField(Usuario, on_delete=models.CASCADE, db_column='id_usuario')

    class Meta:
        db_table = 'barberos'

class Recepcionista(models.Model):
    id_recepcionista = models.AutoField(primary_key=True)
    cedula = models.CharField(max_length=20, unique=True)
    nombre = models.CharField(max_length=20)
    telefono = models.CharField(max_length=20)
    usuario = models.OneToOneField(Usuario, on_delete=models.CASCADE, db_column='id_usuario')

    class Meta:
        db_table = 'recepcionistas'

class Administrador(models.Model):
    id_administrador = models.AutoField(primary_key=True)
    cedula = models.CharField(max_length=20, unique=True)
    nombre = models.CharField(max_length=20)
    usuario = models.OneToOneField(Usuario, on_delete=models.RESTRICT, db_column='id_usuario')

    class Meta:
        db_table = 'administradores'

class Servicio(models.Model):
    id_servicio = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=100, unique=True)
    descripcion = models.CharField(max_length=200, null=True, blank=True)
    precio = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        db_table = 'servicios'

class Producto(models.Model):
    id_producto = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=100, unique=True)
    descripcion = models.CharField(max_length=200, null=True, blank=True)
    stock = models.IntegerField(default=0)
    precio = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        db_table = 'productos'

class Venta(models.Model):
    METODOS_PAGO = [
        ('EFECTIVO', 'Efectivo'),
        ('TARJETA', 'Tarjeta'),
        ('TRANSFERENCIA', 'Transferencia'),
    ]
    MODALIDADES_ENTREGA = [
        ('ENVIO', 'Envío'),
        ('RECOGIDO', 'Recogido'),
    ]

    ESTADOS_ENTREGA = [
        ('PENDIENTE', 'Pendiente'),
        ('ENTREGADO', 'Entregado'),
    ]

    id_venta = models.AutoField(primary_key=True)
    fecha = models.DateField(auto_now_add=True)
    metodo_pago = models.CharField(max_length=200, choices=METODOS_PAGO)
    direccion_entrega = models.CharField(max_length=200, null=True, blank=True)
    modalidad_entrega = models.CharField(max_length=200, choices=MODALIDADES_ENTREGA)
    estado_entrega = models.CharField(max_length=30, choices=ESTADOS_ENTREGA, default='PENDIENTE')
    cliente = models.ForeignKey(Cliente, on_delete=models.RESTRICT, db_column='id_cliente')

    class Meta:
        db_table = 'ventas'

class DetalleVenta(models.Model):
    # La PK real de la tabla es compuesta (id_venta, id_producto). Django no
    # soporta PK compuestas, así que marcamos esta tabla como no gestionada
    # (la crea el SQL) e insertamos las filas con SQL crudo en la vista de
    # ventas para respetar la PK compuesta. Para lectura por el ORM usamos
    # 'producto' como primary_key nominal (no afecta a la BD real).
    venta = models.ForeignKey(Venta, on_delete=models.CASCADE, db_column='id_venta', related_name='detalles')
    producto = models.ForeignKey(Producto, on_delete=models.RESTRICT, db_column='id_producto', primary_key=True)
    cantidad = models.IntegerField()
    precio_unitario = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'detalle_ventas'
        unique_together = (('venta', 'producto'),)

class Reposicion(models.Model):
    id_reposicion = models.AutoField(primary_key=True)
    fecha = models.DateField(auto_now_add=True)
    cantidad = models.IntegerField()
    administrador = models.ForeignKey(Administrador, on_delete=models.RESTRICT, db_column='id_administrador')
    producto = models.ForeignKey(Producto, on_delete=models.RESTRICT, db_column='id_producto')

    class Meta:
        db_table = 'reposiciones'

class Cita(models.Model):
    ESTADOS = [
        ('PENDIENTE', 'Pendiente'),
        ('ATENDIDA', 'Atendida'),
        ('CANCELADA', 'Cancelada'),
        ('NO ASISTIO', 'No Asistió'),
    ]

    id_cita = models.AutoField(primary_key=True)
    estado = models.CharField(max_length=30, choices=ESTADOS, default='PENDIENTE')
    hora_inicio = models.IntegerField()
    fecha = models.DateField()
    
    # Claves foráneas (Django añade automáticamente el sufijo _id, por lo que usamos db_column para respetar tu SQL)
    cliente = models.ForeignKey(Cliente, on_delete=models.RESTRICT, db_column='id_cliente')
    barbero = models.ForeignKey(Barbero, on_delete=models.RESTRICT, db_column='id_barbero')
    servicio = models.ForeignKey(Servicio, on_delete=models.RESTRICT, db_column='id_servicio')
    # Recepcionista lo dejamos como entero simple o lo omites si el frontend de clientes no lo usa directamente
    id_recepcionista = models.IntegerField(null=True, blank=True)

    class Meta:
        db_table = 'citas'


# ==========================================
# VISTAS (modelos de solo lectura, managed = False)
# ==========================================

class VProductoDisponible(models.Model):
    """Mapea la vista v_productos_disponibles (productos con stock > 0)."""
    id_producto = models.IntegerField(primary_key=True)
    nombre = models.CharField(max_length=100)
    descripcion = models.CharField(max_length=200, null=True, blank=True)
    stock = models.IntegerField()
    precio = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'v_productos_disponibles'


class VClientePublico(models.Model):
    """Mapea la vista v_clientes_publico (datos públicos de clientes)."""
    id_cliente = models.IntegerField(primary_key=True)
    nombre = models.CharField(max_length=20)
    fecha_registro = models.DateField()

    class Meta:
        managed = False
        db_table = 'v_clientes_publico'


class VVentaDetallada(models.Model):
    """Mapea la vista v_ventas_detalladas (ventas con cliente y producto).

    La vista no tiene una sola columna PK; se usa id_venta como clave para
    Django, pero al ser solo lectura no afecta la integridad.
    """
    id_venta = models.IntegerField(primary_key=True)
    fecha = models.DateField()
    cliente = models.CharField(max_length=20)
    metodo_pago = models.CharField(max_length=200)
    modalidad_entrega = models.CharField(max_length=200)
    producto = models.CharField(max_length=100)
    cantidad = models.IntegerField()
    precio_unitario = models.DecimalField(max_digits=10, decimal_places=2)
    subtotal = models.DecimalField(max_digits=20, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'v_ventas_detalladas'


class VReporteProducto(models.Model):
    """Mapea la vista v_reporte_productos (stock, unidades vendidas e ingresos)."""
    id_producto = models.IntegerField(primary_key=True)
    producto = models.CharField(max_length=100)
    stock = models.IntegerField()
    precio = models.DecimalField(max_digits=10, decimal_places=2)
    unidades_vendidas = models.IntegerField()
    ingresos = models.DecimalField(max_digits=20, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'v_reporte_productos'