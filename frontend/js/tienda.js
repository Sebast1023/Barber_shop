/**
 * tienda.js — Tienda online del cliente.
 *
 * Muestra el catálogo de productos disponibles, gestiona un carrito con
 * control de stock y permite confirmar la compra eligiendo modalidad de
 * entrega (envío o recogido) y método de pago. Requiere sesión de cliente.
 */

// ===============================
// TIENDA / CATÁLOGO Y CARRITO (clientes)
// ===============================
const API = "http://127.0.0.1:8000/api";

// Carrito de compra del cliente: [{ id_producto, nombre, precio, cantidad, stock }]
let carrito = [];

document.addEventListener("DOMContentLoaded", () => {
    const clienteId = localStorage.getItem("cliente_id");
    if (!clienteId) {
        alert("Debes iniciar sesión para comprar.");
        window.location.href = "login.html";
        return;
    }

    cargarCatalogo();

    document.getElementById("modalidad").addEventListener("change", (e) => {
        const campo = document.getElementById("campo-direccion");
        campo.style.display = e.target.value === "ENVIO" ? "block" : "none";
    });

    document.getElementById("btn-confirmar").addEventListener("click", confirmarCompra);
});

/** Carga los productos disponibles y los muestra como tarjetas con botón de agregar. */
async function cargarCatalogo() {
    const cont = document.getElementById("catalogo");
    try {
        // Solo productos disponibles (stock > 0)
        const res = await fetch(`${API}/productos/`);
        const productos = await res.json();

        cont.innerHTML = "";

        if (!productos.length) {
            cont.innerHTML = "<p style='color:#888;'>No hay productos disponibles por ahora.</p>";
            return;
        }

        productos.forEach(p => {
            const precio = parseInt(p.precio).toLocaleString("es-CO");
            const card = document.createElement("div");
            card.style.cssText = "background:#1a1a1a; border:1px solid #333; border-radius:10px; padding:16px; display:flex; flex-direction:column; gap:8px;";
            card.innerHTML = `
                <h3 style="color:#fff; font-size:16px; margin:0;">${p.nombre}</h3>
                <p style="color:#aaa; font-size:13px; flex:1;">${p.descripcion || ""}</p>
                <strong style="color:#cda45e; font-size:18px;">$${precio}</strong>
                <span style="color:#888; font-size:12px;">Stock: ${p.stock}</span>
                <button class="btn-add" onclick="agregarAlCarrito(${p.id_producto}, '${p.nombre.replace(/'/g, "\\'")}', ${p.precio}, ${p.stock})">
                    Agregar
                </button>
            `;
            cont.appendChild(card);
        });
    } catch (e) {
        console.error(e);
        cont.innerHTML = "<p style='color:#dc3545;'>Error al cargar el catálogo.</p>";
    }
}

/**
 * Agrega una unidad del producto al carrito (o suma si ya estaba), validando
 * que no se supere el stock disponible.
 * @param {number} id_producto
 * @param {string} nombre
 * @param {number} precio
 * @param {number} stock
 */
function agregarAlCarrito(id_producto, nombre, precio, stock) {
    const existente = carrito.find(i => i.id_producto === id_producto);
    const nuevaCantidad = (existente ? existente.cantidad : 0) + 1;

    if (nuevaCantidad > stock) {
        alert(`Stock insuficiente. Disponible: ${stock}`);
        return;
    }

    if (existente) {
        existente.cantidad = nuevaCantidad;
    } else {
        carrito.push({ id_producto, nombre, precio: parseFloat(precio), cantidad: 1, stock });
    }

    renderCarrito();
}

/**
 * Suma o resta unidades a un ítem del carrito. Si llega a 0 lo elimina, y no
 * permite pasar del stock disponible.
 * @param {number} idx - Posición del ítem en el carrito.
 * @param {number} delta - +1 o -1.
 */
function cambiarCantidad(idx, delta) {
    const item = carrito[idx];
    const nueva = item.cantidad + delta;
    if (nueva <= 0) {
        carrito.splice(idx, 1);
    } else if (nueva > item.stock) {
        alert(`Stock insuficiente. Disponible: ${item.stock}`);
        return;
    } else {
        item.cantidad = nueva;
    }
    renderCarrito();
}

/** Redibuja el carrito (con controles de cantidad) y recalcula el total. */
function renderCarrito() {
    const cont = document.getElementById("carrito-list");
    cont.innerHTML = "";

    if (!carrito.length) {
        cont.innerHTML = "<p style='color:#888;'>Tu carrito está vacío.</p>";
        document.getElementById("total").textContent = "Total: $0";
        return;
    }

    let total = 0;
    carrito.forEach((item, idx) => {
        const subtotal = item.precio * item.cantidad;
        total += subtotal;
        const fila = document.createElement("div");
        fila.style.cssText = "display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid #333; color:#fff;";
        fila.innerHTML = `
            <div>
                <div style="font-size:14px;">${item.nombre}</div>
                <div style="color:#888; font-size:12px;">$${item.precio.toLocaleString("es-CO")} c/u</div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
                <button onclick="cambiarCantidad(${idx}, -1)" style="background:#333; color:#fff; border:none; border-radius:4px; width:24px; height:24px; cursor:pointer;">−</button>
                <span>${item.cantidad}</span>
                <button onclick="cambiarCantidad(${idx}, 1)" style="background:#333; color:#fff; border:none; border-radius:4px; width:24px; height:24px; cursor:pointer;">+</button>
                <strong style="min-width:70px; text-align:right;">$${subtotal.toLocaleString("es-CO")}</strong>
            </div>
        `;
        cont.appendChild(fila);
    });

    document.getElementById("total").textContent = "Total: $" + total.toLocaleString("es-CO");
}

/**
 * Confirma la compra: valida el carrito y la dirección (si es envío), envía
 * la venta a la API, vacía el carrito y refresca el catálogo con el stock
 * actualizado.
 */
async function confirmarCompra() {
    const clienteId = localStorage.getItem("cliente_id");
    const modalidad = document.getElementById("modalidad").value;
    const metodo = document.getElementById("metodo-pago").value;
    const direccion = document.getElementById("direccion").value.trim();

    if (!carrito.length) {
        alert("Tu carrito está vacío.");
        return;
    }
    if (modalidad === "ENVIO" && !direccion) {
        alert("Ingresa la dirección de entrega para el envío.");
        return;
    }

    const payload = {
        id_cliente: parseInt(clienteId),
        metodo_pago: metodo,
        modalidad_entrega: modalidad,
        direccion_entrega: modalidad === "ENVIO" ? direccion : null,
        items: carrito.map(i => ({ id_producto: i.id_producto, cantidad: i.cantidad })),
    };

    try {
        const res = await fetch(`${API}/ventas/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (res.ok) {
            alert(`¡Compra confirmada! Pedido #${data.id_venta}. Total: $${parseInt(data.total).toLocaleString("es-CO")}`);
            carrito = [];
            renderCarrito();
            cargarCatalogo(); // refrescamos stock
        } else {
            alert("No se pudo completar la compra: " + (data.error || JSON.stringify(data)));
        }
    } catch (e) {
        console.error(e);
        alert("Error de conexión con el servidor.");
    }
}