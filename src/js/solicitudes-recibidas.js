import { usuarioAutenticado } from './main.js';
import {
    atenderSiguienteSolicitud,
    obtenerSolicitudesRecibidas,
} from './datos.js';
import { crearPaginacion } from './paginacion.js';

const cuerpoTabla = document.getElementById('requests-table-body');
const paginacionSolicitudes = crearPaginacion(
    cuerpoTabla.closest('.received-page__table-wrap'),
    'solicitudes',
);
const busqueda = document.getElementById('requests-search');
const filtroEstado = document.getElementById('requests-status');
const contador = document.getElementById('requests-count');
const feedback = document.getElementById('requests-feedback');
const dialogo = document.getElementById('request-detail');
const detalleTitulo = document.getElementById('request-detail-title');
const detalleMeta = document.getElementById('request-detail-meta');
const detalleAlimentos = document.getElementById('request-detail-foods');
const entregaInfo = document.getElementById('request-delivery-info');
const entregaCopy = document.getElementById('request-delivery-copy');
const detalleFeedback = document.getElementById('request-detail-feedback');
const botonAtenderSiguiente = document.getElementById('requests-serve-next');
const organizacionActiva = usuarioAutenticado?.estadoOrganizacion === 'activo';
let solicitudes = [];
let solicitudActual = null;
let estadoCarga = 'cargando';
let errorCarga = '';

const sidebarToggle = document.getElementById('toggle-sidebar-btn');
sidebarToggle?.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('home-layout--sidebar-collapsed');
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', collapsed ? 'Expandir menú' : 'Contraer menú');
    if (sidebarToggle.firstElementChild) {
        sidebarToggle.firstElementChild.textContent = collapsed ? '›' : '‹';
    }
});

function crearElemento(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    if (texto !== undefined) elemento.textContent = String(texto);
    return elemento;
}

function normalizar(valor) {
    return String(valor ?? '').trim().toLocaleLowerCase('es-MX')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function formatearFecha(valor) {
    if (!valor) return '—';
    const texto = String(valor);
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(texto) ? new Date(`${texto}T00:00:00`) : new Date(texto);
    if (Number.isNaN(fecha.getTime())) return '—';
    return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(fecha);
}

function folio(solicitud) {
    return solicitud.folio ?? `SOL-${String(solicitud.id_solicitud).padStart(4, '0')}`;
}

function estadoClase(estado) {
    const normalizado = normalizar(estado);
    return ['pendiente', 'atendida', 'entregada'].includes(normalizado)
        ? normalizado
        : '';
}

function prioridadClase(prioridad) {
    const normalizada = normalizar(prioridad);
    return ['alta', 'media'].includes(normalizada) ? normalizada : '';
}

function nombreBeneficiario(solicitud) {
    return solicitud.nombre_beneficiario ?? 'Beneficiario no identificado';
}

function establecerFeedback(mensaje, error = false) {
    feedback.hidden = !mensaje;
    feedback.textContent = mensaje;
    feedback.className = `received-page__feedback${error ? ' received-page__feedback--error' : ''}`;
}

function mostrarMensaje(mensaje) {
    const fila = document.createElement('tr');
    const celda = crearElemento('td', 'received-page__message', mensaje);
    celda.colSpan = 8;
    fila.appendChild(celda);
    cuerpoTabla.replaceChildren(fila);
}

function crearDato(contenedor, etiqueta, valor) {
    const dato = document.createElement('div');
    dato.append(
        crearElemento('dt', '', etiqueta),
        crearElemento('dd', '', valor || '—'),
    );
    contenedor.appendChild(dato);
}

function abrirDetalle(solicitud) {
    solicitudActual = solicitud;
    detalleTitulo.textContent = folio(solicitud);
    detalleMeta.replaceChildren();
    crearDato(detalleMeta, 'Beneficiario', nombreBeneficiario(solicitud));
    crearDato(detalleMeta, 'Correo', solicitud.beneficiario?.correo);
    crearDato(detalleMeta, 'Teléfono', solicitud.beneficiario?.telefono);
    crearDato(detalleMeta, 'Dirección', [solicitud.beneficiario?.direccion, solicitud.beneficiario?.colonia].filter(Boolean).join(', '));
    crearDato(detalleMeta, 'Fecha de solicitud', formatearFecha(solicitud.fecha_solicitud));
    crearDato(detalleMeta, 'Integrantes', solicitud.numero_integrantes);
    crearDato(detalleMeta, 'Prioridad', solicitud.prioridad);
    crearDato(detalleMeta, 'Estado', solicitud.estado);
    crearDato(detalleMeta, 'Motivo', solicitud.motivo);

    detalleAlimentos.replaceChildren();
    for (const alimento of solicitud.alimentos ?? []) {
        const fila = document.createElement('li');
        fila.append(
            crearElemento('span', '', alimento.nombre_alimento ?? 'Alimento'),
            crearElemento('span', '', `${Number(alimento.cantidad) || 0} ${alimento.unidad_medida ?? 'unidad'}`),
        );
        detalleAlimentos.appendChild(fila);
    }

    detalleFeedback.hidden = true;
    entregaInfo.hidden = !solicitud.entrega;
    if (solicitud.entrega) {
        entregaCopy.textContent = `${solicitud.entrega.estado}${solicitud.entrega.fecha_entrega ? ` · ${formatearFecha(solicitud.entrega.fecha_entrega)}` : ''}`;
    }
    dialogo.showModal();
}

function renderizar() {
    if (estadoCarga === 'cargando') {
        paginacionSolicitudes.limpiar();
        contador.textContent = 'Cargando solicitudes...';
        mostrarMensaje('Cargando solicitudes...');
        return;
    }
    if (estadoCarga === 'error') {
        paginacionSolicitudes.limpiar();
        contador.textContent = 'No disponible';
        mostrarMensaje(errorCarga);
        return;
    }

    const termino = normalizar(busqueda.value);
    const estadoSeleccionado = normalizar(filtroEstado.value);
    const filtradas = solicitudes.filter(solicitud => {
        const estado = normalizar(solicitud.estado);
        const coincideEstado = !estadoSeleccionado || estado === estadoSeleccionado;
        const coincideTexto = !termino
            || normalizar(folio(solicitud)).includes(termino)
            || normalizar(nombreBeneficiario(solicitud)).includes(termino)
            || normalizar(solicitud.motivo).includes(termino);
        return coincideEstado && coincideTexto;
    });

    document.getElementById('requests-pending-count').textContent =
        String(solicitudes.filter(item => normalizar(item.estado) === 'pendiente').length);
    document.getElementById('requests-served-count').textContent =
        String(solicitudes.filter(item => normalizar(item.estado) !== 'pendiente').length);
    contador.textContent = `${filtradas.length} ${filtradas.length === 1 ? 'solicitud' : 'solicitudes'}`;
    const visibles = paginacionSolicitudes.paginar(filtradas, renderizar);
    if (!filtradas.length) {
        mostrarMensaje(solicitudes.length ? 'No hay solicitudes que coincidan con los filtros.' : 'No hay solicitudes recibidas por el momento.');
        return;
    }

    const filas = visibles.map(solicitud => {
        const fila = document.createElement('tr');
        const prioridad = crearElemento(
            'span',
            `received-page__priority${prioridadClase(solicitud.prioridad) ? ` received-page__priority--${prioridadClase(solicitud.prioridad)}` : ''}`,
            solicitud.prioridad ?? '—',
        );
        const clase = estadoClase(solicitud.estado);
        const estado = crearElemento(
            'span',
            `received-page__status${clase ? ` received-page__status--${clase}` : ''}`,
            solicitud.estado ?? '—',
        );
        const boton = crearElemento('button', 'received-page__detail-button', 'Ver detalle');
        boton.type = 'button';
        boton.addEventListener('click', () => abrirDetalle(solicitud));
        const acciones = crearElemento('div', 'received-page__row-actions');
        acciones.appendChild(boton);
        const celdaPrioridad = document.createElement('td');
        celdaPrioridad.appendChild(prioridad);
        const celdaEstado = document.createElement('td');
        celdaEstado.appendChild(estado);
        const celdaAccion = document.createElement('td');
        celdaAccion.className = 'received-page__actions-cell';
        celdaAccion.appendChild(acciones);
        const valores = [
            [crearElemento('td', 'received-page__folio', folio(solicitud)), 'Folio'],
            [crearElemento('td', '', formatearFecha(solicitud.fecha_solicitud)), 'Fecha'],
            [crearElemento('td', '', nombreBeneficiario(solicitud)), 'Beneficiario'],
            [crearElemento('td', '', solicitud.numero_integrantes ?? '—'), 'Integrantes'],
            [celdaPrioridad, 'Prioridad'],
            [crearElemento('td', '', String(solicitud.alimentos?.length ?? 0)), 'Alimentos'],
            [celdaEstado, 'Estado'],
            [celdaAccion, 'Acciones'],
        ];
        for (const [celda, etiqueta] of valores) {
            celda.dataset.label = etiqueta;
        }
        fila.append(
            ...valores.map(([celda]) => celda),
        );
        return fila;
    });
    cuerpoTabla.replaceChildren(...filas);
}

async function cargarSolicitudes() {
    estadoCarga = 'cargando';
    renderizar();
    try {
        solicitudes = await obtenerSolicitudesRecibidas();
        estadoCarga = 'listo';
        renderizar();
    } catch (error) {
        estadoCarga = 'error';
        errorCarga = error instanceof Error ? error.message : 'No se pudieron cargar las solicitudes.';
        renderizar();
    }
}

async function atenderSiguiente() {
    if (!organizacionActiva) {
        establecerFeedback('Tu organización debe estar activa para atender solicitudes.', true);
        return;
    }
    botonAtenderSiguiente.disabled = true;
    botonAtenderSiguiente.textContent = 'Atendiendo...';
    try {
        await atenderSiguienteSolicitud();
        establecerFeedback('Se asignó la solicitud pendiente más antigua y se creó su entrega.');
        await cargarSolicitudes();
    } catch (error) {
        establecerFeedback(error instanceof Error ? error.message : 'No se pudo atender la siguiente solicitud.', true);
    } finally {
        botonAtenderSiguiente.disabled = false;
        botonAtenderSiguiente.textContent = 'Atender siguiente';
    }
}

function reiniciarPaginacion() {
    paginacionSolicitudes.reiniciar();
    renderizar();
}

busqueda.addEventListener('input', reiniciarPaginacion);
filtroEstado.addEventListener('change', reiniciarPaginacion);
document.getElementById('request-detail-close').addEventListener('click', () => dialogo.close());
botonAtenderSiguiente.addEventListener('click', atenderSiguiente);
dialogo.addEventListener('click', evento => {
    if (evento.target === dialogo) dialogo.close();
});

await cargarSolicitudes();
if (!organizacionActiva) {
    botonAtenderSiguiente.disabled = true;
    establecerFeedback('Puedes consultar las solicitudes. Para atenderlas, tu organización debe estar activa.');
}
