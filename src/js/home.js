import { usuarioAutenticado } from './main.js';
import {
    actualizarOrganizacionMia,
    crearOrganizacion,
    obtenerOrganizacionMia,
    actualizarBeneficiarioMio,
    crearBeneficiarioMio,
    obtenerBeneficiarioMio,
    actualizarComercioMio,
    crearComercioMio,
    obtenerComercioMio,
    obtenerResumenDashboard,
} from './datos.js';
import { ApiError } from './api.js';

const resumen = await obtenerResumenDashboard();
const usuarioActual = usuarioAutenticado;
const formatoNumero = new Intl.NumberFormat('es-MX');

const metricas = [
    ['home-stat-kilos', 'kilos-recuperados', resumen.kilosRecuperados],
    ['home-stat-families', 'familias-activas', resumen.familiasBeneficiadas],
    ['home-stat-donations', 'donaciones-pendientes', resumen.donacionesPendientes],
    ['home-stat-expiring', 'productos-por-caducar', resumen.productosPorCaducar],
];
for (const [contenedorId, valorId, valor] of metricas) {
    document.getElementById(contenedorId).hidden = valor === null;
    if (valor !== null) document.getElementById(valorId).textContent = formatoNumero.format(valor);
}
const metricasDisponibles = metricas.some(([, , valor]) => valor !== null);
const avisoMetricas = document.getElementById('dashboard-metrics-note');
avisoMetricas.textContent = metricasDisponibles
    ? 'Los indicadores se calculan con los datos disponibles para tu rol.'
    : 'No hay indicadores disponibles para este rol.';
avisoMetricas.hidden = false;
const ahora = new Date();
const hora = ahora.getHours();
const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
const nombre = usuarioActual.nombre.trim().split(/\s+/)[0];
const fecha = new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
}).format(ahora);

document.getElementById('dashboard-greeting').textContent = `${saludo}, ${nombre}`;
document.getElementById('dashboard-date').textContent = fecha;

const formularioOrganizacion = document.getElementById('organization-profile-form');
const formularioBeneficiario = document.getElementById('beneficiary-profile-form');
const formularioComercio = document.getElementById('commerce-profile-form');
const seccionOrganizacion = document.getElementById('organization-profile');
const feedbackOrganizacion = document.getElementById('organization-profile-feedback');

function mostrarFeedbackPerfil(mensaje, esError = false) {
    feedbackOrganizacion.textContent = mensaje;
    feedbackOrganizacion.hidden = false;
    feedbackOrganizacion.style.color = esError ? 'var(--color-danger, #b42318)' : '';
}

function cargarFormularioPerfil(formulario, perfil) {
    for (const [campo, valor] of Object.entries(perfil)) {
        const entrada = formulario.elements.namedItem(campo);
        if (entrada && valor !== null && valor !== undefined) entrada.value = String(valor);
    }
}

function obtenerDatosPerfil(formulario) {
    const datos = Object.fromEntries(new FormData(formulario));
    if (datos.numeroIntegrantes !== undefined) datos.numeroIntegrantes = Number(datos.numeroIntegrantes);
    if (datos.idColonia === '') delete datos.idColonia;
    else if (datos.idColonia !== undefined) datos.idColonia = Number(datos.idColonia);
    return datos;
}

async function configurarFormularioPerfil({ formulario, obtener, crear, actualizar, mensajeSinPerfil }) {
    seccionOrganizacion.hidden = false;
    formulario.hidden = false;
    const boton = formulario.querySelector('[type="submit"]');
    boton.disabled = true;
    let perfilExiste = false;

    try {
        cargarFormularioPerfil(formulario, await obtener());
        perfilExiste = true;
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
            mostrarFeedbackPerfil(mensajeSinPerfil);
        } else {
            mostrarFeedbackPerfil(error instanceof Error ? error.message : 'No se pudo cargar el perfil.', true);
            return;
        }
    } finally {
        boton.disabled = false;
    }

    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (!formulario.reportValidity()) return;
        boton.disabled = true;
        boton.textContent = 'Guardando...';
        feedbackOrganizacion.hidden = true;
        try {
            const datos = obtenerDatosPerfil(formulario);
            if (perfilExiste) await actualizar(datos);
            else {
                await crear(datos);
                perfilExiste = true;
            }
            mostrarFeedbackPerfil('El perfil se guardó correctamente.');
        } catch (error) {
            mostrarFeedbackPerfil(error instanceof Error ? error.message : 'No se pudo guardar el perfil.', true);
        } finally {
            boton.disabled = false;
            boton.textContent = 'Guardar perfil';
        }
    });
}

if (usuarioActual.role === 'beneficiario') {
    await configurarFormularioPerfil({
        formulario: formularioBeneficiario,
        obtener: obtenerBeneficiarioMio,
        crear: crearBeneficiarioMio,
        actualizar: actualizarBeneficiarioMio,
        mensajeSinPerfil: 'Esta cuenta todavía no tiene un perfil de beneficiario. Completa los datos para crearlo.',
    });
} else if (usuarioActual.role === 'comercio') {
    await configurarFormularioPerfil({
        formulario: formularioComercio,
        obtener: obtenerComercioMio,
        crear: crearComercioMio,
        actualizar: actualizarComercioMio,
        mensajeSinPerfil: 'Esta cuenta todavía no tiene un perfil de comercio. Completa los datos para crearlo.',
    });
} else if (usuarioActual.role === 'organizacion') {
    await configurarFormularioPerfil({
        formulario: formularioOrganizacion,
        obtener: obtenerOrganizacionMia,
        crear: crearOrganizacion,
        actualizar: actualizarOrganizacionMia,
        mensajeSinPerfil: 'Completa estos datos para crear el perfil de tu organización.',
    });
    if (usuarioActual.estadoOrganizacion !== 'activo') {
        mostrarFeedbackPerfil(usuarioActual.estadoOrganizacion === 'pendiente'
            ? 'La organización está pendiente de validación. Sus funciones estarán disponibles cuando sea activada.'
            : 'Completa el perfil de tu organización para continuar.');
    }
}

if (window.location.hash === '#organization-profile' && !seccionOrganizacion.hidden) {
    requestAnimationFrame(() => seccionOrganizacion.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

const sidebarToggle = document.getElementById('toggle-sidebar-btn');
sidebarToggle.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('home-layout--sidebar-collapsed');
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', collapsed ? 'Expandir menú' : 'Contraer menú');
    sidebarToggle.firstElementChild.textContent = collapsed ? '›' : '‹';
});
