/**
 * reportes.js — Panel de analista (reportes).
 *
 * Genera un reporte financiero por mes y año: KPIs de ingresos y citas
 * atendidas, una tabla de productos (stock, unidades vendidas e ingresos) y
 * el detalle de ventas del periodo. Accesible para los roles ANALISTA y ADMIN.
 */

// ===============================
// PANEL DE ANALISTA / REPORTES
// ===============================
const API = "http://127.0.0.1:8000/api";

const NOMBRES_MESES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

document.addEventListener("DOMContentLoaded", () => {
    verificarSesionAnalista();
});

/** Permite el acceso a ANALISTA o ADMIN; si no hay sesión, redirige al login. */
function verificarSesionAnalista() {
    // Permitimos acceso a ANALISTA o ADMIN (el admin también ve reportes)
    const idAnalista = localStorage.getItem("analista_id");
    const idAdmin = localStorage.getItem("admin_id");
    const id = idAnalista || idAdmin;

    if (!id) {
        window.location.href = "login.html";
        return;
    }

    const nombre = localStorage.getItem("analista_nombre") || localStorage.getItem("admin_nombre") || "Analista";
    document.getElementById("nombre-analista").textContent = "📊 Hola, " + nombre.split(" ")[0];

    document.getElementById("btn-logout-analista").addEventListener("click", () => {
        localStorage.removeItem("analista_id");
        localStorage.removeItem("analista_nombre");
        window.location.href = "../index.html";
    });

    inicializar();
}

/** Llena el selector de meses, fija el mes/año actuales y genera el primer reporte. */
function inicializar() {
    const hoy = new Date();
    const selMes = document.getElementById("filtro-mes");
    NOMBRES_MESES.forEach((nombre, i) => {
        const opt = document.createElement("option");
        opt.value = i + 1;
        opt.textContent = nombre;
        selMes.appendChild(opt);
    });
    selMes.value = hoy.getMonth() + 1;
    document.getElementById("filtro-anio").value = hoy.getFullYear();

    document.getElementById("btn-generar").addEventListener("click", generarReporte);
    generarReporte();
}

/** Pide el reporte del mes/año seleccionados a la API y pinta KPIs y tablas. */
async function generarReporte() {
    const mes = document.getElementById("filtro-mes").value;
    const anio = document.getElementById("filtro-anio").value;

    try {
        const res = await fetch(`${API}/reportes/general/?mes=${mes}&anio=${anio}`);
        const data = await res.json();

        if (!res.ok) {
            alert("No se pudo generar el reporte: " + (data.error || "error"));
            return;
        }

        // KPIs
        document.getElementById("kpi-ingresos").textContent =
            "$" + parseInt(data.ingresos_ventas).toLocaleString("es-CO");
        document.getElementById("kpi-citas").textContent = data.total_citas_atendidas;

        renderReporteProductos(data.reporte_productos);
        renderVentasDetalladas(data.ventas_detalladas);
    } catch (e) {
        console.error(e);
        alert("Error de conexión con el servidor.");
    }
}

/**
 * Crea una tabla con el encabezado dado y estilos del panel.
 * @param {string[]} headers - Títulos de columna.
 * @returns {HTMLTableElement} La tabla con su thead listo.
 */
function tablaBase(headers) {
    const tabla = document.createElement("table");
    tabla.style.cssText = "width:100%; border-collapse:collapse; color:#fff; font-size:14px;";
    const thead = document.createElement("thead");
    const trh = document.createElement("tr");
    headers.forEach(h => {
        const th = document.createElement("th");
        th.textContent = h;
        th.style.cssText = "text-align:left; padding:10px; border-bottom:2px solid #cda45e; color:#cda45e;";
        trh.appendChild(th);
    });
    thead.appendChild(trh);
    tabla.appendChild(thead);
    return tabla;
}

/**
 * Añade una celda (td) a una fila.
 * @param {HTMLTableRowElement} tr - Fila destino.
 * @param {*} valor - Contenido de la celda.
 * @param {string} [extra] - CSS adicional opcional.
 */
function celda(tr, valor, extra = "") {
    const td = document.createElement("td");
    td.textContent = valor;
    td.style.cssText = "padding:10px; border-bottom:1px solid #333;" + extra;
    tr.appendChild(td);
}

/** Pinta la tabla de productos con stock, unidades vendidas e ingresos. @param {Array} productos */
function renderReporteProductos(productos) {
    const cont = document.getElementById("reporte-productos");
    cont.innerHTML = "";

    if (!productos || !productos.length) {
        cont.innerHTML = "<p style='color:#888;'>Sin datos de productos.</p>";
        return;
    }

    const tabla = tablaBase(["Producto", "Stock", "Precio", "Unidades vendidas", "Ingresos"]);
    const tbody = document.createElement("tbody");

    productos.forEach(p => {
        const tr = document.createElement("tr");
        celda(tr, p.producto);
        celda(tr, p.stock);
        celda(tr, "$" + parseInt(p.precio).toLocaleString("es-CO"));
        celda(tr, p.unidades_vendidas);
        celda(tr, "$" + parseInt(p.ingresos).toLocaleString("es-CO"), "color:#cda45e;");
        tbody.appendChild(tr);
    });

    tabla.appendChild(tbody);
    cont.appendChild(tabla);
}

/** Pinta la tabla con el detalle línea a línea de las ventas del periodo. @param {Array} ventas */
function renderVentasDetalladas(ventas) {
    const cont = document.getElementById("ventas-detalladas");
    cont.innerHTML = "";

    if (!ventas || !ventas.length) {
        cont.innerHTML = "<p style='color:#888;'>No hay ventas en este periodo.</p>";
        return;
    }

    const tabla = tablaBase(["# Venta", "Fecha", "Cliente", "Producto", "Cant.", "P. Unit.", "Subtotal", "Pago", "Entrega"]);
    const tbody = document.createElement("tbody");

    ventas.forEach(v => {
        const tr = document.createElement("tr");
        celda(tr, v.id_venta);
        celda(tr, v.fecha);
        celda(tr, v.cliente);
        celda(tr, v.producto);
        celda(tr, v.cantidad);
        celda(tr, "$" + parseInt(v.precio_unitario).toLocaleString("es-CO"));
        celda(tr, "$" + parseInt(v.subtotal).toLocaleString("es-CO"), "color:#cda45e;");
        celda(tr, v.metodo_pago);
        celda(tr, v.modalidad_entrega);
        tbody.appendChild(tr);
    });

    tabla.appendChild(tbody);
    cont.appendChild(tabla);
}