/**
 * perfil.js — Perfil del cliente.
 *
 * Muestra los datos personales, la próxima cita y el historial de compras de
 * productos. Permite editar el teléfono. Todo depende de que exista
 * `cliente_id` en localStorage; si no, redirige al login.
 */

document.addEventListener("DOMContentLoaded", () => {
    verificarSesionNavbar();
    cargarPerfil();
    cargarHistorialCompras();
});

// ===============================
// ETIQUETAS AMIGABLES
// ===============================
/** Traduce el código de modalidad de entrega a un texto con icono. */
function etiquetaModalidad(modalidad) {
    if (modalidad === "RECOGIDO") return "🏪 Retiro en tienda";
    if (modalidad === "ENVIO") return "🚚 Envío a domicilio";
    return modalidad;
}

/** Devuelve el texto y color del badge según el estado de entrega. */
function etiquetaEstadoEntrega(estado) {
    if (estado === "ENTREGADO") return { texto: "Entregado", color: "#4caf50" };
    return { texto: "Pendiente", color: "#cda45e" };
}

// ===============================
// HISTORIAL DE COMPRAS DE PRODUCTOS
// ===============================
/**
 * Carga las compras del cliente, agrupa las líneas por venta (id_venta),
 * calcula el total de cada pedido y las muestra como tarjetas.
 */
async function cargarHistorialCompras() {
    const clienteId = localStorage.getItem("cliente_id");
    const cont = document.getElementById("historial-compras");
    if (!clienteId || !cont) return;

    try {
        const response = await fetch(`http://127.0.0.1:8000/api/ventas/cliente/${clienteId}/`);
        const items = await response.json();

        if (!response.ok) {
            cont.innerHTML = "<p style='color:#dc3545;'>No se pudo cargar el historial de compras.</p>";
            return;
        }

        if (!items.length) {
            cont.innerHTML = "<p style='color:#666;'>Aún no tienes compras registradas.</p>";
            return;
        }

        // Agrupamos las líneas de v_ventas_detalladas por id_venta
        const ventas = {};
        items.forEach(it => {
            if (!ventas[it.id_venta]) {
                ventas[it.id_venta] = {
                    id_venta: it.id_venta,
                    fecha: it.fecha,
                    metodo_pago: it.metodo_pago,
                    modalidad_entrega: it.modalidad_entrega,
                    estado_entrega: it.estado_entrega || "PENDIENTE",
                    lineas: [],
                    total: 0,
                };
            }
            ventas[it.id_venta].lineas.push(it);
            ventas[it.id_venta].total += parseFloat(it.subtotal);
        });

        cont.innerHTML = "";
        Object.values(ventas)
            .sort((a, b) => b.id_venta - a.id_venta)
            .forEach(v => {
                const totalFmt = parseInt(v.total).toLocaleString("es-CO");
                const lineasHtml = v.lineas.map(l =>
                    `<li style="color:#ccc; font-size:13px;">${l.producto} x${l.cantidad} — $${parseInt(l.subtotal).toLocaleString("es-CO")}</li>`
                ).join("");

                const modalidad = etiquetaModalidad(v.modalidad_entrega);
                const estado = etiquetaEstadoEntrega(v.estado_entrega);

                const bloque = document.createElement("div");
                bloque.style.cssText = "border:1px solid #333; border-radius:8px; padding:14px; margin-bottom:12px; background:#1a1a1a;";
                bloque.innerHTML = `
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                        <strong style="color:#fff;">Pedido #${v.id_venta}</strong>
                        <span style="background:${estado.color}; color:#111; font-size:11px; font-weight:bold; padding:3px 10px; border-radius:12px;">${estado.texto}</span>
                    </div>
                    <ul style="margin:0 0 8px 18px; padding:0;">${lineasHtml}</ul>
                    <div style="display:flex; justify-content:space-between; font-size:13px; flex-wrap:wrap; gap:6px;">
                        <span style="color:#888;">${v.fecha} · ${v.metodo_pago} · ${modalidad}</span>
                        <strong style="color:#cda45e;">Total: $${totalFmt}</strong>
                    </div>
                `;
                cont.appendChild(bloque);
            });
    } catch (error) {
        console.error("Error cargando historial de compras:", error);
        cont.innerHTML = "<p style='color:#dc3545;'>Error de conexión al cargar compras.</p>";
    }
}

// ===============================
// 1. ACTUALIZAR EL NAVBAR (Cerrar sesión)
// ===============================
/** Pone el saludo y el botón de cerrar sesión en el navbar del perfil. */
function verificarSesionNavbar() {
    const navButtons = document.querySelector(".nav-buttons");
    if (!navButtons) return;

    const clienteId = localStorage.getItem("cliente_id");
    const clienteNombre = localStorage.getItem("cliente_nombre");

    if (clienteId) {
        const nombreCorto = clienteNombre ? clienteNombre.split(" ")[0] : "Perfil";

        navButtons.innerHTML = `
            <span style="color: #ccc; margin-right: 20px; font-size: 14px;">Hola, ${nombreCorto}</span>
            <button id="btn-logout" class="btn-secondary" style="margin-right: 15px; cursor: pointer; background: transparent;">Cerrar sesión</button>
        `;

        document.getElementById("btn-logout").addEventListener("click", () => {
            localStorage.removeItem("cliente_id");
            localStorage.removeItem("cliente_nombre");
            window.location.href = "../index.html"; 
        });
    }
}

// ===============================
// 2. CARGAR LOS DATOS DESDE POSTGRESQL
// ===============================
/**
 * Carga el perfil del cliente desde la API y rellena los datos personales,
 * la próxima cita y el botón para editar el teléfono (que envía un PATCH).
 */
async function cargarPerfil() {
    const clienteId = localStorage.getItem("cliente_id");

    if (!clienteId) {
        window.location.href = "login.html";
        return;
    }

    try {
        const response = await fetch(`http://127.0.0.1:8000/api/perfil/${clienteId}/`);
        
        if (response.ok) {
            const perfil = await response.json();

            // --- A. LLENAR DATOS PERSONALES ---
            // Buscamos los 3 <strong> dentro de .profile-info (Nombre, Correo, Teléfono)
            const datosPersonales = document.querySelectorAll(".profile-info .info-item strong");
            
            if (datosPersonales.length >= 3) {
                datosPersonales[0].textContent = perfil.nombre;
                datosPersonales[1].textContent = perfil.correo;
                datosPersonales[2].textContent = perfil.telefono;
            }

            // --- B. LLENAR PRÓXIMA CITA ---
            // Tu HTML tiene dos .profile-card, la segunda (índice 1) es la de la cita
            const tarjetas = document.querySelectorAll(".profile-card");
            
            if (tarjetas.length >= 2) {
                const seccionCita = tarjetas[1];
                const tarjetaInterna = seccionCita.querySelector(".appointment-card");
                const etiquetaEstado = seccionCita.querySelector(".status");

                if (perfil.proxima_cita) {
                    // Darle formato a la fecha visualmente
                    const fechaObj = new Date(perfil.proxima_cita.fecha + "T00:00:00");
                    const dia = fechaObj.getDate().toString().padStart(2, '0');
                    const mes = fechaObj.toLocaleString('es-ES', { month: 'short' }).toUpperCase();
                    const anio = fechaObj.getFullYear();

                    if (etiquetaEstado) etiquetaEstado.textContent = "PENDIENTE";

                    // Inyectar los datos reales sin romper tus estilos
                    tarjetaInterna.innerHTML = `
                        <div class="appointment-date">
                            <span>${mes}</span>
                            <strong>${dia}</strong>
                            <span>${anio}</span>
                        </div>
                        <div class="appointment-info">
                            <h3>${perfil.proxima_cita.servicio}</h3>
                            <p>✂️ ${perfil.proxima_cita.barbero}</p>
                            <span>🕐 ${perfil.proxima_cita.hora}</span>
                        </div>
                    `;
                } else {
                    // Si no tiene citas próximas, mostramos un mensaje sutil
                    if (etiquetaEstado) etiquetaEstado.style.display = "none";
                    tarjetaInterna.innerHTML = `
                        <div style="width: 100%; text-align: center; padding: 20px 0;">
                            <p style="color: #666;">No tienes citas próximas agendadas.</p>
                        </div>
                    `;
                }
            }
            // --- C. BOTÓN DE EDITAR TELÉFONO ---
            const btnEditar = document.querySelector(".edit-button");
            if (btnEditar) {
                // Removemos eventos previos para evitar duplicados si la página hace re-renders raros
                const nuevoBtn = btnEditar.cloneNode(true);
                btnEditar.replaceWith(nuevoBtn);
                
                nuevoBtn.addEventListener("click", async () => {
                    // Pedimos el nuevo teléfono mostrando el actual como sugerencia
                    const nuevoTelefono = prompt("Actualizar teléfono:", perfil.telefono);
                    
                    // Validamos que haya escrito algo y que sea diferente al actual
                    if (nuevoTelefono && nuevoTelefono.trim() !== "" && nuevoTelefono !== perfil.telefono) {
                        try {
                            const patchResponse = await fetch(`http://127.0.0.1:8000/api/perfil/actualizar/${clienteId}/`, {
                                method: 'PATCH',
                                headers: {
                                    'Content-Type': 'application/json'
                                },
                                body: JSON.stringify({ telefono: nuevoTelefono.trim() })
                            });
                            
                            if (patchResponse.ok) {
                                alert("¡Tu teléfono ha sido actualizado!");
                                window.location.reload(); // Recargamos para ver el cambio
                            } else {
                                alert("Hubo un error al actualizar el teléfono.");
                            }
                        } catch (error) {
                            console.error("Error actualizando perfil:", error);
                            alert("Error de conexión con el servidor.");
                        }
                    }
                });
            }
        } else {
            console.error("Error cargando los datos de la base de datos.");
        }
    } catch (error) {
        console.error("Error de conexión:", error);
    }
}