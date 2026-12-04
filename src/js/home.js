import { usuarioAutenticado } from './main.js';
import {
    actualizarOrganizacionMia,
    crearOrganizacion,
    obtenerOrganizacionMia,
    obtenerResumenDashboard,
} from './datos.js';
import { ApiError } from './api.js';

const resumen = await obtenerResumenDashboard();
const usuarioActual = usuarioAutenticado;
const formatoNumero = new Intl.NumberFormat('es-MX');

document.getElementById('kilos-recuperados').textContent = formatoNumero.format(resumen.kilosRecuperados);
document.getElementById('familias-activas').textContent = formatoNumero.format(resumen.familiasBeneficiadas);
document.getElementById('donaciones-pendientes').textContent = formatoNumero.format(resumen.donacionesPendientes);
document.getElementById('productos-por-caducar').textContent = formatoNumero.format(resumen.productosPorCaducar);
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
const seccionOrganizacion = document.getElementById('organization-profile');
const feedbackOrganizacion = document.getElementById('organization-profile-feedback');

if (usuarioActual.role === 'organizacion') {
    seccionOrganizacion.hidden = false;
    let perfilExiste = false;

    try {
        const organizacion = await obtenerOrganizacionMia();
        formularioOrganizacion.elements.namedItem('nombreOrganizacion').value = organizacion.nombre_organizacion ?? '';
        formularioOrganizacion.elements.namedItem('tipoOrganizacion').value = organizacion.tipo_organizacion ?? '';
        formularioOrganizacion.elements.namedItem('responsable').value = organizacion.responsable ?? '';
        formularioOrganizacion.elements.namedItem('direccion').value = organizacion.direccion ?? '';
        perfilExiste = true;
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
            feedbackOrganizacion.textContent = 'Completa estos datos para crear el perfil de tu organización.';
            feedbackOrganizacion.hidden = false;
        } else {
            feedbackOrganizacion.textContent = error instanceof Error
                ? error.message
                : 'No se pudo cargar el perfil de la organización.';
            feedbackOrganizacion.hidden = false;
        }
    }

    formularioOrganizacion.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (!formularioOrganizacion.reportValidity()) return;

        const boton = formularioOrganizacion.querySelector('[type="submit"]');
        boton.disabled = true;
        feedbackOrganizacion.hidden = true;
        const datos = Object.fromEntries(new FormData(formularioOrganizacion));

        try {
            if (perfilExiste) {
                await actualizarOrganizacionMia(datos);
            } else {
                await crearOrganizacion(datos);
                perfilExiste = true;
            }
            feedbackOrganizacion.textContent = 'El perfil de organización se guardó correctamente.';
            feedbackOrganizacion.hidden = false;
        } catch (error) {
            feedbackOrganizacion.textContent = error instanceof Error
                ? error.message
                : 'No se pudo guardar el perfil de la organización.';
            feedbackOrganizacion.hidden = false;
        } finally {
            boton.disabled = false;
        }
    });
}

const sidebarToggle = document.getElementById('toggle-sidebar-btn');
sidebarToggle.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('home-layout--sidebar-collapsed');
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', collapsed ? 'Expandir menú' : 'Contraer menú');
    sidebarToggle.firstElementChild.textContent = collapsed ? '›' : '‹';
});
