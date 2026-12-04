import './main.js';
import {
    confirmarRecepcionDonacion,
    obtenerDonacionesRecibidas,
    obtenerMisReclamosDonaciones,
} from './datos.js';
import { crearPaginacion } from './paginacion.js';

const listaReclamos = document.getElementById('donations-claims');
const listaAsignadas = document.getElementById('donations-received');
const paginacionReclamos = crearPaginacion(listaReclamos, 'reclamos');
const paginacionAsignadas = crearPaginacion(listaAsignadas, 'donaciones asignadas');
const feedback = document.getElementById('donations-feedback');
let reclamos = [];
let recibidas = [];

const toggleSidebar = document.getElementById('toggle-sidebar-btn');
toggleSidebar?.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('home-layout--sidebar-collapsed');
    toggleSidebar.setAttribute('aria-expanded', String(!collapsed));
    toggleSidebar.setAttribute('aria-label', collapsed ? 'Expandir menú' : 'Contraer menú');
    if (toggleSidebar.firstElementChild) {
        toggleSidebar.firstElementChild.textContent = collapsed ? '›' : '‹';
    }
});

function normalizar(texto) {
    return String(texto ?? '').trim().toLocaleLowerCase('es-MX')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function crearElemento(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    if (texto !== undefined) elemento.textContent = String(texto);
    return elemento;
}

function formatearFecha(fecha) {
    if (!fecha) return '';
    const valor = new Date(fecha);
    if (Number.isNaN(valor.getTime())) return '';
    return new Intl.DateTimeFormat('es-MX', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(valor);
}

function idDonacion(reclamo) {
    return reclamo.id_donacion ?? reclamo.donacion?.id_donacion;
}

function estadoReclamo(reclamo) {
    const estado = normalizar(reclamo.estado_reclamo ?? reclamo.estado);
    if (['aceptado', 'accepted'].includes(estado)) return 'Aceptado por el comercio';
    if (['rechazado', 'rejected'].includes(estado)) return 'Rechazado por el comercio';
    if (['cancelado', 'cancelled', 'canceled'].includes(estado)) return 'Cancelado';
    return 'Pendiente de respuesta del comercio';
}

function crearTarjeta({ folio, detalle, id, accion, accionaria, deshabilitada = false }) {
    const tarjeta = crearElemento('article', 'donation-follow-up-card');
    const informacion = crearElemento('div', 'donation-follow-up-card__info');
    informacion.append(
        crearElemento('strong', '', folio),
        crearElemento('span', '', detalle),
    );
    tarjeta.appendChild(informacion);
    if (accion) {
        const boton = crearElemento(
            'button',
            `donation-follow-up-card__action${deshabilitada ? ' donation-follow-up-card__action--quiet' : ''}`,
            accion,
        );
        boton.type = 'button';
        boton.disabled = deshabilitada;
        if (accionaria) boton.addEventListener('click', () => accionaria(id, boton));
        tarjeta.appendChild(boton);
    }
    return tarjeta;
}

function renderizarReclamos(error) {
    if (error) {
        paginacionReclamos.limpiar();
        const detalle = error instanceof Error ? error.message : 'Error desconocido.';
        listaReclamos.replaceChildren(crearElemento(
            'p',
            'donations-message donations-message--error',
            `No se pudieron cargar tus reclamos: ${detalle}`,
        ));
        return;
    }
    const idsAsignados = new Set(recibidas.map(donacion => Number(donacion.id_donacion)));
    const reclamosActivos = reclamos.filter(reclamo => !idsAsignados.has(Number(idDonacion(reclamo))));
    if (!reclamosActivos.length) {
        paginacionReclamos.paginar([], renderizarReclamos);
        const mensaje = recibidas.length
            ? 'No tienes reclamos pendientes de respuesta. Revisa las donaciones asignadas abajo.'
            : 'Todavía no has reclamado ninguna donación.';
        listaReclamos.replaceChildren(crearElemento('p', 'donations-message', mensaje));
        return;
    }
    const visibles = paginacionReclamos.paginar(reclamosActivos, renderizarReclamos);
    listaReclamos.replaceChildren(...visibles.map(reclamo => {
        const id = idDonacion(reclamo);
        const fecha = formatearFecha(reclamo.fecha_reclamo);
        return crearTarjeta({
            id,
            folio: id ? `Donación DON-${String(id).padStart(4, '0')}` : 'Donación',
            detalle: `${estadoReclamo(reclamo)}${fecha ? ` · ${fecha}` : ''}`,
            accion: id ? 'Ver donación' : '',
            accionaria: id
                ? donacionId => { window.location.href = `./detalle-donacion.html?id=${encodeURIComponent(donacionId)}`; }
                : null,
        });
    }));
}

function estadoDonacion(donacion) {
    return normalizar(donacion.estado ?? donacion.status);
}

function renderizarAsignadas(error) {
    if (error) {
        paginacionAsignadas.limpiar();
        const detalle = error instanceof Error ? error.message : 'Error desconocido.';
        listaAsignadas.replaceChildren(crearElemento(
            'p',
            'donations-message donations-message--error',
            `No se pudieron cargar las donaciones asignadas: ${detalle}`,
        ));
        return;
    }
    if (!recibidas.length) {
        paginacionAsignadas.paginar([], renderizarAsignadas);
        listaAsignadas.replaceChildren(crearElemento('p', 'donations-message', 'No tienes donaciones asignadas por recibir.'));
        return;
    }
    const visibles = paginacionAsignadas.paginar(recibidas, renderizarAsignadas);
    listaAsignadas.replaceChildren(...visibles.map(donacion => {
        const pendienteRecepcion = ['asignada', 'assigned'].includes(estadoDonacion(donacion));
        const estado = donacion.estado || 'asignada';
        return crearTarjeta({
            id: donacion.id_donacion,
            folio: `Donación DON-${String(donacion.id_donacion).padStart(4, '0')}`,
            detalle: pendienteRecepcion
                ? 'Asignada · confirma cuando recibas físicamente los alimentos'
                : `Estado: ${estado}`,
            accion: pendienteRecepcion ? 'Confirmar recepción' : 'Recepción confirmada',
            deshabilitada: !pendienteRecepcion,
            accionaria: pendienteRecepcion ? confirmarRecepcion : null,
        });
    }));
}

async function cargarDatos() {
    const [reclamosResultado, recibidasResultado] = await Promise.allSettled([
        obtenerMisReclamosDonaciones(),
        obtenerDonacionesRecibidas(),
    ]);

    reclamos = reclamosResultado.status === 'fulfilled' ? reclamosResultado.value : [];
    recibidas = recibidasResultado.status === 'fulfilled' ? recibidasResultado.value : [];
    renderizarReclamos(reclamosResultado.status === 'rejected' ? reclamosResultado.reason : null);
    renderizarAsignadas(recibidasResultado.status === 'rejected' ? recibidasResultado.reason : null);
}

async function confirmarRecepcion(id, boton) {
    boton.disabled = true;
    feedback.hidden = true;
    try {
        await confirmarRecepcionDonacion(id);
        feedback.textContent = 'Recepción confirmada correctamente.';
        feedback.hidden = false;
        await cargarDatos();
    } catch (error) {
        boton.disabled = false;
        feedback.textContent = error instanceof Error ? error.message : 'No se pudo confirmar la recepción.';
        feedback.hidden = false;
    }
}

await cargarDatos();
