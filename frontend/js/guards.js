// ===============================
// GUARDS DE RUTA POR ROL
// ===============================
// Protege las páginas de cada panel. Si no hay una sesión válida para el
// rol requerido, redirige al login. Incluye utilidades de cierre de sesión.
//
// Uso en cada panel protegido (al final del <body> o en su JS):
//   verificarSesion("admin");          // ADMIN
//   verificarSesion("recepcionista");  // RECEPCIONISTA
//
// Opcionalmente, conecta un botón de logout:
//   configurarLogout("btn-logout", "admin");

// Config por rol: claves de localStorage y página de login a la que volver.
const ROLES_CONFIG = {
    admin: {
        idKey: "admin_id",
        nombreKey: "admin_nombre",
        login: "login.html",
    },
    recepcionista: {
        idKey: "recepcionista_id",
        nombreKey: "recepcionista_nombre",
        login: "login.html",
    },
    barbero: {
        idKey: "barbero_id",
        nombreKey: "barbero_nombre",
        login: "login.html",
    },
    analista: {
        idKey: "analista_id",
        nombreKey: "analista_nombre",
        login: "login.html",
    },
    cliente: {
        idKey: "cliente_id",
        nombreKey: "cliente_nombre",
        login: "pages/login.html",
    },
};

/**
 * Verifica que exista una sesión válida para el rol indicado.
 * Si no existe, redirige al login y devuelve null.
 * Si existe, devuelve { id, nombre }.
 */
function verificarSesion(rol) {
    const config = ROLES_CONFIG[rol];
    if (!config) {
        console.error(`Rol desconocido en guard: ${rol}`);
        return null;
    }

    const id = localStorage.getItem(config.idKey);
    const nombre = localStorage.getItem(config.nombreKey);

    if (!id) {
        window.location.href = config.login;
        return null;
    }

    return { id, nombre };
}

/**
 * Limpia la sesión del rol y redirige a la página pública (o al destino dado).
 */
function cerrarSesion(rol, destino = "../index.html") {
    const config = ROLES_CONFIG[rol];
    if (config) {
        localStorage.removeItem(config.idKey);
        localStorage.removeItem(config.nombreKey);
    }
    window.location.href = destino;
}

/**
 * Conecta un botón de logout por id al cierre de sesión del rol.
 */
function configurarLogout(botonId, rol, destino = "../index.html") {
    const boton = document.getElementById(botonId);
    if (boton) {
        boton.addEventListener("click", () => cerrarSesion(rol, destino));
    }
}