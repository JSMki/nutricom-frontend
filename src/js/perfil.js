import { usuarioAutenticado } from './main.js';
import {
    actualizarBeneficiarioMio,
    actualizarComercioMio,
    actualizarOrganizacionMia,
    crearBeneficiarioMio,
    crearComercioMio,
    crearOrganizacion,
    obtenerBeneficiarioMio,
    obtenerComercioMio,
    obtenerOrganizacionMia,
} from './datos.js';
import { ApiError } from './api.js';

const usuario = usuarioAutenticado;
const rol = usuario.role;
const rolNombres = {
    admin: 'Administrador',
    beneficiario: 'Beneficiario',
    comercio: 'Comercio',
    organizacion: 'Organización',
};
const perfilSeccion = document.getElementById('role-profile-section');
const tituloPerfil = document.getElementById('role-profile-title');
const descripcionPerfil = document.getElementById('role-profile-description');
const etiquetaRol = document.getElementById('profile-role');
const estadoPerfil = document.getElementById('profile-status');
const feedback = document.getElementById('profile-feedback');
const accionesVista = document.getElementById('profile-view-actions');
const botonEditar = document.getElementById('profile-edit');
const notaAdmin = document.getElementById('profile-admin-note');
const notaPassword = document.getElementById('profile-password-note');
const sidebarToggle = document.getElementById('toggle-sidebar-btn');

const configuraciones = {
    beneficiario: {
        form: document.getElementById('beneficiary-profile-form'),
        obtener: obtenerBeneficiarioMio,
        crear: crearBeneficiarioMio,
        actualizar: actualizarBeneficiarioMio,
        titulo: 'Perfil de beneficiario',
        descripcion: 'Información personal y del hogar asociada a tu cuenta.',
        mensajeSinPerfil: 'Aún no tienes un perfil de beneficiario. Pulsa “Completar perfil” para agregar tus datos.',
    },
    comercio: {
        form: document.getElementById('commerce-profile-form'),
        obtener: obtenerComercioMio,
        crear: crearComercioMio,
        actualizar: actualizarComercioMio,
        titulo: 'Perfil de comercio',
        descripcion: 'Información del comercio asociado a tu cuenta.',
        mensajeSinPerfil: 'Aún no tienes un perfil de comercio. Pulsa “Completar perfil” para agregar los datos del comercio.',
    },
    organizacion: {
        form: document.getElementById('organization-profile-form'),
        obtener: obtenerOrganizacionMia,
        crear: crearOrganizacion,
        actualizar: actualizarOrganizacionMia,
        titulo: 'Perfil de organización',
        descripcion: 'Información de la organización asociada a tu cuenta.',
        mensajeSinPerfil: 'Aún no tienes un perfil de organización. Pulsa “Completar perfil” para agregar los datos de tu organización.',
    },
};

let configuracion;
let perfilExiste = false;
let perfilActual = null;
let modoEdicion = false;
let perfilCargado = false;

function mostrarFeedback(mensaje, error = false) {
    feedback.textContent = mensaje;
    feedback.hidden = !mensaje;
    feedback.classList.toggle('profile-feedback--error', error);
}

function cargarDatos(form, perfil) {
    for (const campo of form.elements) {
        if (!campo.name) continue;
        const valor = perfil[campo.name];
        campo.value = valor === null || valor === undefined ? '' : String(valor);
        if (campo.type !== 'hidden') {
            campo.readOnly = true;
        }
    }
}

function alternarEdicion(editar) {
    modoEdicion = editar;
    for (const campo of configuracion.form.elements) {
        if (campo.name && campo.type !== 'hidden') campo.readOnly = !editar;
    }
    accionesVista.hidden = editar || !perfilCargado;
    configuracion.form.querySelector('[data-profile-cancel]').hidden = !editar;
    configuracion.form.querySelector('[data-profile-save]').hidden = !editar;
    botonEditar.textContent = perfilExiste ? 'Editar perfil' : 'Completar perfil';
}

function obtenerDatos(form) {
    const datos = Object.fromEntries(new FormData(form));
    if (datos.numeroIntegrantes !== undefined) datos.numeroIntegrantes = Number(datos.numeroIntegrantes);
    if (datos.idColonia === '') delete datos.idColonia;
    else if (datos.idColonia !== undefined) datos.idColonia = Number(datos.idColonia);
    return datos;
}

function actualizarEstadoOrganizacion() {
    if (rol !== 'organizacion') return;
    const estado = String(perfilActual?.estado ?? usuario.estadoOrganizacion ?? '')
        .trim().toLocaleLowerCase('es-MX');
    const etiqueta = ['activo', 'active'].includes(estado)
        ? 'Activa'
        : ['pendiente', 'pending'].includes(estado)
            ? 'Pendiente de validación'
            : ['rechazado', 'rejected'].includes(estado)
                ? 'Rechazada'
                : 'Sin validar';
    estadoPerfil.textContent = etiqueta;
    estadoPerfil.classList.toggle('profile-card__status--pending', etiqueta === 'Pendiente de validación');
    estadoPerfil.classList.toggle('profile-card__status--rejected', etiqueta === 'Rechazada');
    estadoPerfil.hidden = false;
}

async function cargarPerfil() {
    try {
        perfilActual = await configuracion.obtener();
        perfilExiste = true;
        perfilCargado = true;
        cargarDatos(configuracion.form, perfilActual);
        mostrarFeedback('');
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
            perfilActual = {};
            perfilExiste = false;
            perfilCargado = true;
            cargarDatos(configuracion.form, perfilActual);
            mostrarFeedback(configuracion.mensajeSinPerfil);
        } else {
            throw error;
        }
    }
    actualizarEstadoOrganizacion();
    alternarEdicion(false);
}

document.getElementById('profile-account-name').textContent = usuario.nombre || '—';
document.getElementById('profile-account-email').textContent = usuario.email ?? usuario.correo ?? '—';
etiquetaRol.textContent = rolNombres[rol] ?? rol;

if (sidebarToggle) {
    sidebarToggle.addEventListener('click', () => {
        const collapsed = document.body.classList.toggle('home-layout--sidebar-collapsed');
        sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
        sidebarToggle.setAttribute('aria-label', collapsed ? 'Expandir menú' : 'Contraer menú');
        if (sidebarToggle.firstElementChild) {
            sidebarToggle.firstElementChild.textContent = collapsed ? '›' : '‹';
        }
    });
}

if (!configuraciones[rol]) {
    notaAdmin.hidden = false;
} else {
    configuracion = configuraciones[rol];
    perfilSeccion.hidden = false;
    configuracion.form.hidden = false;
    notaPassword.hidden = false;
    tituloPerfil.textContent = configuracion.titulo;
    descripcionPerfil.textContent = configuracion.descripcion;
    accionesVista.hidden = false;

    botonEditar.addEventListener('click', () => {
        mostrarFeedback('');
        alternarEdicion(true);
        configuracion.form.querySelector('input:not([type="hidden"])')?.focus();
    });

    configuracion.form.querySelector('[data-profile-cancel]').addEventListener('click', () => {
        cargarDatos(configuracion.form, perfilActual ?? {});
        mostrarFeedback('');
        alternarEdicion(false);
    });

    configuracion.form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (!modoEdicion || !configuracion.form.reportValidity()) return;

        const botonGuardar = configuracion.form.querySelector('[data-profile-save]');
        botonGuardar.disabled = true;
        botonGuardar.textContent = 'Guardando...';
        try {
            const datos = obtenerDatos(configuracion.form);
            perfilActual = await (perfilExiste ? configuracion.actualizar(datos) : configuracion.crear(datos));
            perfilExiste = true;
            cargarDatos(configuracion.form, perfilActual);
            alternarEdicion(false);
            mostrarFeedback('Los cambios del perfil se guardaron correctamente.');
            actualizarEstadoOrganizacion();
        } catch (error) {
            mostrarFeedback(error instanceof Error ? error.message : 'No se pudo guardar el perfil.', true);
        } finally {
            botonGuardar.disabled = false;
            botonGuardar.textContent = 'Guardar cambios';
        }
    });

    try {
        await cargarPerfil();
    } catch (error) {
        mostrarFeedback(error instanceof Error ? error.message : 'No se pudo cargar el perfil.', true);
        alternarEdicion(false);
    }
}
