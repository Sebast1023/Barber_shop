/**
 * admin.js — Panel de administración.
 *
 * Gestiona productos (crear, editar, reponer stock), servicios (crear,
 * editar, eliminar) y empleados (alta y baja de barberos y recepcionistas)
 * contra la API. Requiere sesión de administrador.
 */

// ===============================
// PANEL DE ADMINISTRACIÓN
// ===============================
const API = "http://127.0.0.1:8000/api";

document.addEventListener("DOMContentLoaded", () => {
    verificarSesionAdmin();
});

/** Exige sesión de administrador; si falta, redirige al login. Prepara el navbar e inicializa. */
function verificarSesionAdmin() {
    const id = localStorage.getItem("admin_id");
    const nombre = localStorage.getItem("admin_nombre");

    if (!id) {
        window.location.href = "login.html";
        return;
    }

    document.getElementById("nombre-admin").textContent =
        "🛠️ Hola, " + (nombre ? nombre.split(" ")[0] : "Admin");

    document.getElementById("btn-logout-admin").addEventListener("click", () => {
        localStorage.removeItem("admin_id");
        localStorage.removeItem("admin_nombre");
        window.location.href = "../index.html";
    });

    inicializar();
}

/** Carga los listados iniciales y engancha los formularios a sus handlers. */
function inicializar() {
    cargarProductos();
    cargarServicios();
    cargarEmpleados();

    document.getElementById("form-producto").addEventListener("submit", crearProducto);
    document.getElementById("form-reposicion").addEventListener("submit", registrarReposicion);
    document.getElementById("form-servicio").addEventListener("submit", crearServicio);
    document.getElementById("form-empleado").addEventListener("submit", crearEmpleado);
}

// ------- PRODUCTOS -------

/** Lista todos los productos (incluye agotados) como filas editables y llena el selector de reposición. */
async function cargarProductos() {
    const cont = document.getElementById("productos-list");
    const selRepo = document.getElementById("r-producto");

    try {
        // ?todos=1 incluye agotados (stock = 0)
        const res = await fetch(`${API}/productos/?todos=1`);
        const productos = await res.json();

        cont.innerHTML = "";
        selRepo.innerHTML = "";

        if (!productos.length) {
            cont.innerHTML = "<p style='color:#888;'>No hay productos registrados.</p>";
        }

        productos.forEach(p => {
            // Opción para reposición
            const opt = document.createElement("option");
            opt.value = p.id_producto;
            opt.textContent = `${p.nombre} (stock: ${p.stock})`;
            selRepo.appendChild(opt);

            // Tarjeta editable
            const precio = parseInt(p.precio).toLocaleString("es-CO");
            const fila = document.createElement("div");
            fila.style.cssText = "display:grid; grid-template-columns:2fr 2fr 1fr 1fr auto; gap:10px; align-items:center; padding:10px 0; border-bottom:1px solid #333; color:#fff;";
            fila.innerHTML = `
                <span><strong>${p.nombre}</strong></span>
                <input value="${p.descripcion || ""}" id="desc-${p.id_producto}" style="padding:6px; border-radius:5px; border:1px solid #333; background:#111; color:#fff;">
                <input type="number" value="${parseFloat(p.precio)}" id="precio-${p.id_producto}" step="0.01" style="padding:6px; border-radius:5px; border:1px solid #333; background:#111; color:#fff;">
                <span style="color:#888;">stock: ${p.stock}</span>
                <button class="btn-save" onclick="guardarProducto(${p.id_producto})">Guardar</button>
            `;
            cont.appendChild(fila);
        });
    } catch (e) {
        console.error(e);
        cont.innerHTML = "<p style='color:#dc3545;'>Error al cargar productos.</p>";
    }
}

/** Crea un producto nuevo con los datos del formulario. @param {Event} e */
async function crearProducto(e) {
    e.preventDefault();
    const payload = {
        nombre: document.getElementById("p-nombre").value,
        descripcion: document.getElementById("p-descripcion").value,
        stock: parseInt(document.getElementById("p-stock").value) || 0,
        precio: parseFloat(document.getElementById("p-precio").value),
    };

    const res = await fetch(`${API}/productos/crear/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (res.ok) {
        alert("Producto creado.");
        e.target.reset();
        cargarProductos();
    } else {
        alert("No se pudo crear: " + (data.error || JSON.stringify(data)));
    }
}

/** Guarda los cambios de descripción y precio de un producto. @param {number} id */
async function guardarProducto(id) {
    const payload = {
        descripcion: document.getElementById(`desc-${id}`).value,
        precio: parseFloat(document.getElementById(`precio-${id}`).value),
    };

    const res = await fetch(`${API}/productos/${id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (res.ok) {
        alert("Producto actualizado.");
    } else {
        alert("No se pudo actualizar: " + (data.error || JSON.stringify(data)));
    }
}

// ------- REPOSICIÓN -------

/** Registra una reposición de stock para el producto seleccionado. @param {Event} e */
async function registrarReposicion(e) {
    e.preventDefault();
    const payload = {
        id_administrador: parseInt(localStorage.getItem("admin_id")),
        id_producto: parseInt(document.getElementById("r-producto").value),
        cantidad: parseInt(document.getElementById("r-cantidad").value),
    };

    const res = await fetch(`${API}/reposiciones/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (res.ok) {
        alert(`Reposición registrada. Nuevo stock: ${data.nuevo_stock}`);
        e.target.reset();
        cargarProductos();
    } else {
        alert("No se pudo registrar: " + (data.error || JSON.stringify(data)));
    }
}

// ------- SERVICIOS -------

/** Lista los servicios como filas editables, con botones de guardar y eliminar. */
async function cargarServicios() {
    const cont = document.getElementById("servicios-list");
    try {
        const res = await fetch(`${API}/servicios/`);
        const servicios = await res.json();

        cont.innerHTML = "";
        if (!servicios.length) {
            cont.innerHTML = "<p style='color:#888;'>No hay servicios registrados.</p>";
        }

        servicios.forEach(s => {
            const fila = document.createElement("div");
            fila.style.cssText = "display:grid; grid-template-columns:2fr 2fr 1fr auto auto; gap:10px; align-items:center; padding:10px 0; border-bottom:1px solid #333; color:#fff;";
            fila.innerHTML = `
                <span><strong>${s.nombre}</strong></span>
                <input value="${s.descripcion || ""}" id="sdesc-${s.id_servicio}" style="padding:6px; border-radius:5px; border:1px solid #333; background:#111; color:#fff;">
                <input type="number" value="${parseFloat(s.precio)}" id="sprecio-${s.id_servicio}" step="0.01" style="padding:6px; border-radius:5px; border:1px solid #333; background:#111; color:#fff;">
                <button class="btn-save" onclick="guardarServicio(${s.id_servicio})">Guardar</button>
                <button class="btn-danger" onclick="eliminarServicio(${s.id_servicio})">Eliminar</button>
            `;
            cont.appendChild(fila);
        });
    } catch (e) {
        console.error(e);
        cont.innerHTML = "<p style='color:#dc3545;'>Error al cargar servicios.</p>";
    }
}

/** Crea un servicio nuevo con los datos del formulario. @param {Event} e */
async function crearServicio(e) {
    e.preventDefault();
    const payload = {
        nombre: document.getElementById("s-nombre").value,
        descripcion: document.getElementById("s-descripcion").value,
        precio: parseFloat(document.getElementById("s-precio").value),
    };

    const res = await fetch(`${API}/servicios/crear/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (res.ok) {
        alert("Servicio creado.");
        e.target.reset();
        cargarServicios();
    } else {
        alert("No se pudo crear: " + (data.error || JSON.stringify(data)));
    }
}

/** Guarda los cambios de descripción y precio de un servicio. @param {number} id */
async function guardarServicio(id) {
    const payload = {
        descripcion: document.getElementById(`sdesc-${id}`).value,
        precio: parseFloat(document.getElementById(`sprecio-${id}`).value),
    };

    const res = await fetch(`${API}/servicios/${id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (res.ok) {
        alert("Servicio actualizado.");
    } else {
        alert("No se pudo actualizar: " + (data.error || JSON.stringify(data)));
    }
}

/** Elimina un servicio tras confirmación. @param {number} id */
async function eliminarServicio(id) {
    if (!confirm("¿Eliminar este servicio?")) return;

    const res = await fetch(`${API}/servicios/${id}/eliminar/`, { method: "DELETE" });
    const data = await res.json();

    if (res.ok) {
        alert("Servicio eliminado.");
        cargarServicios();
    } else {
        alert("No se pudo eliminar: " + (data.error || JSON.stringify(data)));
    }
}

// ------- EMPLEADOS -------

/** Da de alta un empleado (barbero o recepcionista) con su cuenta de acceso. @param {Event} e */
async function crearEmpleado(e) {
    e.preventDefault();
    const payload = {
        rol: document.getElementById("e-rol").value,
        nombre: document.getElementById("e-nombre").value,
        cedula: document.getElementById("e-cedula").value,
        telefono: document.getElementById("e-telefono").value,
        correo: document.getElementById("e-correo").value,
        contrasena: document.getElementById("e-contrasena").value,
        experiencia: document.getElementById("e-experiencia").value || null,
    };

    const res = await fetch(`${API}/usuarios/empleado/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (res.ok) {
        alert(`${data.mensaje} (usuario #${data.id_usuario}).`);
        e.target.reset();
        cargarEmpleados();
    } else {
        alert("No se pudo crear el empleado: " + (data.error || JSON.stringify(data)));
    }
}

// ------- EMPLEADOS ACTUALES -------

/** Carga y muestra las listas de barberos y recepcionistas activos. */
async function cargarEmpleados() {
    const contB = document.getElementById("lista-barberos");
    const contR = document.getElementById("lista-recepcionistas");

    try {
        const res = await fetch(`${API}/empleados/`);
        const data = await res.json();

        if (!res.ok) {
            contB.innerHTML = contR.innerHTML = "<p style='color:#dc3545;'>Error al cargar empleados.</p>";
            return;
        }

        contB.innerHTML = renderEmpleados(data.barberos, "barbero", true);
        contR.innerHTML = renderEmpleados(data.recepcionistas, "recepcionista", false);
    } catch (e) {
        console.error(e);
        contB.innerHTML = contR.innerHTML = "<p style='color:#dc3545;'>Error de conexión.</p>";
    }
}

/**
 * Genera el HTML de una lista de empleados con su botón de baja.
 * @param {Array} lista - Empleados a mostrar.
 * @param {string} rol - 'barbero' o 'recepcionista'.
 * @param {boolean} mostrarExperiencia - Si debe mostrarse la experiencia (solo barberos).
 * @returns {string} HTML listo para insertar.
 */
function renderEmpleados(lista, rol, mostrarExperiencia) {
    if (!lista || !lista.length) {
        return "<p style='color:#888;'>No hay registros.</p>";
    }

    return lista.map(emp => {
        const exp = mostrarExperiencia && emp.experiencia
            ? ` · ${emp.experiencia}` : "";
        return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:12px; margin-bottom:8px; background:#1a1a1a; border:1px solid #333; border-radius:8px; color:#fff;">
                <div>
                    <strong>${emp.nombre}</strong>${exp}
                    <div style="color:#888; font-size:13px;">
                        Cédula: ${emp.cedula} · Tel: ${emp.telefono}${emp.correo ? " · " + emp.correo : ""}
                    </div>
                </div>
                <button class="btn-danger" onclick="eliminarEmpleado('${rol}', ${emp.id}, '${emp.nombre.replace(/'/g, "\\'")}')">
                    Dar de baja
                </button>
            </div>
        `;
    }).join("");
}

/**
 * Da de baja a un empleado (y su cuenta) tras confirmación.
 * @param {string} rol - 'barbero' o 'recepcionista'.
 * @param {number} id - Id del empleado.
 * @param {string} nombre - Nombre para el mensaje de confirmación.
 */
async function eliminarEmpleado(rol, id, nombre) {
    if (!confirm(`¿Dar de baja a ${nombre}? Se eliminará su cuenta de acceso.`)) return;

    const res = await fetch(`${API}/empleados/${rol}/${id}/`, { method: "DELETE" });
    const data = await res.json();

    if (res.ok) {
        alert(data.mensaje);
        cargarEmpleados();
    } else {
        alert("No se pudo dar de baja: " + (data.error || JSON.stringify(data)));
    }
}