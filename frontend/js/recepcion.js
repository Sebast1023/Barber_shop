/**
 * recepcion.js — Panel de recepción.
 *
 * Reúne las tareas del mostrador: ver la agenda del día del salón, agendar
 * citas presenciales, registrar clientes sin cuenta, un punto de venta con
 * carrito para cobrar productos y la entrega de pedidos marcados para recoger.
 * Requiere sesión de recepcionista.
 */

// ===============================
// PANEL DE RECEPCIÓN
// ===============================
const API = "http://127.0.0.1:8000/api";

// Carrito del punto de venta: [{ id_producto, nombre, precio, cantidad }]
let carrito = [];

document.addEventListener("DOMContentLoaded", () => {
    verificarSesionRecepcion();
});

/** Exige sesión de recepcionista; si falta, redirige al login. Prepara el navbar e inicializa. */
function verificarSesionRecepcion() {
    const id = localStorage.getItem("recepcionista_id");
    const nombre = localStorage.getItem("recepcionista_nombre");

    if (!id) {
        window.location.href = "login.html";
        return;
    }

    document.getElementById("nombre-recepcion").textContent =
        "🧾 Hola, " + (nombre ? nombre.split(" ")[0] : "Recepción");

    document.getElementById("btn-logout-recepcion").addEventListener("click", () => {
        localStorage.removeItem("recepcionista_id");
        localStorage.removeItem("recepcionista_nombre");
        window.location.href = "../index.html";
    });

    inicializar();
}

/** Fija la fecha de hoy, carga los catálogos y la agenda, y engancha todos los listeners. */
async function inicializar() {
    // Fecha de hoy por defecto en los filtros
    const hoy = new Date().toISOString().split("T")[0];
    document.getElementById("filtro-fecha").value = hoy;
    document.getElementById("cita-fecha").min = hoy;
    document.getElementById("cita-fecha").value = hoy;

    await Promise.all([
        cargarBarberos(),
        cargarServicios(),
        cargarClientes(),
        cargarProductos(),
    ]);

    cargarAgenda();
    cargarPedidosRecogido();

    // Listeners
    document.getElementById("btn-filtrar").addEventListener("click", cargarAgenda);
    document.getElementById("form-cita-presencial").addEventListener("submit", agendarCitaPresencial);
    document.getElementById("form-cliente-rapido").addEventListener("submit", registrarClienteRapido);
    document.getElementById("btn-agregar-item").addEventListener("click", agregarItemCarrito);
    document.getElementById("btn-cobrar").addEventListener("click", cobrarVenta);
    document.getElementById("filtro-estado-recogido").addEventListener("change", cargarPedidosRecogido);
}

// ------- Cargas de catálogos -------

/** Carga los barberos en los selectores de filtro y de cita. */
async function cargarBarberos() {
    const res = await fetch(`${API}/barberos/`);
    const barberos = await res.json();

    const selects = [
        document.getElementById("filtro-barbero"),
        document.getElementById("cita-barbero"),
    ];

    barberos.forEach(b => {
        selects.forEach(sel => {
            const opt = document.createElement("option");
            opt.value = b.id_barbero;
            opt.textContent = b.nombre;
            sel.appendChild(opt);
        });
    });
}

/** Carga los servicios (con su precio) en el selector de cita. */
async function cargarServicios() {
    const res = await fetch(`${API}/servicios/`);
    const servicios = await res.json();
    const sel = document.getElementById("cita-servicio");
    servicios.forEach(s => {
        const opt = document.createElement("option");
        opt.value = s.id_servicio;
        opt.textContent = `${s.nombre} ($${parseInt(s.precio).toLocaleString("es-CO")})`;
        sel.appendChild(opt);
    });
}

/** Carga los clientes en los selectores de cita y de venta. */
async function cargarClientes() {
    const res = await fetch(`${API}/clientes/publico/`);
    const clientes = await res.json();

    const selects = [
        document.getElementById("cita-cliente"),
        document.getElementById("venta-cliente"),
    ];

    clientes.forEach(c => {
        selects.forEach(sel => {
            const opt = document.createElement("option");
            opt.value = c.id_cliente;
            opt.textContent = `${c.nombre} (#${c.id_cliente})`;
            sel.appendChild(opt);
        });
    });
}

/** Carga los productos disponibles en el selector del punto de venta (guarda precio y stock en data-*). */
async function cargarProductos() {
    const res = await fetch(`${API}/productos/`);
    const productos = await res.json();
    const sel = document.getElementById("venta-producto");
    sel.innerHTML = "";
    productos.forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.id_producto;
        opt.dataset.precio = p.precio;
        opt.dataset.nombre = p.nombre;
        opt.dataset.stock = p.stock;
        opt.textContent = `${p.nombre} — $${parseInt(p.precio).toLocaleString("es-CO")} (stock: ${p.stock})`;
        sel.appendChild(opt);
    });
}

// ------- Agenda del día -------

/** Carga la agenda global del salón según los filtros de fecha y barbero. */
async function cargarAgenda() {
    const fecha = document.getElementById("filtro-fecha").value;
    const barberoId = document.getElementById("filtro-barbero").value;
    const contenedor = document.getElementById("agenda-list");

    const params = new URLSearchParams();
    if (fecha) params.append("fecha", fecha);
    if (barberoId) params.append("barbero_id", barberoId);

    try {
        const res = await fetch(`${API}/citas/todas/?${params.toString()}`);
        const citas = await res.json();

        contenedor.innerHTML = "";

        if (!citas.length) {
            contenedor.innerHTML = "<p style='text-align:center; color:#888; margin-top:20px;'>No hay citas para los filtros seleccionados.</p>";
            return;
        }

        citas.forEach(cita => {
            const precio = parseInt(cita.precio).toLocaleString("es-CO");
            const art = document.createElement("article");
            art.className = "appointment-item";
            art.innerHTML = `
                <div class="appointment-calendar">
                    <span>${cita.hora_inicio}</span>
                </div>
                <div class="appointment-details">
                    <div class="appointment-title">
                        <div>
                            <h3>${cita.servicio}</h3>
                            <span class="appointment-status">${cita.estado}</span>
                        </div>
                        <strong class="appointment-price">$${precio}</strong>
                    </div>
                    <div class="appointment-data">
                        <span>👤 ${cita.cliente}</span>
                        <span>✂️ ${cita.barbero}</span>
                        <span>📅 ${cita.fecha}</span>
                    </div>
                </div>
            `;
            contenedor.appendChild(art);
        });
    } catch (e) {
        console.error(e);
        contenedor.innerHTML = "<p style='color:#dc3545; text-align:center;'>Error al cargar la agenda.</p>";
    }
}

// ------- Agendar cita presencial -------

/** Agenda una cita en nombre de un cliente desde el mostrador. @param {Event} e */
async function agendarCitaPresencial(e) {
    e.preventDefault();

    const cliente = document.getElementById("cita-cliente").value;
    const barbero = document.getElementById("cita-barbero").value;
    const servicio = document.getElementById("cita-servicio").value;
    const fecha = document.getElementById("cita-fecha").value;
    const hora_inicio = document.getElementById("cita-hora").value;
    const id_recepcionista = localStorage.getItem("recepcionista_id");

    if (!cliente) {
        alert("Selecciona un cliente existente o regístralo con el formulario rápido.");
        return;
    }

    const payload = {
        cliente: parseInt(cliente),
        barbero: parseInt(barbero),
        servicio: parseInt(servicio),
        fecha,
        hora_inicio: parseInt(hora_inicio),
        estado: "PENDIENTE",
        id_recepcionista: id_recepcionista ? parseInt(id_recepcionista) : null,
    };

    try {
        const res = await fetch(`${API}/citas/crear/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (res.ok) {
            alert("Cita presencial agendada.");
            cargarAgenda();
        } else {
            alert("No se pudo agendar: " + (data.error || JSON.stringify(data)));
        }
    } catch (err) {
        console.error(err);
        alert("Error de conexión.");
    }
}

// ------- Cliente rápido (sin cuenta) -------

/**
 * Registra un cliente presencial (sin cuenta web) y lo añade a los selectores
 * sin recargar, dejándolo preseleccionado para agendar de inmediato.
 * @param {Event} e
 */
async function registrarClienteRapido(e) {
    e.preventDefault();

    const payload = {
        nombre: document.getElementById("nc-nombre").value,
        cedula: document.getElementById("nc-cedula").value,
        telefono: document.getElementById("nc-telefono").value,
        correo: document.getElementById("nc-correo").value,
    };

    try {
        const res = await fetch(`${API}/clientes/presencial/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (res.ok) {
            alert(`Cliente "${data.nombre}" registrado (#${data.id_cliente}).`);
            // Agregamos el nuevo cliente a los selects sin recargar
            [document.getElementById("cita-cliente"), document.getElementById("venta-cliente")].forEach(sel => {
                const opt = document.createElement("option");
                opt.value = data.id_cliente;
                opt.textContent = `${data.nombre} (#${data.id_cliente})`;
                sel.appendChild(opt);
            });
            // Seleccionamos el nuevo cliente para agendar de inmediato
            document.getElementById("cita-cliente").value = data.id_cliente;
            e.target.reset();
        } else {
            alert("No se pudo registrar: " + (data.error || JSON.stringify(data)));
        }
    } catch (err) {
        console.error(err);
        alert("Error de conexión.");
    }
}

// ------- Punto de venta -------

/** Agrega el producto seleccionado al carrito, validando cantidad y stock disponible. */
function agregarItemCarrito() {
    const sel = document.getElementById("venta-producto");
    const opt = sel.options[sel.selectedIndex];
    if (!opt) return;

    const id_producto = parseInt(opt.value);
    const cantidad = parseInt(document.getElementById("venta-cantidad").value);
    const stock = parseInt(opt.dataset.stock);

    if (!cantidad || cantidad <= 0) {
        alert("Cantidad inválida.");
        return;
    }

    const existente = carrito.find(i => i.id_producto === id_producto);
    const cantidadTotal = (existente ? existente.cantidad : 0) + cantidad;

    if (cantidadTotal > stock) {
        alert(`Stock insuficiente. Disponible: ${stock}`);
        return;
    }

    if (existente) {
        existente.cantidad = cantidadTotal;
    } else {
        carrito.push({
            id_producto,
            nombre: opt.dataset.nombre,
            precio: parseFloat(opt.dataset.precio),
            cantidad,
        });
    }

    renderCarrito();
}

/** Redibuja el carrito y recalcula el total. */
function renderCarrito() {
    const cont = document.getElementById("venta-carrito");
    cont.innerHTML = "";

    if (!carrito.length) {
        cont.innerHTML = "<p style='color:#888;'>Carrito vacío.</p>";
        document.getElementById("venta-total").textContent = "Total: $0";
        return;
    }

    let total = 0;
    carrito.forEach((item, idx) => {
        const subtotal = item.precio * item.cantidad;
        total += subtotal;
        const fila = document.createElement("div");
        fila.style.cssText = "display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px solid #333; color:#fff;";
        fila.innerHTML = `
            <span>${item.nombre} x${item.cantidad}</span>
            <span>
                $${subtotal.toLocaleString("es-CO")}
                <button onclick="quitarItem(${idx})" style="margin-left:10px; background:#dc3545; color:#fff; border:none; border-radius:4px; padding:2px 8px; cursor:pointer;">✕</button>
            </span>
        `;
        cont.appendChild(fila);
    });

    document.getElementById("venta-total").textContent =
        "Total: $" + total.toLocaleString("es-CO");
}

/** Quita del carrito el ítem en la posición dada. @param {number} idx */
function quitarItem(idx) {
    carrito.splice(idx, 1);
    renderCarrito();
}

/**
 * Cobra la venta del carrito: la envía como RECOGIDO ya ENTREGADO (venta de
 * caja), vacía el carrito y refresca el stock.
 */
async function cobrarVenta() {
    const id_cliente = document.getElementById("venta-cliente").value;
    const metodo_pago = document.getElementById("venta-pago").value;

    if (!id_cliente) {
        alert("Selecciona un cliente para la venta.");
        return;
    }
    if (!carrito.length) {
        alert("El carrito está vacío.");
        return;
    }

    const payload = {
        id_cliente: parseInt(id_cliente),
        metodo_pago,
        modalidad_entrega: "RECOGIDO",
        direccion_entrega: null,
        // La venta de caja se entrega en el acto.
        estado_entrega: "ENTREGADO",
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
            alert(`Venta #${data.id_venta} registrada. Total: $${parseInt(data.total).toLocaleString("es-CO")}`);
            carrito = [];
            renderCarrito();
            cargarProductos(); // refrescamos stock
        } else {
            alert("No se pudo cobrar: " + (data.error || JSON.stringify(data)));
        }
    } catch (err) {
        console.error(err);
        alert("Error de conexión.");
    }
}

// ------- Pedidos para recoger (compras online) -------

/** Lista los pedidos RECOGIDO filtrados por estado, con botón para marcarlos entregados. */
async function cargarPedidosRecogido() {
    const cont = document.getElementById("pedidos-recogido-list");
    const estado = document.getElementById("filtro-estado-recogido").value;

    try {
        const res = await fetch(`${API}/ventas/recogido/?estado=${estado}`);
        const pedidos = await res.json();

        cont.innerHTML = "";

        if (!res.ok) {
            cont.innerHTML = "<p style='color:#dc3545;'>Error al cargar pedidos.</p>";
            return;
        }

        if (!pedidos.length) {
            cont.innerHTML = "<p style='color:#888;'>No hay pedidos para mostrar.</p>";
            return;
        }

        pedidos.forEach(p => {
            const total = parseInt(p.total).toLocaleString("es-CO");
            const entregado = p.estado_entrega === "ENTREGADO";
            const colorEstado = entregado ? "#2e7d32" : "#cda45e";

            const lineas = p.items.map(it =>
                `<li style="color:#ccc; font-size:13px;">${it.producto} x${it.cantidad} — $${parseInt(it.subtotal).toLocaleString("es-CO")}</li>`
            ).join("");

            const boton = entregado
                ? `<span style="color:#2e7d32; font-weight:bold;">✓ Entregado</span>`
                : `<button class="btn-add" onclick="entregarPedido(${p.id_venta})">Marcar entregado</button>`;

            const bloque = document.createElement("div");
            bloque.style.cssText = "border:1px solid #333; border-radius:8px; padding:14px; margin-bottom:12px; background:#1a1a1a;";
            bloque.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <strong style="color:#fff;">Pedido #${p.id_venta} — ${p.cliente}</strong>
                    <span style="color:${colorEstado}; font-size:13px; font-weight:bold;">${p.estado_entrega}</span>
                </div>
                <ul style="margin:0 0 10px 18px; padding:0;">${lineas}</ul>
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <span style="color:#888; font-size:13px;">${p.fecha} · ${p.metodo_pago} · Total: $${total}</span>
                    ${boton}
                </div>
            `;
            cont.appendChild(bloque);
        });
    } catch (e) {
        console.error(e);
        cont.innerHTML = "<p style='color:#dc3545;'>Error de conexión.</p>";
    }
}

/** Marca un pedido como entregado tras confirmación y recarga la lista. @param {number} ventaId */
async function entregarPedido(ventaId) {
    if (!confirm(`¿Confirmas la entrega del pedido #${ventaId} al cliente?`)) return;

    try {
        const res = await fetch(`${API}/ventas/${ventaId}/entregar/`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
        });
        const data = await res.json();

        if (res.ok) {
            alert(data.mensaje);
            cargarPedidosRecogido();
        } else {
            alert("No se pudo marcar: " + (data.error || JSON.stringify(data)));
        }
    } catch (e) {
        console.error(e);
        alert("Error de conexión.");
    }
}