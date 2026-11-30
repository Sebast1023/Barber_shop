"""Vistas de la API REST de la barbería.

Cada función decorada con `@api_view` es un endpoint. Agrupan la lógica por
área: autenticación, citas, perfiles, recepción, productos, servicios,
reposiciones, ventas, empleados, reportes y recuperación de contraseña.

Las operaciones que tocan varias tablas (ventas, reposiciones, alta/baja de
empleados) se envuelven en `transaction.atomic()` para que queden
consistentes: o se guardan todos los cambios o ninguno. Donde hay riesgo de
condiciones de carrera sobre el stock se usa `select_for_update()` para
bloquear la fila del producto.
"""
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .serializers import (
    ServicioSerializer, BarberoSerializer, CitaSerializer,
    ProductoSerializer, VProductoDisponibleSerializer,
    VClientePublicoSerializer, VVentaDetalladaSerializer,
    VReporteProductoSerializer,
)
from rest_framework import status
from django.db import transaction, connection
from django.db.models import F, Sum
from django.core.mail import send_mail
from django.conf import settings
from .models import (
    Usuario, Cliente, Barbero, Cita, Servicio, Recepcionista,
    Administrador, Producto, Venta, DetalleVenta, Reposicion,
    VProductoDisponible, VClientePublico, VVentaDetallada, VReporteProducto,
)
from django.utils import timezone
from datetime import date, timedelta
import secrets

@api_view(['GET'])
def listar_servicios(request):
    """Devuelve el catálogo completo de servicios."""
    servicios = Servicio.objects.all()
    serializer = ServicioSerializer(servicios, many=True)
    return Response(serializer.data)

@api_view(['GET'])
def listar_barberos(request):
    """Devuelve la lista completa de barberos."""
    barberos = Barbero.objects.all()
    serializer = BarberoSerializer(barberos, many=True)
    return Response(serializer.data)

@api_view(['POST'])
def crear_cita(request):
    """Agenda una cita validando que el horario del barbero esté libre.

    Rechaza la reserva si ya existe una cita activa (no cancelada) para ese
    barbero en la misma fecha y hora. Sirve tanto para el cliente web como
    para recepción (que puede enviar `id_recepcionista`).
    """
    barbero_id = request.data.get('barbero')
    fecha = request.data.get('fecha')
    hora_inicio = request.data.get('hora_inicio')

    # Validar que el horario no esté ya tomado por otra cita activa
    if barbero_id and fecha and hora_inicio is not None:
        ya_ocupada = Cita.objects.filter(
            barbero_id=barbero_id,
            fecha=fecha,
            hora_inicio=hora_inicio
        ).exclude(estado='CANCELADA').exists()

        if ya_ocupada:
            return Response(
                {"error": "Ese horario ya fue reservado para este barbero. Por favor elige otro."},
                status=status.HTTP_400_BAD_REQUEST
            )

    # Si la cita se crea desde recepción, viene id_recepcionista.
    # El CitaSerializer acepta el campo id_recepcionista (entero opcional) directamente.
    serializer = CitaSerializer(data=request.data)
    if serializer.is_valid():
        serializer.save()
        return Response({"mensaje": "Cita agendada exitosamente"}, status=status.HTTP_201_CREATED)
    
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
def horas_ocupadas(request):
    """Lista las horas ya reservadas de un barbero en una fecha.

    Recibe `barbero_id` y `fecha` por querystring y devuelve la lista de
    horas de inicio ocupadas (ignorando las citas canceladas), que el
    frontend usa para deshabilitar esos horarios.
    """
    barbero_id = request.GET.get('barbero_id')
    fecha = request.GET.get('fecha')

    if not barbero_id or not fecha:
        return Response([], status=status.HTTP_200_OK)

    citas = Cita.objects.filter(
        barbero_id=barbero_id,
        fecha=fecha
    ).exclude(estado='CANCELADA')

    ocupadas = list(citas.values_list('hora_inicio', flat=True))
    return Response(ocupadas, status=status.HTTP_200_OK)

@api_view(['POST'])
def registro_cliente(request):
    """Registra un cliente nuevo con cuenta web.

    Crea el usuario y el cliente en una transacción atómica y luego intenta
    enviar un correo de bienvenida. Si el correo falla, el registro no se
    revierte: solo se deja constancia del error en consola.
    """
    data = request.data
    try:
        # 1. Guardar en la Base de Datos (Si algo falla aquí, no se guarda nada)
        with transaction.atomic():
            nuevo_usuario = Usuario.objects.create(
                correo=data['correo'],
                contrasena=data['contrasena'],
                rol='CLIENTE'
            )
            
            nuevo_cliente = Cliente.objects.create(
                nombre=data['nombre'],
                cedula=data['cedula'],
                telefono=data['telefono'],
                correo=data['correo'],
                usuario=nuevo_usuario
            )

        # 2. Intentar enviar el correo por separado
        # 2. Intentar enviar el correo por separado
        try:
            send_mail(
                subject='¡Bienvenido a BarberShop The Gentleman\'s!',
                message=f'Hola {nuevo_cliente.nombre},\n\nTu cuenta ha sido creada con éxito. Ya puedes iniciar sesión y agendar tus citas.',
                from_email=settings.DEFAULT_FROM_EMAIL,  
                recipient_list=[nuevo_cliente.correo],
                fail_silently=False,
            )
        except Exception as error_correo:
            # Si el correo falla, lo imprimimos en la terminal para depurar, pero no rompemos el proceso
            print(f"La cuenta se creó, pero el correo falló: {error_correo}")
        
        # 3. Responder éxito al frontend siempre que la BD haya guardado bien
        return Response({"mensaje": "Registro exitoso"}, status=status.HTTP_201_CREATED)
        
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
def login_general(request):
    """Autentica a cualquier rol y devuelve sus datos de perfil.

    Verifica correo y contraseña contra la tabla `usuarios` y, según el rol,
    busca el perfil correspondiente (cliente, barbero, recepcionista, admin o
    analista) para devolver su id y nombre. El frontend usa el rol para
    redirigir al panel adecuado.
    """
    data = request.data
    try:
        # Buscamos al usuario sea quien sea
        usuario = Usuario.objects.get(correo=data['correo'], contrasena=data['contrasena'])
        
        # Si es un CLIENTE, buscamos sus datos en la tabla clientes
        if usuario.rol == 'CLIENTE':
            cliente = Cliente.objects.get(usuario=usuario)
            return Response({
                "rol": "CLIENTE",
                "id": cliente.pk,
                "nombre": cliente.nombre
            }, status=status.HTTP_200_OK)
            
        # Si es un BARBERO, buscamos sus datos en la tabla barberos
        elif usuario.rol == 'BARBERO':
            barbero = Barbero.objects.get(usuario=usuario)
            return Response({
                "rol": "BARBERO",
                "id": barbero.pk,
                "nombre": barbero.nombre
            }, status=status.HTTP_200_OK)

        # Si es un RECEPCIONISTA, buscamos sus datos en la tabla recepcionistas
        elif usuario.rol == 'RECEPCIONISTA':
            recepcionista = Recepcionista.objects.get(usuario=usuario)
            return Response({
                "rol": "RECEPCIONISTA",
                "id": recepcionista.pk,
                "nombre": recepcionista.nombre
            }, status=status.HTTP_200_OK)

        # Si es ADMIN / ADMINISTRADOR, buscamos sus datos en la tabla administradores
        elif usuario.rol in ('ADMIN', 'ADMINISTRADOR'):
            administrador = Administrador.objects.get(usuario=usuario)
            return Response({
                "rol": "ADMIN",
                "id": administrador.pk,
                "nombre": administrador.nombre
            }, status=status.HTTP_200_OK)

        # Si es ANALISTA, lo autenticamos para el acceso a reportes.
        # No tiene tabla de perfil propia, así que devolvemos datos del usuario.
        elif usuario.rol == 'ANALISTA':
            return Response({
                "rol": "ANALISTA",
                "id": usuario.pk,
                "nombre": usuario.correo
            }, status=status.HTTP_200_OK)

        else:
            return Response({"error": "Rol de usuario no válido."}, status=status.HTTP_403_FORBIDDEN)

    except Usuario.DoesNotExist:
        return Response({"error": "Correo o contraseña incorrectos."}, status=status.HTTP_401_UNAUTHORIZED)
    except Cliente.DoesNotExist:
        return Response({"error": "No se encontró el perfil de cliente asociado."}, status=status.HTTP_404_NOT_FOUND)
    except Barbero.DoesNotExist:
        return Response({"error": "No se encontró el perfil de barbero asociado."}, status=status.HTTP_404_NOT_FOUND)
    except Recepcionista.DoesNotExist:
        return Response({"error": "No se encontró el perfil de recepcionista asociado."}, status=status.HTTP_404_NOT_FOUND)
    except Administrador.DoesNotExist:
        return Response({"error": "No se encontró el perfil de administrador asociado."}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
def listar_citas_cliente(request, cliente_id):
    """Lista todas las citas de un cliente, de la más reciente a la más antigua."""
    try:
        # Filtramos las citas del cliente y las ordenamos por fecha (las más recientes primero)
        citas = Cita.objects.filter(cliente_id=cliente_id).order_by('-fecha', '-hora_inicio')
        
        datos_citas = []
        for cita in citas:
            datos_citas.append({
                "id_cita": cita.pk, # .pk obtiene el ID sin importar cómo se llame la columna
                "fecha": cita.fecha,
                "hora_inicio": f"{cita.hora_inicio}:00", # Formateamos la hora visualmente
                "estado": cita.estado,
                "servicio": cita.servicio.nombre,
                "barbero": cita.barbero.nombre,
                "precio": cita.servicio.precio
            })
            
        return Response(datos_citas, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

@api_view(['PATCH'])
def cancelar_cita(request, cita_id):
    """Cancela una cita, solo si está en estado PENDIENTE."""
    try:
        cita = Cita.objects.get(pk=cita_id)
        
        # Validamos que solo se puedan cancelar citas que estén pendientes
        if cita.estado == 'PENDIENTE':
            cita.estado = 'CANCELADA'
            cita.save()
            return Response({"mensaje": "Cita cancelada con éxito"}, status=status.HTTP_200_OK)
        else:
            return Response({"error": f"No se puede cancelar una cita en estado {cita.estado}"}, status=status.HTTP_400_BAD_REQUEST)
            
    except Cita.DoesNotExist:
        return Response({"error": "La cita no existe."}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)



@api_view(['GET'])
def obtener_perfil(request, cliente_id):
    """Devuelve los datos de un cliente junto con su próxima cita pendiente."""
    try:
        cliente = Cliente.objects.get(pk=cliente_id)
        
        # Buscamos la próxima cita pendiente (la más cercana en fecha)
        cita_proxima = Cita.objects.filter(cliente_id=cliente_id, estado='PENDIENTE').order_by('fecha', 'hora_inicio').first()
        
        datos_cita = None
        if cita_proxima:
            datos_cita = {
                "fecha": cita_proxima.fecha,
                "hora": f"{cita_proxima.hora_inicio}:00",
                "servicio": cita_proxima.servicio.nombre,
                "barbero": cita_proxima.barbero.nombre
            }

        return Response({
            "nombre": cliente.nombre,
            "correo": cliente.correo,
            "telefono": cliente.telefono,
            "cedula": cliente.cedula,
            "proxima_cita": datos_cita
        }, status=status.HTTP_200_OK)
        
    except Cliente.DoesNotExist:
        return Response({"error": "Cliente no encontrado"}, status=status.HTTP_404_NOT_FOUND)

@api_view(['PATCH'])
def actualizar_perfil(request, cliente_id):
    """Actualiza el teléfono de un cliente (único campo editable desde el perfil)."""
    try:
        cliente = Cliente.objects.get(pk=cliente_id)
        
        # Leemos el nuevo teléfono desde el frontend
        nuevo_telefono = request.data.get('telefono')
        
        if nuevo_telefono:
            cliente.telefono = nuevo_telefono
            cliente.save()
            return Response({"mensaje": "Teléfono actualizado exitosamente"}, status=status.HTTP_200_OK)
        else:
            return Response({"error": "No se envió un teléfono válido."}, status=status.HTTP_400_BAD_REQUEST)
            
    except Cliente.DoesNotExist:
        return Response({"error": "Cliente no encontrado"}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

from .models import Barbero, Usuario 

@api_view(['GET'])
def listar_citas_barbero(request, barbero_id):
    """Lista las citas PENDIENTES asignadas a un barbero (su agenda del día)."""
    try:
        # Filtramos solo las citas que están PENDIENTES y asignadas a este barbero
        citas = Cita.objects.filter(barbero_id=barbero_id, estado='PENDIENTE').order_by('fecha', 'hora_inicio')
        
        datos_citas = []
        for cita in citas:
            datos_citas.append({
                "id_cita": cita.pk,
                "fecha": cita.fecha,
                "hora_inicio": f"{cita.hora_inicio}:00",
                "cliente": cita.cliente.nombre,
                "servicio": cita.servicio.nombre,
                "precio": cita.servicio.precio
            })
            
        return Response(datos_citas, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

@api_view(['PATCH'])
def actualizar_estado_cita(request, cita_id):
    """Cierra una cita marcándola como ATENDIDA o NO ASISTIO.

    Solo permite esos dos estados finales y únicamente si la cita estaba
    PENDIENTE. Lo usa el barbero al terminar de atender.
    """
    try:
        cita = Cita.objects.get(pk=cita_id)
        nuevo_estado = request.data.get('estado', 'ATENDIDA')

        if nuevo_estado not in ['ATENDIDA', 'NO ASISTIO']:
            return Response({"error": "Estado no permitido."}, status=status.HTTP_400_BAD_REQUEST)

        if cita.estado == 'PENDIENTE':
            cita.estado = nuevo_estado
            cita.save()
            return Response({"mensaje": f"Cita marcada como {nuevo_estado}"}, status=status.HTTP_200_OK)
        else:
            return Response({"error": "Solo se pueden actualizar citas pendientes."}, status=status.HTTP_400_BAD_REQUEST)
    except Cita.DoesNotExist:
        return Response({"error": "La cita no existe."}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        print(f"ERROR REAL AL ACTUALIZAR CITA: {e}")
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

from datetime import date

@api_view(['GET'])
def historial_barbero(request, barbero_id):
    """Historial mensual de un barbero con un resumen de desempeño.

    Filtra por mes y año (por defecto el mes actual) las citas ya cerradas
    (ATENDIDA o NO ASISTIO) y calcula el total de ingresos, cuántas atendió y
    cuántas fueron ausencias.
    """
    hoy = date.today()
    try:
        mes = int(request.GET.get('mes', hoy.month))
        anio = int(request.GET.get('anio', hoy.year))

        citas = Cita.objects.filter(
            barbero_id=barbero_id,
            fecha__year=anio,
            fecha__month=mes,
            estado__in=['ATENDIDA', 'NO ASISTIO']
        ).select_related('cliente', 'servicio').order_by('-fecha', '-hora_inicio')

        total_ingresos = 0
        total_atendidas = 0
        total_no_asistio = 0
        lista_citas = []

        for cita in citas:
            precio = int(cita.servicio.precio)
            if cita.estado == 'ATENDIDA':
                total_ingresos += precio
                total_atendidas += 1
            elif cita.estado == 'NO ASISTIO':
                total_no_asistio += 1

            lista_citas.append({
                "id_cita": cita.pk,
                "fecha": cita.fecha,
                "hora_inicio": f"{cita.hora_inicio}:00",
                "cliente": cita.cliente.nombre,
                "servicio": cita.servicio.nombre,
                "precio": precio,
                "estado": cita.estado
            })

        return Response({
            "mes": mes,
            "anio": anio,
            "resumen": {
                "total_ingresos": total_ingresos,
                "atendidas": total_atendidas,
                "no_asistio": total_no_asistio
            },
            "citas": lista_citas
        }, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# API DE RECEPCIÓN: AGENDA GLOBAL Y CLIENTES PRESENCIALES
# ==========================================================

@api_view(['GET'])
def listar_todas_citas(request):
    """
    Tablero general del día para recepción.
    Filtros opcionales por querystring: ?fecha=YYYY-MM-DD & barbero_id=<id>
    """
    try:
        citas = Cita.objects.select_related('cliente', 'barbero', 'servicio')

        fecha = request.GET.get('fecha')
        barbero_id = request.GET.get('barbero_id')

        if fecha:
            citas = citas.filter(fecha=fecha)
        if barbero_id:
            citas = citas.filter(barbero_id=barbero_id)

        citas = citas.order_by('fecha', 'hora_inicio')

        datos = []
        for cita in citas:
            datos.append({
                "id_cita": cita.pk,
                "fecha": cita.fecha,
                "hora_inicio": f"{cita.hora_inicio}:00",
                "estado": cita.estado,
                "cliente": cita.cliente.nombre,
                "barbero": cita.barbero.nombre,
                "barbero_id": cita.barbero_id,
                "servicio": cita.servicio.nombre,
                "precio": cita.servicio.precio,
            })

        return Response(datos, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
def listar_clientes_publico(request):
    """
    Lista de clientes para autocompletar en el mostrador (vista v_clientes_publico).
    Filtro opcional: ?q=<texto> para buscar por nombre.
    """
    try:
        clientes = VClientePublico.objects.all().order_by('nombre')
        q = request.GET.get('q')
        if q:
            clientes = clientes.filter(nombre__icontains=q)

        serializer = VClientePublicoSerializer(clientes, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
def registrar_cliente_presencial(request):
    """
    Registra un cliente nuevo desde recepción, sin cuenta web (id_usuario = NULL).
    """
    data = request.data
    try:
        with transaction.atomic():
            cliente = Cliente.objects.create(
                nombre=data['nombre'],
                cedula=data['cedula'],
                telefono=data['telefono'],
                correo=data['correo'],
                usuario=None,
            )
        return Response({
            "mensaje": "Cliente presencial registrado",
            "id_cliente": cliente.pk,
            "nombre": cliente.nombre,
        }, status=status.HTTP_201_CREATED)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# API DE PRODUCTOS
# ==========================================================

@api_view(['GET'])
def listar_productos(request):
    """
    Catálogo de productos.
    - Por defecto devuelve disponibles (stock > 0) desde v_productos_disponibles.
    - Con ?todos=1 devuelve el listado completo (incluye agotados) para el administrador.
    """
    try:
        if request.GET.get('todos') in ('1', 'true', 'True'):
            productos = Producto.objects.all().order_by('nombre')
            serializer = ProductoSerializer(productos, many=True)
        else:
            productos = VProductoDisponible.objects.all().order_by('nombre')
            serializer = VProductoDisponibleSerializer(productos, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
def crear_producto(request):
    """CRUD de productos: crear."""
    serializer = ProductoSerializer(data=request.data)
    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['PATCH', 'PUT'])
def editar_producto(request, producto_id):
    """CRUD de productos: editar precio y descripción (y otros campos)."""
    try:
        producto = Producto.objects.get(pk=producto_id)
    except Producto.DoesNotExist:
        return Response({"error": "Producto no encontrado"}, status=status.HTTP_404_NOT_FOUND)

    serializer = ProductoSerializer(producto, data=request.data, partial=True)
    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# CRUD DE SERVICIOS (Administración)
# ==========================================================

@api_view(['POST'])
def crear_servicio(request):
    serializer = ServicioSerializer(data=request.data)
    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['PATCH', 'PUT'])
def editar_servicio(request, servicio_id):
    try:
        servicio = Servicio.objects.get(pk=servicio_id)
    except Servicio.DoesNotExist:
        return Response({"error": "Servicio no encontrado"}, status=status.HTTP_404_NOT_FOUND)

    serializer = ServicioSerializer(servicio, data=request.data, partial=True)
    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['DELETE'])
def eliminar_servicio(request, servicio_id):
    try:
        servicio = Servicio.objects.get(pk=servicio_id)
        servicio.delete()
        return Response({"mensaje": "Servicio eliminado"}, status=status.HTTP_200_OK)
    except Servicio.DoesNotExist:
        return Response({"error": "Servicio no encontrado"}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# API DE REPOSICIONES
# ==========================================================

@api_view(['POST'])
def crear_reposicion(request):
    """
    Registra un ingreso en reposiciones y suma la cantidad a productos.stock
    de forma atómica.
    Espera: id_administrador, id_producto, cantidad
    """
    data = request.data
    try:
        id_administrador = data['id_administrador']
        id_producto = data['id_producto']
        cantidad = int(data['cantidad'])

        if cantidad <= 0:
            return Response({"error": "La cantidad debe ser mayor a 0."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            # Bloqueamos la fila del producto para evitar condiciones de carrera
            producto = Producto.objects.select_for_update().get(pk=id_producto)
            administrador = Administrador.objects.get(pk=id_administrador)

            reposicion = Reposicion.objects.create(
                cantidad=cantidad,
                administrador=administrador,
                producto=producto,
            )

            # Sumamos al stock de forma atómica
            producto.stock = F('stock') + cantidad
            producto.save()
            producto.refresh_from_db()

        return Response({
            "mensaje": "Reposición registrada",
            "id_reposicion": reposicion.pk,
            "nuevo_stock": producto.stock,
        }, status=status.HTTP_201_CREATED)

    except Producto.DoesNotExist:
        return Response({"error": "Producto no encontrado"}, status=status.HTTP_404_NOT_FOUND)
    except Administrador.DoesNotExist:
        return Response({"error": "Administrador no encontrado"}, status=status.HTTP_404_NOT_FOUND)
    except (KeyError, ValueError):
        return Response({"error": "Datos incompletos o inválidos."}, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# CREAR CUENTA DE EMPLEADO (usuario + perfil) ATÓMICO
# ==========================================================

@api_view(['POST'])
def crear_empleado(request):
    """
    Crea una cuenta en usuarios + el perfil correspondiente (barberos o
    recepcionistas) en una sola transacción.
    Espera: correo, contrasena, rol ('BARBERO'|'RECEPCIONISTA'),
            nombre, cedula, telefono, [experiencia para barbero]
    """
    data = request.data
    try:
        rol = (data.get('rol') or '').upper()
        if rol not in ('BARBERO', 'RECEPCIONISTA'):
            return Response({"error": "Rol inválido. Use BARBERO o RECEPCIONISTA."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            usuario = Usuario.objects.create(
                correo=data['correo'],
                contrasena=data['contrasena'],
                rol=rol,
            )

            if rol == 'BARBERO':
                perfil = Barbero.objects.create(
                    cedula=data['cedula'],
                    nombre=data['nombre'],
                    telefono=data['telefono'],
                    experiencia=data.get('experiencia'),
                    usuario=usuario,
                )
            else:  # RECEPCIONISTA
                perfil = Recepcionista.objects.create(
                    cedula=data['cedula'],
                    nombre=data['nombre'],
                    telefono=data['telefono'],
                    usuario=usuario,
                )

        return Response({
            "mensaje": f"Empleado {rol} creado",
            "id_usuario": usuario.pk,
            "id_perfil": perfil.pk,
        }, status=status.HTTP_201_CREATED)

    except KeyError as k:
        return Response({"error": f"Falta el campo {str(k)}"}, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# REGISTRO ATÓMICO DE VENTAS
# ==========================================================

@api_view(['POST'])
def crear_venta(request):
    """
    Crea la cabecera en ventas y los ítems en detalle_ventas dentro de una
    transacción atómica, descontando cantidad de productos.stock
    (respetando CHECK stock >= 0).

    Espera:
    {
      "id_cliente": int,
      "metodo_pago": "EFECTIVO|TARJETA|TRANSFERENCIA",
      "modalidad_entrega": "RECOGIDO|ENVIO",
      "direccion_entrega": str|null,
      "items": [ { "id_producto": int, "cantidad": int }, ... ]
    }
    """
    data = request.data
    try:
        id_cliente = data['id_cliente']
        metodo_pago = data['metodo_pago']
        modalidad_entrega = data['modalidad_entrega']
        direccion_entrega = data.get('direccion_entrega')
        items = data.get('items', [])
        # Estado de entrega: una venta de caja (recepción) se entrega en el acto,
        # una compra online del cliente queda PENDIENTE hasta que la recoja.
        estado_entrega = (data.get('estado_entrega') or 'PENDIENTE').upper()
        if estado_entrega not in ('PENDIENTE', 'ENTREGADO'):
            estado_entrega = 'PENDIENTE'

        if not items:
            return Response({"error": "La venta no tiene productos."}, status=status.HTTP_400_BAD_REQUEST)

        if modalidad_entrega == 'ENVIO' and not direccion_entrega:
            return Response({"error": "La dirección de entrega es obligatoria para envíos."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            cliente = Cliente.objects.get(pk=id_cliente)

            venta = Venta.objects.create(
                metodo_pago=metodo_pago,
                modalidad_entrega=modalidad_entrega,
                direccion_entrega=direccion_entrega,
                estado_entrega=estado_entrega,
                cliente=cliente,
            )

            total = 0
            for item in items:
                id_producto = item['id_producto']
                cantidad = int(item['cantidad'])

                if cantidad <= 0:
                    raise ValueError("La cantidad de cada producto debe ser mayor a 0.")

                producto = Producto.objects.select_for_update().get(pk=id_producto)

                if producto.stock < cantidad:
                    raise ValueError(f"Stock insuficiente para '{producto.nombre}' (disponible: {producto.stock}).")

                precio_unitario = producto.precio

                # La tabla detalle_ventas tiene PK compuesta (id_venta, id_producto),
                # que el ORM no soporta; insertamos la fila con SQL crudo.
                with connection.cursor() as cursor:
                    cursor.execute(
                        "INSERT INTO detalle_ventas (id_venta, id_producto, cantidad, precio_unitario) "
                        "VALUES (%s, %s, %s, %s)",
                        [venta.pk, producto.pk, cantidad, precio_unitario],
                    )

                # Descuento atómico respetando el CHECK (stock >= 0)
                producto.stock = F('stock') - cantidad
                producto.save()

                total += float(precio_unitario) * cantidad

        return Response({
            "mensaje": "Venta registrada",
            "id_venta": venta.pk,
            "total": total,
        }, status=status.HTTP_201_CREATED)

    except Cliente.DoesNotExist:
        return Response({"error": "Cliente no encontrado"}, status=status.HTTP_404_NOT_FOUND)
    except Producto.DoesNotExist:
        return Response({"error": "Uno de los productos no existe."}, status=status.HTTP_404_NOT_FOUND)
    except (KeyError, ValueError) as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
def historial_ventas_cliente(request, cliente_id):
    """Historial de compras del cliente desde v_ventas_detalladas.

    La vista no incluye el estado de entrega, así que lo añadimos a cada
    línea consultándolo desde la tabla 'ventas'.
    """
    try:
        ids_ventas = list(
            Venta.objects.filter(cliente_id=cliente_id).values_list('id_venta', flat=True)
        )

        # Mapa id_venta -> estado_entrega para no repetir consultas
        estados = {
            v['id_venta']: v['estado_entrega']
            for v in Venta.objects.filter(id_venta__in=ids_ventas).values('id_venta', 'estado_entrega')
        }

        ventas = VVentaDetallada.objects.filter(
            id_venta__in=ids_ventas
        ).order_by('-fecha', 'id_venta')

        datos = VVentaDetalladaSerializer(ventas, many=True).data
        for fila in datos:
            fila['estado_entrega'] = estados.get(fila['id_venta'], 'PENDIENTE')

        return Response(datos, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# REPORTES FINANCIEROS (Administración / Analista)
# ==========================================================

@api_view(['GET'])
def reporte_general(request):
    """
    Reporte consolidado:
    - v_reporte_productos: stock, unidades vendidas e ingresos por producto.
    - v_ventas_detalladas: detalle de ventas (filtrable por mes/año).
    - total de citas en estado 'ATENDIDA' filtrado por mes/año.

    Filtros opcionales: ?mes=<1-12> & anio=<YYYY> (por defecto el mes actual).
    """
    hoy = date.today()
    try:
        mes = int(request.GET.get('mes', hoy.month))
        anio = int(request.GET.get('anio', hoy.year))

        # Reporte de productos (acumulado global de la vista)
        reporte_productos = VReporteProducto.objects.all().order_by('producto')

        # Ventas detalladas del mes/año seleccionado
        ventas_detalladas = VVentaDetallada.objects.filter(
            fecha__year=anio, fecha__month=mes
        ).order_by('-fecha', 'id_venta')

        # Total de citas ATENDIDA del mes/año
        total_atendidas = Cita.objects.filter(
            estado='ATENDIDA', fecha__year=anio, fecha__month=mes
        ).count()

        # Ingresos totales por ventas del mes/año
        ingresos_ventas = DetalleVenta.objects.filter(
            venta__fecha__year=anio, venta__fecha__month=mes
        ).aggregate(total=Sum(F('cantidad') * F('precio_unitario')))['total'] or 0

        return Response({
            "mes": mes,
            "anio": anio,
            "total_citas_atendidas": total_atendidas,
            "ingresos_ventas": float(ingresos_ventas),
            "reporte_productos": VReporteProductoSerializer(reporte_productos, many=True).data,
            "ventas_detalladas": VVentaDetalladaSerializer(ventas_detalladas, many=True).data,
        }, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# GESTIÓN DE EMPLEADOS: LISTAR Y DAR DE BAJA
# ==========================================================

@api_view(['GET'])
def listar_empleados(request):
    """
    Lista barberos y recepcionistas actuales para el panel de administración.
    """
    try:
        barberos = [
            {
                "id": b.id_barbero,
                "rol": "BARBERO",
                "nombre": b.nombre,
                "cedula": b.cedula,
                "telefono": b.telefono,
                "experiencia": b.experiencia,
                "correo": b.usuario.correo if b.usuario_id else None,
                "id_usuario": b.usuario_id,
            }
            for b in Barbero.objects.select_related('usuario').order_by('nombre')
        ]

        recepcionistas = [
            {
                "id": r.id_recepcionista,
                "rol": "RECEPCIONISTA",
                "nombre": r.nombre,
                "cedula": r.cedula,
                "telefono": r.telefono,
                "experiencia": None,
                "correo": r.usuario.correo if r.usuario_id else None,
                "id_usuario": r.usuario_id,
            }
            for r in Recepcionista.objects.select_related('usuario').order_by('nombre')
        ]

        return Response({
            "barberos": barberos,
            "recepcionistas": recepcionistas,
        }, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['DELETE'])
def eliminar_empleado(request, rol, empleado_id):
    """
    Da de baja a un empleado (barbero o recepcionista) y su usuario asociado,
    en una sola transacción.
    rol: 'barbero' | 'recepcionista'
    """
    rol = (rol or '').lower()
    try:
        with transaction.atomic():
            if rol == 'barbero':
                empleado = Barbero.objects.select_related('usuario').get(pk=empleado_id)
            elif rol == 'recepcionista':
                empleado = Recepcionista.objects.select_related('usuario').get(pk=empleado_id)
            else:
                return Response({"error": "Rol inválido. Use 'barbero' o 'recepcionista'."},
                                status=status.HTTP_400_BAD_REQUEST)

            usuario = empleado.usuario
            # Al borrar el usuario, la FK ON DELETE CASCADE elimina el perfil;
            # borramos explícitamente el perfil primero por seguridad.
            empleado.delete()
            if usuario:
                usuario.delete()

        return Response({"mensaje": f"{rol.capitalize()} eliminado."}, status=status.HTTP_200_OK)

    except Barbero.DoesNotExist:
        return Response({"error": "Barbero no encontrado."}, status=status.HTTP_404_NOT_FOUND)
    except Recepcionista.DoesNotExist:
        return Response({"error": "Recepcionista no encontrado."}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        # Si el empleado tiene citas asociadas (RESTRICT), lo informamos con claridad.
        return Response(
            {"error": "No se puede eliminar: el empleado tiene registros asociados (ej. citas). Detalle: " + str(e)},
            status=status.HTTP_400_BAD_REQUEST
        )


# ==========================================================
# ENTREGA DE PEDIDOS EN TIENDA (RECOGIDO) — RECEPCIÓN
# ==========================================================

@api_view(['GET'])
def listar_pedidos_recogido(request):
    """
    Lista los pedidos con modalidad RECOGIDO para el recepcionista.
    Por defecto muestra los PENDIENTES; con ?estado=ENTREGADO o ?estado=TODOS
    se pueden ver los demás.
    """
    try:
        estado = (request.GET.get('estado') or 'PENDIENTE').upper()

        ventas = Venta.objects.select_related('cliente').filter(modalidad_entrega='RECOGIDO')
        if estado != 'TODOS':
            ventas = ventas.filter(estado_entrega=estado)

        ventas = ventas.order_by('estado_entrega', '-id_venta')

        datos = []
        for v in ventas:
            # Traemos los ítems de la venta con SQL crudo (PK compuesta)
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT p.nombre, dv.cantidad, dv.precio_unitario "
                    "FROM detalle_ventas dv JOIN productos p ON p.id_producto = dv.id_producto "
                    "WHERE dv.id_venta = %s",
                    [v.pk],
                )
                filas = cursor.fetchall()

            items = []
            total = 0
            for nombre, cantidad, precio_unitario in filas:
                subtotal = float(precio_unitario) * cantidad
                total += subtotal
                items.append({
                    "producto": nombre,
                    "cantidad": cantidad,
                    "precio_unitario": float(precio_unitario),
                    "subtotal": subtotal,
                })

            datos.append({
                "id_venta": v.pk,
                "fecha": v.fecha,
                "cliente": v.cliente.nombre,
                "metodo_pago": v.metodo_pago,
                "estado_entrega": v.estado_entrega,
                "total": total,
                "items": items,
            })

        return Response(datos, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['PATCH'])
def marcar_pedido_entregado(request, venta_id):
    """
    Marca un pedido RECOGIDO como ENTREGADO (lo hace el recepcionista cuando
    el cliente pasa a recoger el producto en la barbería).
    """
    try:
        venta = Venta.objects.get(pk=venta_id)

        if venta.modalidad_entrega != 'RECOGIDO':
            return Response({"error": "Solo los pedidos de tipo RECOGIDO se entregan en tienda."},
                            status=status.HTTP_400_BAD_REQUEST)

        if venta.estado_entrega == 'ENTREGADO':
            return Response({"error": "Este pedido ya fue entregado."},
                            status=status.HTTP_400_BAD_REQUEST)

        venta.estado_entrega = 'ENTREGADO'
        venta.save()

        return Response({"mensaje": f"Pedido #{venta.pk} marcado como entregado."},
                        status=status.HTTP_200_OK)

    except Venta.DoesNotExist:
        return Response({"error": "Pedido no encontrado."}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================================
# RECUPERACIÓN DE CONTRASEÑA
# ==========================================================

@api_view(['POST'])
def solicitar_recuperacion(request):
    """
    Paso 1: el usuario ingresa su correo. Si existe, generamos un token
    temporal (válido 1 hora) y le enviamos por correo un enlace para
    restablecer la contraseña.

    Por seguridad, la respuesta es la misma exista o no el correo, para no
    revelar qué correos están registrados.
    """
    correo = (request.data.get('correo') or '').strip()
    mensaje_generico = {
        "mensaje": "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña."
    }

    if not correo:
        return Response({"error": "Debes indicar un correo."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        usuario = Usuario.objects.get(correo=correo)
    except Usuario.DoesNotExist:
        # No revelamos que el correo no existe.
        return Response(mensaje_generico, status=status.HTTP_200_OK)

    # Generamos token seguro y su expiración
    token = secrets.token_urlsafe(32)
    usuario.reset_token = token
    usuario.reset_token_expira = timezone.now() + timedelta(hours=1)
    usuario.save()

    base_url = getattr(settings, 'FRONTEND_BASE_URL', 'http://127.0.0.1:5500/frontend')
    enlace = f"{base_url}/pages/restablecer.html?token={token}"

    try:
        send_mail(
            subject='Recuperación de contraseña | BarberShop The Gentleman\'s',
            message=(
                "Recibimos una solicitud para restablecer tu contraseña.\n\n"
                f"Abre este enlace para crear una nueva contraseña (válido 1 hora):\n{enlace}\n\n"
                "Si no solicitaste esto, ignora este mensaje."
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[correo],
            fail_silently=False,
        )
    except Exception as error_correo:
        # No rompemos el flujo; registramos el error en consola.
        print(f"No se pudo enviar el correo de recuperación: {error_correo}")

    return Response(mensaje_generico, status=status.HTTP_200_OK)


@api_view(['POST'])
def restablecer_contrasena(request):
    """
    Paso 2: el usuario llega con el token del enlace y envía la nueva
    contraseña. Validamos el token y su expiración, y actualizamos.
    Espera: { "token": "...", "contrasena": "..." }
    """
    token = (request.data.get('token') or '').strip()
    nueva = (request.data.get('contrasena') or '').strip()

    if not token or not nueva:
        return Response({"error": "Faltan datos (token o contraseña)."}, status=status.HTTP_400_BAD_REQUEST)

    if len(nueva) < 6:
        return Response({"error": "La contraseña debe tener al menos 6 caracteres."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        usuario = Usuario.objects.get(reset_token=token)
    except Usuario.DoesNotExist:
        return Response({"error": "El enlace no es válido."}, status=status.HTTP_400_BAD_REQUEST)

    # Validamos expiración
    if not usuario.reset_token_expira or usuario.reset_token_expira < timezone.now():
        return Response({"error": "El enlace ha expirado. Solicita uno nuevo."}, status=status.HTTP_400_BAD_REQUEST)

    # Actualizamos la contraseña y limpiamos el token (un solo uso)
    usuario.contrasena = nueva
    usuario.reset_token = None
    usuario.reset_token_expira = None
    usuario.save()

    return Response({"mensaje": "Contraseña actualizada. Ya puedes iniciar sesión."}, status=status.HTTP_200_OK)


# ==========================================================
# CONSULTAS CON SUBCONSULTAS (SQL)
# ==========================================================
# Estos dos endpoints exponen consultas que usan subconsultas (las mismas de
# la sección 5 del script Barber_shop.sql). Se escriben con SQL crudo para que
# la subconsulta quede idéntica a la del script y sea fácil de verificar.

@api_view(['GET'])
def servicios_sobre_promedio(request):
    """Servicios cuyo precio supera el promedio general de servicios.

    Usa una subconsulta escalar en el WHERE:
        WHERE precio > (SELECT AVG(precio) FROM servicios)
    """
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id_servicio, nombre, precio "
                "FROM servicios "
                "WHERE precio > (SELECT AVG(precio) FROM servicios) "
                "ORDER BY precio DESC"
            )
            filas = cursor.fetchall()

        datos = [
            {
                "id_servicio": id_servicio,
                "nombre": nombre,
                "precio": float(precio),
            }
            for (id_servicio, nombre, precio) in filas
        ]
        return Response(datos, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
def clientes_sin_citas(request):
    """Clientes registrados que nunca han agendado una cita.

    Usa una subconsulta correlacionada con NOT EXISTS en el WHERE:
        WHERE NOT EXISTS (SELECT 1 FROM citas ci WHERE ci.id_cliente = c.id_cliente)
    Útil para que administración detecte clientes inactivos.
    """
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT c.id_cliente, c.nombre, c.telefono, c.correo "
                "FROM clientes c "
                "WHERE NOT EXISTS ("
                "    SELECT 1 FROM citas ci WHERE ci.id_cliente = c.id_cliente"
                ") "
                "ORDER BY c.nombre"
            )
            filas = cursor.fetchall()

        datos = [
            {
                "id_cliente": id_cliente,
                "nombre": nombre,
                "telefono": telefono,
                "correo": correo,
            }
            for (id_cliente, nombre, telefono, correo) in filas
        ]
        return Response(datos, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
