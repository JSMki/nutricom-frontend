import './main.js';
import {
    obtenerDirectorioUsuarios,
    obtenerUsuarioDirectorio,
    agregarUsuarioDirectorio,
    actualizarUsuarioDirectorio,
    eliminarUsuarioDirectorio,
    crearSolicitudApoyo,
} from './datos.js';
import { ApiError } from './api.js';

// El perfil se carga desde la sesión en main.js
const sidebarToggle = document.getElementById('toggle-sidebar-btn');
sidebarToggle?.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('home-layout--sidebar-collapsed');
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', collapsed ? 'Expandir menú' : 'Contraer menú');
    if (sidebarToggle.firstElementChild) {
        sidebarToggle.firstElementChild.textContent = collapsed ? '›' : '‹';
    }
});

// Directorio, renderizado de tabla y buscador en tiempo real
let listaUsuarios = [];
let usuarioEditandoId = null;
let datosOriginalesUsuario = null;

function mostrarError(error) {
    const aviso = document.getElementById('usuarios-error');
    aviso.textContent = error instanceof ApiError && error.status === 409
        ? 'No se puede eliminar este usuario porque tiene registros relacionados.'
        : error instanceof Error ? error.message : 'No se pudo completar la operación.';
    aviso.hidden = false;
}

function limpiarError() {
    const aviso = document.getElementById('usuarios-error');
    aviso.textContent = '';
    aviso.hidden = true;
}

function obtenerIniciales(nombre) {
    return nombre
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(p => p[0])
        .join('')
        .toLocaleUpperCase('es-MX');
}

function actualizarPildoras(lista) {
    const total = lista.length;
    const activos = lista.filter(u => String(u.estado).toLocaleLowerCase('es-MX') === 'activo').length;
    const administradores = lista.filter(u => String(u.rol).toLocaleLowerCase('es-MX') === 'admin').length;

    const pillTotal = document.getElementById('pill-total');
    const pillActivos = document.getElementById('pill-activos');
    const pillAdministradores = document.getElementById('pill-administradores');

    if (pillTotal) pillTotal.textContent = String(total);
    if (pillActivos) pillActivos.textContent = String(activos);
    if (pillAdministradores) pillAdministradores.textContent = String(administradores);
}

function renderizarTabla() {
    const tbody = document.getElementById('usuarios-tbody');
    if (!tbody) return;

    const texto = document.getElementById('input-buscar')?.value.toLowerCase().trim() || '';
    const rol = document.getElementById('select-rol')?.value || 'todos';
    const estado = document.getElementById('select-estado')?.value || 'todos';

    const filtrados = listaUsuarios.filter(u => {
        const coincideTexto = !texto
            || String(u.username).toLocaleLowerCase('es-MX').includes(texto)
            || String(u.correo).toLocaleLowerCase('es-MX').includes(texto);
        const coincideRol = rol === 'todos' || String(u.rol).toLocaleLowerCase('es-MX') === rol;
        const coincideEstado = estado === 'todos'
            || String(u.estado).toLocaleLowerCase('es-MX') === estado.toLocaleLowerCase('es-MX');
        return coincideTexto && coincideRol && coincideEstado;
    });

    tbody.innerHTML = '';
    const countLabel = document.getElementById('usuarios-count-label');
    if (countLabel) {
        countLabel.textContent = `Mostrando 1–${filtrados.length} de ${listaUsuarios.length} usuarios`;
    }

    if (filtrados.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.textContent = 'No se encontraron usuarios o beneficiarios con esos criterios.';
        td.style.textAlign = 'center';
        td.style.color = 'var(--color-text-muted)';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    filtrados.forEach(u => {
        const tr = document.createElement('tr');

        const tdCuenta = document.createElement('td');
        const celdaCuenta = document.createElement('div');
        celdaCuenta.className = 'usuarios-page__user-cell';
        const avatar = document.createElement('span');
        avatar.className = `usuarios-page__avatar usuarios-page__avatar--${u.color || 'green'}`;
        avatar.textContent = obtenerIniciales(u.username || 'Usuario');
        const meta = document.createElement('div');
        meta.className = 'usuarios-page__user-meta';
        const nombreUsuario = document.createElement('strong');
        nombreUsuario.textContent = u.username || '—';
        const correo = document.createElement('small');
        correo.textContent = u.correo || '—';
        meta.append(nombreUsuario, correo);
        celdaCuenta.append(avatar, meta);
        tdCuenta.appendChild(celdaCuenta);

        const tdTelefono = document.createElement('td');
        tdTelefono.textContent = u.telefono || '—';

        const tdRol = document.createElement('td');
        tdRol.textContent = u.rol || '—';

        // Columna Estado
        const tdEstado = document.createElement('td');
        const badge = document.createElement('span');
        const estadoVal = u.estado || 'Activo';
        const estaActivo = String(estadoVal).toLocaleLowerCase('es-MX') === 'activo';
        badge.className = `usuarios-page__badge ${estaActivo ? 'usuarios-page__badge--active' : 'usuarios-page__badge--inactive'}`;
        badge.textContent = estaActivo ? 'Activo' : 'Inactivo';
        tdEstado.appendChild(badge);

        // Columna Acciones
        const tdAcciones = document.createElement('td');
        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'usuarios-page__row-actions';

        if (String(u.rol).toLocaleLowerCase('es-MX') === 'beneficiario') {
            const btnSol = document.createElement('button');
            btnSol.type = 'button';
            btnSol.className = 'usuarios-page__icon-button';
            btnSol.title = 'Hacer solicitud para este beneficiario';
            btnSol.setAttribute('aria-label', `Hacer solicitud para ${u.username}`);
            btnSol.textContent = '＋';
            btnSol.addEventListener('click', () => {
                document.getElementById('s-titular').value = u.username;
                document.getElementById('s-integrantes').value = u.integrantes || 1;
                document.getElementById('modal-solicitud').hidden = false;
            });
            actionsWrap.appendChild(btnSol);
        }

        const btnEdit = document.createElement('button');
        btnEdit.type = 'button';
        btnEdit.className = 'usuarios-page__icon-button';
        btnEdit.title = 'Editar usuario';
        btnEdit.textContent = '✎';
        btnEdit.addEventListener('click', () => abrirFormularioUsuario(u.id));

        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'usuarios-page__icon-button usuarios-page__icon-button--danger';
        btnDel.title = 'Eliminar usuario';
        btnDel.textContent = '✕';
        btnDel.addEventListener('click', async () => {
            if (confirm(`¿Estás seguro de eliminar a ${u.username}?`)) {
                try {
                    limpiarError();
                    await eliminarUsuarioDirectorio(u.id);
                    await cargarDirectorio();
                } catch (error) {
                    mostrarError(error);
                }
            }
        });

        actionsWrap.append(btnEdit, btnDel);
        tdAcciones.appendChild(actionsWrap);

        tr.append(tdCuenta, tdTelefono, tdRol, tdEstado, tdAcciones);
        tbody.appendChild(tr);
    });
}

async function cargarDirectorio() {
    try {
        listaUsuarios = await obtenerDirectorioUsuarios();
        actualizarPildoras(listaUsuarios);
        renderizarTabla();
    } catch (error) {
        mostrarError(error);
    }
}

// 3. Eventos de búsqueda y filtros
document.getElementById('input-buscar')?.addEventListener('input', renderizarTabla);
document.getElementById('select-rol')?.addEventListener('change', renderizarTabla);
document.getElementById('select-estado')?.addEventListener('change', renderizarTabla);

// 4. Control de Modales (Agregar usuario & Hacer solicitud)
const modalUser = document.getElementById('modal-usuario');
const modalSol = document.getElementById('modal-solicitud');
const formUsuario = document.getElementById('form-usuario');
const feedbackFormularioUsuario = document.getElementById('usuario-form-feedback');
const botonGuardarUsuario = document.getElementById('btn-guardar-usuario');

function mostrarErrorFormularioUsuario(error) {
    const correo = document.getElementById('u-correo');
    if (error instanceof ApiError && error.status === 409) {
        correo.setCustomValidity('Este correo ya está registrado.');
        document.getElementById('u-correo-error').textContent = 'Este correo ya está registrado.';
        feedbackFormularioUsuario.textContent = 'El correo ya está registrado. Usa otro correo e inténtalo de nuevo.';
    } else if (error instanceof ApiError && error.status === 404) {
        feedbackFormularioUsuario.textContent = 'El usuario ya no existe. Actualiza la lista e inténtalo de nuevo.';
    } else {
        feedbackFormularioUsuario.textContent = error instanceof Error
            ? error.message
            : 'No se pudo guardar el usuario.';
    }
    feedbackFormularioUsuario.hidden = false;
}

function configurarCamposUsuario(esEdicion) {
    document.getElementById('u-username').required = !esEdicion;
    document.getElementById('u-correo').required = !esEdicion;
    document.getElementById('u-password').required = !esEdicion;
    document.getElementById('u-telefono').required = false;
    document.getElementById('u-estado').required = !esEdicion;
    document.getElementById('u-rol').required = false;

    const etiquetaPassword = document.querySelector('label[for="u-password"]');
    const ayudaPassword = document.getElementById('u-password-ayuda');
    etiquetaPassword.textContent = esEdicion ? 'Nueva contraseña (opcional)' : 'Contraseña';
    ayudaPassword.textContent = esEdicion
        ? 'Déjala vacía si no quieres cambiar la contraseña.'
        : 'La contraseña se enviará al backend para que la proteja.';
}

function obtenerCambiosUsuario() {
    const valoresFormulario = {
        nombreUsuario: document.getElementById('u-username').value.trim(),
        correo: document.getElementById('u-correo').value.trim(),
        telefono: document.getElementById('u-telefono').value.trim(),
        estado: document.getElementById('u-estado').value,
        rol: document.getElementById('u-rol').value,
    };
    const cambios = {
        nombreUsuario: valoresFormulario.nombreUsuario || datosOriginalesUsuario.nombreUsuario,
        correo: valoresFormulario.correo || datosOriginalesUsuario.correo,
        telefono: valoresFormulario.telefono || null,
        estado: valoresFormulario.estado || datosOriginalesUsuario.estado,
        rol: valoresFormulario.rol || datosOriginalesUsuario.rol,
    };
    const password = document.getElementById('u-password').value;
    if (password) cambios.password = password;
    return cambios;
}

function hayCambiosUsuario(usuario) {
    return Object.entries(datosOriginalesUsuario).some(
        ([campo, valor]) => (usuario[campo] ?? null) !== (valor ?? null),
    ) || Boolean(usuario.password);
}

async function abrirFormularioUsuario(id = null) {
    limpiarError();
    feedbackFormularioUsuario.hidden = true;
    feedbackFormularioUsuario.textContent = '';
    usuarioEditandoId = id;
    datosOriginalesUsuario = null;
    formUsuario.reset();
    configurarCamposUsuario(id !== null);
    document.getElementById('titulo-modal-user').textContent = id === null
        ? 'Agregar nuevo usuario'
        : 'Editar usuario';
    botonGuardarUsuario.textContent = id === null ? 'Crear usuario' : 'Guardar cambios';
    modalUser.hidden = false;

    if (id !== null) {
        botonGuardarUsuario.disabled = true;
        botonGuardarUsuario.textContent = 'Cargando usuario...';
        try {
            const usuario = await obtenerUsuarioDirectorio(id);
            datosOriginalesUsuario = {
                nombreUsuario: usuario.username ?? '',
                correo: usuario.correo ?? '',
                telefono: usuario.telefono ?? null,
                estado: usuario.estado ?? '',
                rol: usuario.rol ?? '',
            };
            document.getElementById('u-username').value = datosOriginalesUsuario.nombreUsuario;
            document.getElementById('u-correo').value = datosOriginalesUsuario.correo;
            document.getElementById('u-telefono').value = datosOriginalesUsuario.telefono ?? '';
            document.getElementById('u-estado').value = datosOriginalesUsuario.estado;
            document.getElementById('u-rol').value = datosOriginalesUsuario.rol;
            document.getElementById('u-correo-error').textContent = '';
            document.getElementById('u-correo').setCustomValidity('');
        } catch (error) {
            mostrarErrorFormularioUsuario(error);
        } finally {
            botonGuardarUsuario.disabled = false;
            botonGuardarUsuario.textContent = 'Guardar cambios';
        }
    } else {
        document.getElementById('u-rol').value = 'beneficiario';
    }

    if (id !== null && feedbackFormularioUsuario.hidden === false) {
        botonGuardarUsuario.disabled = true;
    }

}

document.getElementById('btn-abrir-usuario')?.addEventListener('click', () => abrirFormularioUsuario());
document.getElementById('btn-cerrar-user')?.addEventListener('click', () => { if (modalUser) modalUser.hidden = true; });
document.getElementById('btn-cancel-user')?.addEventListener('click', () => { if (modalUser) modalUser.hidden = true; });
document.getElementById('u-correo')?.addEventListener('input', evento => {
    evento.currentTarget.setCustomValidity('');
    document.getElementById('u-correo-error').textContent = '';
});
document.getElementById('u-password')?.addEventListener('input', evento => {
    evento.currentTarget.setCustomValidity('');
});

document.getElementById('btn-abrir-solicitud')?.addEventListener('click', () => { if (modalSol) modalSol.hidden = false; });
document.getElementById('btn-cerrar-sol')?.addEventListener('click', () => { if (modalSol) modalSol.hidden = true; });
document.getElementById('btn-cancel-sol')?.addEventListener('click', () => { if (modalSol) modalSol.hidden = true; });

// 5. Formularios de envío
formUsuario?.addEventListener('submit', async (e) => {
    e.preventDefault();
    document.getElementById('u-correo').setCustomValidity('');
    if (usuarioEditandoId === null && !formUsuario.reportValidity()) {
        feedbackFormularioUsuario.textContent = 'Completa todos los campos obligatorios antes de crear el usuario.';
        feedbackFormularioUsuario.hidden = false;
        return;
    }

    const usuario = usuarioEditandoId === null
        ? {
            nombreUsuario: document.getElementById('u-username').value.trim(),
            correo: document.getElementById('u-correo').value.trim(),
            password: document.getElementById('u-password').value,
            telefono: document.getElementById('u-telefono').value.trim(),
            estado: document.getElementById('u-estado').value,
            rol: document.getElementById('u-rol').value,
        }
        : obtenerCambiosUsuario();

    const campoPassword = document.getElementById('u-password');
    campoPassword.setCustomValidity(
        usuarioEditandoId !== null
            && campoPassword.value
            && !campoPassword.checkValidity()
            ? 'La nueva contraseña debe tener entre 6 y 72 caracteres.'
            : '',
    );
    if (usuarioEditandoId !== null && !formUsuario.reportValidity()) return;

    if (usuarioEditandoId !== null && !hayCambiosUsuario(usuario)) {
        feedbackFormularioUsuario.textContent = 'No hay cambios para guardar. Modifica un campo antes de continuar.';
        feedbackFormularioUsuario.hidden = false;
        return;
    }

    botonGuardarUsuario.disabled = true;
    botonGuardarUsuario.textContent = 'Guardando...';
    feedbackFormularioUsuario.hidden = true;
    document.getElementById('u-correo-error').textContent = '';
    try {
        limpiarError();
        if (usuarioEditandoId === null) {
            await agregarUsuarioDirectorio(usuario);
        } else {
            await actualizarUsuarioDirectorio(usuarioEditandoId, usuario);
        }
        if (modalUser) modalUser.hidden = true;
        formUsuario.reset();
        usuarioEditandoId = null;
        datosOriginalesUsuario = null;
        await cargarDirectorio();
    } catch (error) {
        mostrarErrorFormularioUsuario(error);
    } finally {
        botonGuardarUsuario.disabled = false;
        botonGuardarUsuario.textContent = usuarioEditandoId === null ? 'Crear usuario' : 'Guardar cambios';
    }
});

document.getElementById('form-solicitud')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        await crearSolicitudApoyo({
            titular: document.getElementById('s-titular').value.trim(),
            tipo: document.getElementById('s-tipo').value,
            integrantes: Number(document.getElementById('s-integrantes').value),
        });
        if (modalSol) modalSol.hidden = true;
        e.target.reset();
    } catch (error) {
        mostrarError(error);
    }
});

// Inicialización de la vista
await cargarDirectorio();