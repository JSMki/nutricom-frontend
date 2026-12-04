import { usuarioAutenticado } from './main.js';
import { obtenerResumenDashboard } from './datos.js';

const usuarioActual = usuarioAutenticado;
const formatoNumero = new Intl.NumberFormat('es-MX');
const configuracionesAccesos = {
    admin: [
        ['Usuarios', 'Administra cuentas y roles.', './usuarios.html', 'Abrir usuarios'],
        ['Validar organizaciones', 'Revisa perfiles que esperan aprobación.', './organizaciones-pendientes.html', 'Revisar pendientes'],
        ['Alimentos', 'Mantén actualizado el catálogo.', './alimentos.html', 'Administrar catálogo'],
        ['Donaciones', 'Consulta el movimiento de donaciones.', './donaciones.html', 'Ver donaciones'],
    ],
    comercio: [
        ['Registrar donación', 'Publica alimentos disponibles para apoyar.', './donaciones.html', 'Crear donación'],
        ['Gestionar reclamos', 'Revisa solicitudes de las organizaciones.', './donaciones.html', 'Atender reclamos'],
        ['Mi perfil', 'Actualiza los datos de tu comercio.', './perfil.html', 'Ver perfil'],
        ['Recetas económicas', 'Explora ideas para aprovechar alimentos.', './recetas.html', 'Explorar recetas'],
    ],
    organizacion: [
        ['Donaciones disponibles', 'Encuentra alimentos que puedes reclamar.', './donaciones-disponibles.html', 'Explorar donaciones'],
        ['Mis reclamos', 'Da seguimiento a asignaciones y recepción.', './mis-reclamos.html', 'Ver seguimiento'],
        ['Mi inventario', 'Consulta y actualiza tus lotes.', './mi-inventario.html', 'Abrir inventario'],
        ['Solicitudes recibidas', 'Atiende solicitudes de beneficiarios.', './solicitudes-recibidas.html', 'Atender solicitudes'],
    ],
    beneficiario: [
        ['Nueva solicitud', 'Solicita apoyo alimentario.', './nueva-solicitud.html', 'Crear solicitud'],
        ['Mis pedidos', 'Consulta el estado de tus solicitudes.', './mis-pedidos.html', 'Ver mis pedidos'],
        ['Preferencias y alergias', 'Mantén actualizada tu información alimentaria.', './preferencias-alergias.html', 'Editar información'],
        ['Catálogo de alimentos', 'Consulta alimentos y su información nutricional.', './catalogo-alimentos.html', 'Abrir catálogo'],
    ],
};

function mostrarAccesos() {
    const contenedor = document.getElementById('dashboard-shortcuts');
    const accesos = configuracionesAccesos[usuarioActual.role] ?? [];
    contenedor.replaceChildren(...accesos.map(([titulo, descripcion, href, accion]) => {
        const enlace = document.createElement('a');
        enlace.className = 'home-shortcut';
        enlace.href = href;
        enlace.append(
            Object.assign(document.createElement('span'), {
                className: 'home-shortcut__title',
                textContent: titulo,
            }),
            Object.assign(document.createElement('span'), {
                className: 'home-shortcut__description',
                textContent: descripcion,
            }),
            Object.assign(document.createElement('span'), {
                className: 'home-shortcut__action',
                textContent: `${accion} →`,
            }),
        );
        return enlace;
    }));
}

function mostrarMetricas(metricas) {
    const tarjetas = [...document.querySelectorAll('.home-stat')];
    metricas.forEach((metrica, indice) => {
        const tarjeta = tarjetas[indice];
        if (!tarjeta) return;

        tarjeta.querySelector('h2').textContent = metrica.titulo;
        tarjeta.querySelector('.home-stat__value').textContent = metrica.valor === null
            ? '—'
            : formatoNumero.format(metrica.valor);
        const pie = tarjeta.querySelector('.home-stat__footer');
        pie.firstElementChild.textContent = metrica.detalle;

        const accion = document.createElement('a');
        accion.className = 'home-stat__note';
        accion.href = metrica.href;
        accion.textContent = metrica.accion;
        pie.lastElementChild.replaceWith(accion);
    });

    for (const tarjeta of tarjetas.slice(metricas.length)) tarjeta.hidden = true;
}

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
mostrarAccesos();

const avisoMetricas = document.getElementById('dashboard-metrics-note');
try {
    const resumen = await obtenerResumenDashboard();
    mostrarMetricas(resumen.metricas);
    const metricasNoDisponibles = resumen.errores.length;
    avisoMetricas.textContent = metricasNoDisponibles
        ? `No se pudieron cargar ${metricasNoDisponibles} indicador${metricasNoDisponibles === 1 ? '' : 'es'}: ${resumen.errores.join(', ')}.`
        : 'Indicadores actualizados con la información disponible de tu cuenta.';
    avisoMetricas.hidden = false;
} catch (error) {
    avisoMetricas.textContent = error instanceof Error
        ? `No se pudo cargar el resumen: ${error.message}`
        : 'No se pudo cargar el resumen.';
    avisoMetricas.hidden = false;
}

const sidebarToggle = document.getElementById('toggle-sidebar-btn');
sidebarToggle?.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('home-layout--sidebar-collapsed');
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', collapsed ? 'Expandir menú' : 'Contraer menú');
    sidebarToggle.firstElementChild.textContent = collapsed ? '›' : '‹';
});
