/**
 * agenda.js — Flujo de agendamiento de citas (cliente).
 *
 * Carga los servicios y barberos desde la API, deja elegir fecha y hora
 * (consultando las horas ya ocupadas del barbero para deshabilitarlas), va
 * armando el objeto `appointment` con la selección y, al confirmar, envía la
 * cita a `POST /api/citas/crear/`.
 */

// ===============================
// DATOS DE LA CITA
// ===============================
// Acumula la selección actual del usuario a medida que avanza por el flujo.
let appointment = {
    service: null,
    servicio_id: null,
    barber: null,
    barbero_id: null,
    date: null,
    time: null,
    price: 0
};

// ===============================
// ELEMENTOS DEL HTML ESTÁTICOS
// ===============================
const timeOptions = document.querySelectorAll(".time-options button");
const dateInput = document.querySelector(".date-input");
const summaries = document.querySelectorAll(".summary-item strong");
const serviceSummary = summaries[0];
const barberSummary = summaries[1];
const dateSummary = summaries[2];
const timeSummary = summaries[3];
const totalSummary = document.querySelector(".summary-total strong");
const confirmButton = document.querySelector(".confirm-button");

const servicesContainer = document.querySelector(".service-options");
const barbersContainer = document.querySelector(".barber-options");

// ===============================
// 1. CARGAR SERVICIOS DESDE DJANGO
// ===============================
/**
 * Pide los servicios a la API y pinta un botón por cada uno. Al hacer clic,
 * marca el servicio como seleccionado y actualiza el resumen y el total.
 */
async function cargarServicios() {
    try {
        const response = await fetch('http://127.0.0.1:8000/api/servicios/');
        const servicios = await response.json();
        servicesContainer.innerHTML = ''; 
        
        servicios.forEach(servicio => {
            const precioFormat = parseInt(servicio.precio).toLocaleString("es-CO");
            const btn = document.createElement('button');
            btn.className = 'service-option';
            btn.innerHTML = `
                <div>
                    <h3>${servicio.nombre}</h3>
                    <p>${servicio.descripcion || '1 hora'}</p>
                </div>
                <strong>$${precioFormat}</strong>
            `;
            
            btn.addEventListener("click", () => {
                document.querySelectorAll(".service-option").forEach(item => item.classList.remove("selected"));
                btn.classList.add("selected");
                
                appointment.service = servicio.nombre;
                // Respaldo por si Django lo llama 'id' o 'id_servicio'
                appointment.servicio_id = servicio.id_servicio || servicio.id; 
                appointment.price = parseInt(servicio.precio);
                
                serviceSummary.textContent = servicio.nombre;
                totalSummary.textContent = `$${appointment.price.toLocaleString("es-CO")}`;
            });
            servicesContainer.appendChild(btn);
        });
    } catch (error) {
        console.error("Error cargando servicios:", error);
    }
}

// ===============================
// 2. CARGAR BARBEROS DESDE DJANGO
// ===============================
/**
 * Pide los barberos a la API y pinta un botón por cada uno (con sus
 * iniciales como avatar). Al seleccionar uno, revisa su disponibilidad.
 */
async function cargarBarberos() {
    try {
        const response = await fetch('http://127.0.0.1:8000/api/barberos/');
        const barberos = await response.json();
        barbersContainer.innerHTML = ''; 
        
        barberos.forEach(barbero => {
            const iniciales = barbero.nombre.split(' ').map(n => n[0]).join('').substring(0, 2);
            const btn = document.createElement('button');
            btn.className = 'barber-option';
            btn.innerHTML = `
                <div class="barber-avatar">${iniciales}</div>
                <div>
                    <h3>${barbero.nombre}</h3>
                    <p>${barbero.experiencia || 'Barbero profesional'}</p>
                </div>
            `;
            
            btn.addEventListener("click", () => {
                document.querySelectorAll(".barber-option").forEach(item => item.classList.remove("selected"));
                btn.classList.add("selected");
                
                appointment.barber = barbero.nombre;
                appointment.barbero_id = barbero.id_barbero || barbero.id;
                barberSummary.textContent = barbero.nombre;
                verificarDisponibilidad();
            });
            barbersContainer.appendChild(btn);
        });
    } catch (error) {
        console.error("Error cargando barberos:", error);
    }
}

// Inicializar funciones
document.addEventListener("DOMContentLoaded", () => {
    verificarSesionNavbar();
    cargarServicios();
    cargarBarberos();
});

// ===============================
// VERIFICAR SESIÓN EN EL NAVBAR
// ===============================
/**
 * Si hay un cliente con sesión iniciada, reemplaza los botones del navbar por
 * un saludo, el acceso al perfil y el botón de cerrar sesión.
 */
function verificarSesionNavbar() {
    const navButtons = document.querySelector(".nav-buttons");
    if (!navButtons) return;

    const clienteId = localStorage.getItem("cliente_id");
    const clienteNombre = localStorage.getItem("cliente_nombre");

    if (clienteId) {
        const nombreCorto = clienteNombre ? clienteNombre.split(" ")[0] : "Perfil";

        navButtons.innerHTML = `
            <span style="color: #ccc; margin-right: 20px; font-size: 14px;">Hola, ${nombreCorto}</span>
            <a href="perfil.html" class="btn-login">Mi perfil</a>
            <button id="btn-logout" class="btn-secondary" style="margin-right: 15px; cursor: pointer; background: transparent;">Cerrar sesión</button>
        `;

        document.getElementById("btn-logout").addEventListener("click", () => {
            localStorage.removeItem("cliente_id");
            localStorage.removeItem("cliente_nombre");
            window.location.href = "../index.html"; // Al cerrar sesión, lo devolvemos al inicio
        });
    }
}

// ===============================
// VERIFICAR DISPONIBILIDAD DE HORAS
// ===============================
/**
 * Consulta las horas ocupadas del barbero en la fecha elegida y deshabilita
 * esos botones de hora. Si la hora que el usuario tenía seleccionada quedó
 * ocupada, la limpia del resumen. No hace nada si falta barbero o fecha.
 */
async function verificarDisponibilidad() {
    if (!appointment.barbero_id || !appointment.date) return;

    try {
        const response = await fetch(`http://127.0.0.1:8000/api/citas/ocupadas/?barbero_id=${appointment.barbero_id}&fecha=${appointment.date}`);
        const horasOcupadas = await response.json(); // Ej: [9, 14]

        timeOptions.forEach(option => {
            // Guardamos el texto original la primera vez (ej. "14:00")
            if (!option.dataset.originalText) {
                option.dataset.originalText = option.textContent.trim();
            }

            const textoOriginal = option.dataset.originalText;
            const horaEntera = parseInt(textoOriginal.split(":")[0]);

            if (horasOcupadas.includes(horaEntera)) {
                option.disabled = true;
                option.classList.remove("selected");
                option.textContent = `${textoOriginal} (Ocupado)`;
                option.style.opacity = "0.45";
                option.style.cursor = "not-allowed";
                option.style.textDecoration = "line-through";

                // Si el usuario tenía seleccionada esa hora antes de cambiar de fecha/barbero, la limpiamos
                if (appointment.time === textoOriginal) {
                    appointment.time = null;
                    timeSummary.textContent = "Por definir";
                }
            } else {
                option.disabled = false;
                option.textContent = textoOriginal;
                option.style.opacity = "1";
                option.style.cursor = "pointer";
                option.style.textDecoration = "none";
            }
        });
    } catch (error) {
        console.error("Error verificando disponibilidad:", error);
    }
}

// ===============================
// SELECCIONAR FECHA
// ===============================
dateInput.addEventListener("change", () => {
    appointment.date = dateInput.value;
    if (appointment.date) {
        const date = new Date(appointment.date + "T00:00:00");
        const formattedDate = date.toLocaleDateString("es-CO", {day: "2-digit", month: "2-digit", year: "numeric"});
        dateSummary.textContent = formattedDate;

        verificarDisponibilidad(); // <-- Consulta horas al cambiar fecha
    }
});

// ===============================
// SELECCIONAR HORA
// ===============================
timeOptions.forEach(option => {
    option.addEventListener("click", () => {
        if (option.disabled) return; // Evita seleccionar botones bloqueados

        timeOptions.forEach(item => { item.classList.remove("selected"); });
        option.classList.add("selected");
        appointment.time = option.dataset.originalText || option.textContent.trim();
        timeSummary.textContent = appointment.time;
    });
});

// ===============================
// CONFIRMAR CITA (HACIA LA BD)
// ===============================
// Valida que la selección esté completa y que haya sesión, arma el JSON de la
// cita (convirtiendo la hora "14:00" al entero 14) y lo envía a la API.
confirmButton.addEventListener("click", async () => {
    // 1. Validar que todo esté lleno
    if (!appointment.servicio_id || !appointment.barbero_id || !appointment.date || !appointment.time) {
        alert("Por favor selecciona el servicio, barbero, fecha y horario.");
        console.log("Estado actual de la cita (faltan datos):", appointment); 
        return;
    }

    // 2. Extraer el número entero de la hora (ej. "14:00" -> 14)
    const horaEntera = parseInt(appointment.time.split(":")[0]);

    // 3. Preparar el JSON para Django
    const clienteId = localStorage.getItem("cliente_id");
    
    if (!clienteId) {
        alert("Debes iniciar sesión para agendar una cita.");
        window.location.href = "login.html";
        return;
    }

    const datosCita = {
        fecha: appointment.date,
        hora_inicio: horaEntera,
        servicio: appointment.servicio_id,
        barbero: appointment.barbero_id,
        cliente: parseInt(clienteId), // <- Toma el ID real del usuario logueado
        estado: 'PENDIENTE'
    };

    // 4. Enviar a PostgreSQL vía Django
    try {
        const response = await fetch('http://127.0.0.1:8000/api/citas/crear/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(datosCita)
        });

        if (response.ok) {
            alert(`¡Cita confirmada con éxito!\nTe esperamos el ${appointment.date} a las ${appointment.time}.`);
            window.location.href = "../index.html"; 
        } else {
            const errores = await response.json();
            console.error("Errores desde Django:", errores);
            alert(errores.error || "No se pudo agendar la cita. Verifica que la fecha y hora sean válidas.");
        }
    } catch (error) {
        console.error("Error de conexión:", error);
        alert("Hubo un error de conexión con el servidor.");
    }
});