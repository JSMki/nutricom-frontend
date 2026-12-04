import { usuarioAutenticado } from './main.js';
import { actualizarEstadoOrganizacion, obtenerOrganizacionesPendientes } from './datos.js';
import { crearPaginacion } from './paginacion.js';

const lista = document.getElementById('organizations-list');
const paginacionOrganizaciones = crearPaginacion(lista, 'organizaciones');
const feedback = document.getElementById('organizations-feedback');
const botonActualizar = document.getElementById('organizations-refresh');
let organizaciones = [];

const sidebarToggle = document.getElementById('toggle-sidebar-btn');
sidebarToggle?.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('home-layout--sidebar-collapsed');
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', collapsed ? 'Expandir menú' : 'Contraer menú');
    if (sidebarToggle.firstElementChild) {
        sidebarToggle.firstElementChild.textContent = collapsed ? '›' : '‹';
    }
});

function mostrarFeedback(mensaje, esError = false) {
    feedback.hidden = !mensaje;
    feedback.textContent = mensaje;
    feedback.classList.toggle('organizations-review__feedback--error', esError);
}

function crearDato(etiqueta, valor) {
    const contenedor = document.createElement('div');
    const titulo = document.createElement('dt');
    const detalle = document.createElement('dd');
    titulo.textContent = etiqueta;
    detalle.textContent = valor || '—';
    contenedor.append(titulo, detalle);
    return contenedor;
}

function renderizar() {
    if (organizaciones.length === 0) {
        paginacionOrganizaciones.paginar([], renderizar);
        const vacio = document.createElement('p');
        vacio.className = 'organizations-review__message';
        vacio.textContent = 'No hay organizaciones pendientes de validación.';
        lista.replaceChildren(vacio);
        return;
    }

    const visibles = paginacionOrganizaciones.paginar(organizaciones, renderizar);
    const tarjetas = visibles.map(organizacion => {
        const tarjeta = document.createElement('article');
        tarjeta.className = 'organizations-review__card';

        const informacion = document.createElement('div');
        const nombre = document.createElement('h2');
        nombre.className = 'organizations-review__name';
        nombre.textContent = organizacion.nombre_organizacion || 'Organización sin nombre';

        const detalles = document.createElement('dl');
        detalles.className = 'organizations-review__details';
        detalles.append(
            crearDato('Tipo', organizacion.tipo_organizacion),
            crearDato('Responsable', organizacion.responsable),
            crearDato('Dirección', organizacion.direccion),
            crearDato('Correo', organizacion.correo ?? organizacion.email),
            crearDato('Teléfono', organizacion.telefono),
        );
        informacion.append(nombre, detalles);

        const acciones = document.createElement('div');
        acciones.className = 'organizations-review__actions';
        const aprobar = document.createElement('button');
        aprobar.type = 'button';
        aprobar.className = 'organizations-review__action organizations-review__action--approve';
        aprobar.textContent = 'Aprobar';
        aprobar.addEventListener('click', () => cambiarEstado(organizacion, 'activo', aprobar, rechazar));

        const rechazar = document.createElement('button');
        rechazar.type = 'button';
        rechazar.className = 'organizations-review__action';
        rechazar.textContent = 'Rechazar';
        rechazar.addEventListener('click', () => cambiarEstado(organizacion, 'rechazado', aprobar, rechazar));

        acciones.append(aprobar, rechazar);
        tarjeta.append(informacion, acciones);
        return tarjeta;
    });
    lista.replaceChildren(...tarjetas);
}

async function cargarOrganizaciones() {
    botonActualizar.disabled = true;
    lista.replaceChildren(Object.assign(document.createElement('p'), {
        className: 'organizations-review__message',
        textContent: 'Cargando organizaciones pendientes...',
    }));
    try {
        organizaciones = await obtenerOrganizacionesPendientes();
        renderizar();
        mostrarFeedback('');
    } catch (error) {
        paginacionOrganizaciones.limpiar();
        lista.replaceChildren();
        mostrarFeedback(error instanceof Error
            ? error.message
            : 'No se pudieron cargar las organizaciones pendientes.', true);
    } finally {
        botonActualizar.disabled = false;
    }
}

async function cambiarEstado(organizacion, estado, aprobar, rechazar) {
    const nombre = organizacion.nombre_organizacion || 'esta organización';
    if (estado === 'rechazado' && !window.confirm(`¿Rechazar el perfil de ${nombre}?`)) return;

    aprobar.disabled = true;
    rechazar.disabled = true;
    mostrarFeedback('');
    try {
        await actualizarEstadoOrganizacion(organizacion.id_organizacion, estado);
        mostrarFeedback(estado === 'activo'
            ? 'La organización fue aprobada y ya puede usar las funciones habilitadas para organizaciones activas.'
            : 'La organización fue rechazada.');
        await cargarOrganizaciones();
    } catch (error) {
        mostrarFeedback(error instanceof Error
            ? error.message
            : 'No se pudo actualizar el estado de la organización.', true);
    } finally {
        aprobar.disabled = false;
        rechazar.disabled = false;
    }
}

if (usuarioAutenticado?.role !== 'admin') {
    window.location.replace('./home.html');
} else {
    botonActualizar.addEventListener('click', cargarOrganizaciones);
    await cargarOrganizaciones();
}
