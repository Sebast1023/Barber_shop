/**
 * barbero.js — Panel del barbero.
 *
 * Protege la página (exige sesión de barbero), muestra las citas pendientes
 * con botones para cerrarlas (ATENDIDA / NO ASISTIO) y un historial mensual
 * navegable con un resumen de ingresos y asistencias.
 */

// Mes y año que se están visualizando en el historial (arrancan en el actual).
const fechaActual = new Date();
let mesSeleccionado = fechaActual.getMonth() + 1; // 1 - 12
let anioSeleccionado = fechaActual.getFullYear();

const NOMBRES_MESES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];
document.addEventListener("DOMContentLoaded", () => {
    verificarSesionBarbero();
});

/**
 * Verifica que haya sesión de barbero (si no, redirige al login), prepara el
 * navbar con su nombre y el logout, y dispara la carga de citas e historial.
 */
async function verificarSesionBarbero() {
    const barberoId = localStorage.getItem("barbero_id");
    const barberoNombre = localStorage.getItem("barbero_nombre");

    // Si alguien intenta entrar aquí sin iniciar sesión, ¡lo devolvemos al login!
    if (!barberoId) {
        window.location.href = "login.html";
        return;
    }

    // Actualizamos el Navbar con el nombre del barbero
    document.getElementById("nombre-barbero").textContent = "👨‍💈 Hola, " + barberoNombre.split(" ")[0];
    
    // Lógica para cerrar sesión
    document.getElementById("btn-logout-barbero").addEventListener("click", () => {
        localStorage.removeItem("barbero_id");
        localStorage.removeItem("barbero_nombre");
        window.location.href = "../index.html"; // Lo devolvemos a la página pública
    });

    cargarCitasBarbero(barberoId);
    configurarNavegacionMeses(barberoId);
    cargarHistorialBarbero(barberoId);
}

/**
 * Carga y muestra las citas PENDIENTES del barbero, cada una con botones para
 * marcarla como atendida o como ausencia.
 * @param {number|string} barberoId - Id del barbero logueado.
 */
async function cargarCitasBarbero(barberoId) {
    const contenedor = document.getElementById("citas-barbero-list");
    if (!contenedor) return;

    try {
        const response = await fetch(`http://127.0.0.1:8000/api/citas/barbero/${barberoId}/`);
        const citas = await response.json();

        contenedor.innerHTML = "";

        if (citas.length === 0) {
            contenedor.innerHTML = "<p style='text-align:center; color:#ccc; margin-top:20px; font-size: 18px;'>No tienes citas pendientes asignadas. ¡A descansar! ☕</p>";
            return;
        }

        citas.forEach(cita => {
            const precioFormat = parseInt(cita.precio).toLocaleString("es-CO");
            
            const fechaObj = new Date(cita.fecha + "T00:00:00");
            const dia = fechaObj.getDate().toString().padStart(2, '0');
            const mes = fechaObj.toLocaleString('es-ES', { month: 'short' }).toUpperCase();
            
            const articulo = document.createElement("article");
            articulo.className = "appointment-item"; 
            articulo.innerHTML = `
                <div class="appointment-calendar">
                    <span>${mes}</span>
                    <strong>${dia}</strong>
                </div>
                <div class="appointment-details">
                    <div class="appointment-title">
                        <div>
                            <h3>${cita.servicio}</h3>
                            <span class="appointment-status">⏳ PENDIENTE</span>
                        </div>
                        <strong class="appointment-price">$${precioFormat}</strong>
                    </div>
                    <div class="appointment-data">
                        <span style="color: #cda45e;">👤 Cliente: <strong>${cita.cliente}</strong></span>
                        <span>🕐 Hora: <strong>${cita.hora_inicio}</strong></span>
                    </div>
                    <div class="appointment-actions" style="margin-top: 15px; display: flex; gap: 10px;">
                        <button onclick="actualizarEstadoCita(${cita.id_cita}, 'ATENDIDA')" style="background-color: #28a745; color: white; border: none; padding: 10px 18px; font-weight: bold; border-radius: 5px; cursor: pointer;">
                            Atendida
                        </button>
                        <button onclick="actualizarEstadoCita(${cita.id_cita}, 'NO ASISTIO')" style="background-color: #dc3545; color: white; border: none; padding: 10px 18px; font-weight: bold; border-radius: 5px; cursor: pointer;">
                            No asistió
                        </button>
                    </div>
                </div>
            `;
            contenedor.appendChild(articulo);
        });
    } catch (error) {
        console.error("Error cargando agenda:", error);
        contenedor.innerHTML = "<p>Error de conexión con la base de datos.</p>";
    }
}

/**
 * Marca una cita como ATENDIDA o NO ASISTIO tras confirmar, y refresca la
 * agenda y el historial.
 * @param {number} idCita - Id de la cita a cerrar.
 * @param {string} nuevoEstado - 'ATENDIDA' o 'NO ASISTIO'.
 */
async function actualizarEstadoCita(idCita, nuevoEstado) {
    const mensaje = nuevoEstado === 'ATENDIDA'
        ? "¿Confirmas que el cliente ya fue atendido?"
        : "¿Confirmas que el cliente NO asistió a la cita?";

    if (!confirm(mensaje)) return;

    try {
        const response = await fetch(`http://127.0.0.1:8000/api/citas/completar/${idCita}/`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: nuevoEstado })
        });

        if (response.ok) {
            alert(`Cita marcada como ${nuevoEstado}.`);
            if (response.ok) {
                alert(`Cita marcada como ${nuevoEstado}.`);
                const barberoId = localStorage.getItem("barbero_id");
                cargarCitasBarbero(barberoId);
                cargarHistorialBarbero(barberoId);
            }
            cargarCitasBarbero(localStorage.getItem("barbero_id"));
        } else {
            const data = await response.json();
            alert("No se pudo actualizar: " + (data.error || "Error en el servidor."));
        }
    } catch (error) {
        console.error(error);
        alert("Error de conexión.");
    }
}

/**
 * Conecta los botones de mes anterior/siguiente para navegar el historial,
 * ajustando el cambio de año al cruzar diciembre/enero.
 * @param {number|string} barberoId - Id del barbero logueado.
 */
function configurarNavegacionMeses(barberoId) {
    const btnAnterior = document.getElementById("btn-mes-anterior");
    const btnSiguiente = document.getElementById("btn-mes-siguiente");

    if (btnAnterior) {
        btnAnterior.addEventListener("click", () => {
            mesSeleccionado--;
            if (mesSeleccionado < 1) {
                mesSeleccionado = 12;
                anioSeleccionado--;
            }
            cargarHistorialBarbero(barberoId);
        });
    }

    if (btnSiguiente) {
        btnSiguiente.addEventListener("click", () => {
            mesSeleccionado++;
            if (mesSeleccionado > 12) {
                mesSeleccionado = 1;
                anioSeleccionado++;
            }
            cargarHistorialBarbero(barberoId);
        });
    }
}

/**
 * Carga el historial mensual del barbero (según mes/año seleccionados),
 * actualiza las tarjetas de resumen y lista las citas ya cerradas.
 * @param {number|string} barberoId - Id del barbero logueado.
 */
async function cargarHistorialBarbero(barberoId) {
    const labelMes = document.getElementById("mes-actual-label");
    const contenedor = document.getElementById("historial-barbero-list");
    if (!contenedor) return;

    if (labelMes) {
        labelMes.textContent = `${NOMBRES_MESES[mesSeleccionado - 1]} ${anioSeleccionado}`;
    }

    try {
        const response = await fetch(
            `http://127.0.0.1:8000/api/citas/barbero/${barberoId}/historial/?mes=${mesSeleccionado}&anio=${anioSeleccionado}`
        );
        const data = await response.json();

        // Actualizar tarjetas de resumen
        document.getElementById("resumen-ingresos").textContent = `$${data.resumen.total_ingresos.toLocaleString("es-CO")}`;
        document.getElementById("resumen-atendidas").textContent = data.resumen.atendidas;
        document.getElementById("resumen-no-asistio").textContent = data.resumen.no_asistio;

        contenedor.innerHTML = "";

        if (data.citas.length === 0) {
            contenedor.innerHTML = `<p style="text-align:center; color:#888; margin-top:20px;">No hay registros cerrados en ${NOMBRES_MESES[mesSeleccionado - 1]} ${anioSeleccionado}.</p>`;
            return;
        }

        data.citas.forEach(cita => {
            const precioFormat = cita.precio.toLocaleString("es-CO");
            const fechaObj = new Date(cita.fecha + "T00:00:00");
            const dia = fechaObj.getDate().toString().padStart(2, '0');
            const mesCorto = fechaObj.toLocaleString('es-ES', { month: 'short' }).toUpperCase();

            const esAtendida = cita.estado === 'ATENDIDA';
            const colorBadge = esAtendida ? '#28a745' : '#dc3545';
            const iconoEstado = esAtendida ? 'ATENDIDA' : 'NO ASISTIÓ';

            const articulo = document.createElement("article");
            articulo.className = "appointment-item";
            articulo.style.opacity = "0.9";
            articulo.innerHTML = `
                <div class="appointment-calendar">
                    <span>${mesCorto}</span>
                    <strong>${dia}</strong>
                </div>
                <div class="appointment-details">
                    <div class="appointment-title">
                        <div>
                            <h3>${cita.servicio}</h3>
                            <span class="appointment-status" style="color: ${colorBadge}; font-weight: bold;">${iconoEstado}</span>
                        </div>
                        <strong class="appointment-price" style="color: ${esAtendida ? '#cda45e' : '#777'}; text-decoration: ${esAtendida ? 'none' : 'line-through'};">
                            $${precioFormat}
                        </strong>
                    </div>
                    <div class="appointment-data">
                        <span>Cliente: <strong>${cita.cliente}</strong></span>
                        <span>Hora: <strong>${cita.hora_inicio}</strong></span>
                    </div>
                </div>
            `;
            contenedor.appendChild(articulo);
        });
    } catch (error) {
        console.error("Error cargando historial del barbero:", error);
        contenedor.innerHTML = "<p style='color:#dc3545; text-align:center;'>Error al cargar el historial mensual.</p>";
    }
}