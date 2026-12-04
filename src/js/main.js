import { ApiError, api } from './api.js';
import { cerrarSesion, obtenerToken, obtenerUsuario } from './sesion.js';
import { normalizarRol, puedeEntrar, rolesValidos } from './permisos.js';

const etiquetasRoles = {
    admin: 'Admin',
    comercio: 'Comercio',
    beneficiario: 'Beneficiario',
    organizacion: 'Organización',
};

document.body.style.visibility = 'hidden';

function mostrarError(mensaje) {
    const aviso = document.createElement('main');
    const titulo = document.createElement('h1');
    const detalle = document.createElement('p');

    aviso.setAttribute('role', 'alert');
    aviso.style.cssText = 'max-width: 560px; margin: 15vh auto; padding: 24px; font: 16px/1.5 sans-serif;';
    titulo.textContent = 'No se pudo validar tu sesión';
    detalle.textContent = mensaje;
    aviso.append(titulo, detalle);
    document.body.replaceChildren(aviso);
    document.body.style.visibility = 'visible';
}

function esperarRedireccion() {
    return new Promise(() => {});
}

function obtenerNombre(usuario) {
    const nombre = usuario.name ?? usuario.nombre;
    return typeof nombre === 'string' ? nombre.trim() : '';
}

function obtenerPaginaActual() {
    const archivo = window.location.pathname.split('/').pop() || 'home.html';
    return archivo.replace(/\.html$/i, '').toLocaleLowerCase('es-MX');
}

function actualizarPerfil(usuario, nombre, rol) {
    const nombreRol = usuario.nombreRol ?? usuario.roleName ?? etiquetasRoles[rol];
    const iniciales = nombre
        .split(/\s+/)
        .slice(0, 2)
        .map(parte => parte[0])
        .join('')
        .toLocaleUpperCase('es-MX');

    const nombreElemento = document.getElementById('user-fullname');
    const rolElemento = document.getElementById('user-role');
    const inicialesElemento = document.getElementById('user-initials');

    if (nombreElemento) nombreElemento.textContent = nombre;
    if (rolElemento) rolElemento.textContent = nombreRol;
    if (inicialesElemento) inicialesElemento.textContent = iniciales;
}

function configurarNavegacion(rol) {
    document.querySelectorAll('.home-sidebar__link[href]').forEach(enlace => {
        const archivo = new URL(enlace.href).pathname.split('/').pop() || '';
        const pagina = archivo.replace(/\.html$/i, '').toLocaleLowerCase('es-MX');

        if (!puedeEntrar(pagina, rol)) {
            enlace.closest('.home-sidebar__item')?.remove();
        }
    });

    const paginaActual = obtenerPaginaActual();
    const destinosPorDetalle = {
        'alimento-detalle': 'alimentos',
        'alimento-form': 'alimentos',
        'detalle-donacion': 'donaciones-disponibles',
        'reclamar-donacion': 'donaciones-disponibles',
        'mis-reclamos': 'mis-reclamos',
        'mi-inventario': 'mi-inventario',
        'solicitudes-recibidas': 'solicitudes-recibidas',
        'organizaciones-pendientes': 'organizaciones-pendientes',
        entregas: 'entregas',
    };
    const destinoActivo = destinosPorDetalle[paginaActual] ?? paginaActual;
    const enlaceActivo = document.querySelector(`.home-sidebar__link[href="./${destinoActivo}.html"]`);

    document.querySelectorAll('.home-sidebar__link[aria-current="page"]').forEach(enlace => {
        enlace.removeAttribute('aria-current');
    });
    enlaceActivo?.setAttribute('aria-current', 'page');

    document.querySelector('.home-sidebar__logout')?.addEventListener('click', evento => {
        evento.preventDefault();
        cerrarSesion();
    });
}

function obtenerLista(respuesta, claves) {
    if (Array.isArray(respuesta)) return respuesta;
    for (const clave of ['data', ...claves]) {
        if (Array.isArray(respuesta?.[clave])) return respuesta[clave];
    }
    throw new Error('El servidor devolvió un resumen con formato inválido.');
}

function obtenerEstado(registro) {
    return String(
        registro.estado ?? registro.estado_reclamo ?? registro.estadoReclamo ?? registro.status ?? '',
    ).trim().toLocaleLowerCase('es-MX');
}

async function actualizarIndicadorSidebar(rol) {
    const contenedor = document.getElementById('sidebar-activity');
    const etiqueta = document.getElementById('sidebar-activity-label');
    const valor = document.getElementById('sidebar-activity-value');
    const detalle = document.getElementById('sidebar-activity-detail');
    if (!contenedor || !etiqueta || !valor || !detalle) return;

    const configuracion = {
        admin: {
            titulo: 'Organizaciones por validar',
            detalle: 'Esperan revisión administrativa',
            ruta: '/api/organizaciones/pendientes',
            claves: ['organizaciones', 'organizations', 'items'],
            contar: lista => lista.length,
        },
        comercio: {
            titulo: 'Donaciones disponibles',
            detalle: 'Esperan asignación',
            ruta: '/api/donations/mine',
            claves: ['donations', 'donaciones', 'items'],
            contar: lista => lista.filter(item => obtenerEstado(item) === 'disponible').length,
        },
        organizacion: {
            titulo: 'Reclamos pendientes',
            detalle: 'Esperan respuesta del comercio',
            ruta: '/api/donations/claims/mine',
            claves: ['claims', 'reclamos', 'items'],
            contar: lista => lista.filter(item => [
                'solicitado',
                'pendiente',
                'requested',
                'pending',
            ].includes(obtenerEstado(item))).length,
        },
        beneficiario: {
            titulo: 'Solicitudes en espera',
            detalle: 'Pendientes de atención',
            ruta: '/api/requests/mine',
            claves: ['requests', 'solicitudes', 'items'],
            contar: lista => lista.filter(item => ['pendiente', 'pending'].includes(obtenerEstado(item))).length,
        },
    }[rol];

    if (!configuracion) return;
    etiqueta.textContent = configuracion.titulo;
    detalle.textContent = configuracion.detalle;

    try {
        const respuesta = await api.get(configuracion.ruta);
        const lista = obtenerLista(respuesta, configuracion.claves);
        valor.textContent = new Intl.NumberFormat('es-MX').format(configuracion.contar(lista));
    } catch (error) {
        valor.textContent = '—';
        detalle.textContent = 'No se pudo cargar este dato.';
        console.error('No se pudo cargar el indicador del sidebar.', error);
    }
}

async function inicializarAutenticacion() {
    let token;
    let usuarioGuardado;

    try {
        token = obtenerToken();
        usuarioGuardado = obtenerUsuario();
    } catch {
        cerrarSesion();
        return esperarRedireccion();
    }

    if (!token || !usuarioGuardado || typeof usuarioGuardado !== 'object') {
        cerrarSesion();
        return esperarRedireccion();
    }

    let respuesta;
    try {
        respuesta = await api.get('/api/auth/yo');
    } catch (error) {
        if (!obtenerToken()) return esperarRedireccion();

        mostrarError(error instanceof Error
            ? error.message
            : 'No se pudo conectar con el servidor. Intenta de nuevo.');
        return esperarRedireccion();
    }

    const usuarioVerificado = respuesta?.user ?? respuesta;
    if (!usuarioVerificado || typeof usuarioVerificado !== 'object') {
        cerrarSesion();
        return esperarRedireccion();
    }

    const usuario = { ...usuarioGuardado, ...usuarioVerificado };
    const nombre = obtenerNombre(usuario);
    const rol = normalizarRol(usuario.role ?? usuario.rol);

    if (!nombre || !rolesValidos.includes(rol)) {
        cerrarSesion();
        return esperarRedireccion();
    }

    let estadoOrganizacion = 'sin_perfil';
    if (rol === 'organizacion') {
        try {
            const respuestaPerfil = await api.get('/api/organizaciones/mia');
            const perfil = respuestaPerfil?.organizacion ?? respuestaPerfil?.data ?? respuestaPerfil;
            const estado = String(perfil?.estado ?? perfil?.status ?? '').trim().toLocaleLowerCase('es-MX');
            estadoOrganizacion = ['activo', 'active'].includes(estado)
                ? 'activo'
                : ['pendiente', 'pending', 'pendiente de validación'].includes(estado)
                    ? 'pendiente'
                    : ['rechazado', 'rejected'].includes(estado)
                        ? 'rechazado'
                        : estado || 'sin_perfil';
        } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
                estadoOrganizacion = 'sin_perfil';
            } else {
                mostrarError(error instanceof Error
                    ? error.message
                    : 'No se pudo validar el perfil de organización.');
                return esperarRedireccion();
            }
        }
    }

    const paginaActual = obtenerPaginaActual();
    if (!puedeEntrar(paginaActual, rol)) {
        window.location.replace('./home.html');
        return esperarRedireccion();
    }

    actualizarPerfil(usuario, nombre, rol);
    configurarNavegacion(rol);
    document.body.style.visibility = '';
    void actualizarIndicadorSidebar(rol);

    return {
        ...usuario,
        name: nombre,
        nombre,
        role: rol,
        rol,
        nombreRol: usuario.nombreRol ?? usuario.roleName ?? etiquetasRoles[rol],
        estadoOrganizacion,
    };
}

export const usuarioAutenticado = await inicializarAutenticacion();
