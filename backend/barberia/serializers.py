# barberia/serializers.py
from rest_framework import serializers
from .models import (
    Servicio, Barbero, Cita, Producto, Venta, DetalleVenta,
    Reposicion, VProductoDisponible, VClientePublico,
    VVentaDetallada, VReporteProducto,
)

class ServicioSerializer(serializers.ModelSerializer):
    class Meta:
        model = Servicio
        fields = '__all__'

class BarberoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Barbero
        fields = '__all__'

class CitaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cita
        fields = '__all__'

class ProductoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Producto
        fields = '__all__'

class ReposicionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Reposicion
        fields = '__all__'

class VentaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Venta
        fields = '__all__'

class DetalleVentaSerializer(serializers.ModelSerializer):
    class Meta:
        model = DetalleVenta
        fields = '__all__'

# ---- Serializers de vistas (solo lectura) ----

class VProductoDisponibleSerializer(serializers.ModelSerializer):
    class Meta:
        model = VProductoDisponible
        fields = '__all__'

class VClientePublicoSerializer(serializers.ModelSerializer):
    class Meta:
        model = VClientePublico
        fields = '__all__'

class VVentaDetalladaSerializer(serializers.ModelSerializer):
    class Meta:
        model = VVentaDetallada
        fields = '__all__'

class VReporteProductoSerializer(serializers.ModelSerializer):
    class Meta:
        model = VReporteProducto
        fields = '__all__'