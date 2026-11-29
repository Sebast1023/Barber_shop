from rest_framework.decorators import api_view
from rest_framework.response import Response
from .serializers import ServicioSerializer, BarberoSerializer
from rest_framework import status
from .serializers import CitaSerializer
from django.db import transaction
from django.core.mail import send_mail
from django.conf import settings
from .models import Usuario, Cliente, Barbero, Cita, Servicio
from django.utils import timezone
from datetime import date, timedelta
import secrets

@api_view(['GET'])
def listar_servicios(request):
    servicios = Servicio.objects.all()
    serializer = ServicioSerializer(servicios, many=True)
    return Response(serializer.data)

@api_view(['GET'])
def listar_barberos(request):
    barberos = Barbero.objects.all()
    serializer = BarberoSerializer(barberos, many=True)
    return Response(serializer.data)

@api_view(['POST'])
def crear_cita(request):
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

    serializer = CitaSerializer(data=request.data)
    if serializer.is_valid():
        serializer.save()
        return Response({"mensaje": "Cita agendada exitosamente"}, status=status.HTTP_201_CREATED)
    
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
def horas_ocupadas(request):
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
            
        else:
            return Response({"error": "Rol de usuario no válido."}, status=status.HTTP_403_FORBIDDEN)
            
    except Usuario.DoesNotExist:
        return Response({"error": "Correo o contraseña incorrectos."}, status=status.HTTP_401_UNAUTHORIZED)
    except Exception as e:
        return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
def listar_citas_cliente(request, cliente_id):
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