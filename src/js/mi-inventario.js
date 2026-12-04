import { usuarioAutenticado } from './main.js';
import {
    actualizarLotePropio,
    crearInventarioPropio,
    crearLotePropio,
    obtenerMiInventario,
} from './datos.js';
import { crearPaginacion } from './paginacion.js';

const inventarioLista = document.getElementById('inventory-list');
const paginacionInventario = crearPaginacion(
    inventarioLista.closest('.inventory-page__table-scroll'),
    'alimentos',
);
const busqueda = document.getElementById('inventory-search');
const filtroEstado = document.getElementById('inventory-status-filter');
const contadorFiltros = document.getElementById('inventory-filter-count');
const dialogo = document.getElementById('inventory-dialog');
const formulario = document.getElementById('inventory-form');
const selectorAlimento = document.getElementById('inventory-food');
const errorFormulario = document.getElementById('inventory-form-error');
const feedback = document.getElementById('inventory-feedback');
const botonAgregar = document.getElementById('inventory-add-button');
const botonGuardar = document.getElementById('inventory-save');
const formatoNumero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });
let alimentos = [];
let inventarios = [];
let lotes = [];
let inventarioCargado = false;
let loteEditando = null;
const paginasLotes = new Map();
const lotesExpandidos = new Set();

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

function cantidad(valor, unidad) {
    return `${formatoNumero.format(Number(valor) || 0)} ${unidad || 'unidad'}`;
}

function fecha(valor) {
    if (!valor) return 'Sin fecha';
    const partes = String(valor).slice(0, 10).split('-').map(Number);
    if (partes.length !== 3 || partes.some(Number.isNaN)) return 'Sin fecha';
    return new Intl.DateTimeFormat('es-MX', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(new Date(partes[0], partes[1] - 1, partes[2]));
}

function mostrarFeedback(mensaje, error = false) {
    feedback.textContent = mensaje;
    feedback.hidden = !mensaje;
    feedback.classList.toggle('inventory-page__feedback--error', error);
}

function renderizar() {
    const lotesPorInventario = new Map();
    const cantidadesPorInventario = new Map();
    for (const lote of lotes) {
        const llave = String(lote.id_inventario);
        const agrupados = lotesPorInventario.get(llave) ?? [];
        agrupados.push(lote);
        lotesPorInventario.set(llave, agrupados);
        cantidadesPorInventario.set(
            llave,
            (cantidadesPorInventario.get(llave) ?? 0) + Number(lote.cantidad_actual || 0),
        );
    }

    document.getElementById('inventory-food-count').textContent = String(inventarios.length);
    document.getElementById('inventory-lot-count').textContent = String(lotes.length);
    document.getElementById('inventory-stock-count').textContent = String(
        lotes.filter(lote => Number(lote.cantidad_actual) > 0).length,
    );

    const termino = busqueda.value.trim().toLocaleLowerCase('es-MX');
    const estadoSeleccionado = filtroEstado.value;
    contadorFiltros.textContent = `${Number(Boolean(termino)) + Number(Boolean(estadoSeleccionado))} filtros`;
    const filtrados = inventarios.filter(inventario => (
        String(inventario.nombre_alimento ?? '').toLocaleLowerCase('es-MX').includes(termino)
        && (!estadoSeleccionado || String(inventario.estado).toLocaleLowerCase('es-MX') === estadoSeleccionado)
    ));

    if (!inventarios.length) {
        paginacionInventario.paginar([], renderizar);
        const fila = crearElemento('tr', '');
        const celda = crearElemento('td', 'inventory-page__message', 'Tu organización todavía no tiene alimentos registrados en el inventario.');
        celda.colSpan = 6;
        fila.appendChild(celda);
        inventarioLista.replaceChildren(fila);
        return;
    }

    if (!filtrados.length) {
        paginacionInventario.paginar([], renderizar);
        const fila = crearElemento('tr', '');
        const celda = crearElemento('td', 'inventory-page__message', 'No se encontraron alimentos con esos filtros.');
        celda.colSpan = 6;
        fila.appendChild(celda);
        inventarioLista.replaceChildren(fila);
        return;
    }

    const inventariosVisibles = paginacionInventario.paginar(filtrados, renderizar);
    const filas = [];
    for (const inventario of inventariosVisibles) {
        const idInventario = String(inventario.id_inventario);
        const unidad = inventario.unidad_medida;
        const lotesDeInventario = lotesPorInventario.get(idInventario) ?? [];
        const estado = String(inventario.estado || 'disponible').toLocaleLowerCase('es-MX');
        const fila = crearElemento('tr', '');
        const nombre = crearElemento('td', 'inventory-page__food-name', inventario.nombre_alimento);
        const cantidadTotal = Number(inventario.cantidad_disponible)
            || cantidadesPorInventario.get(idInventario)
            || 0;
        const celdaEstado = crearElemento('td', '');
        const claseEstado = estado === 'agotado'
            ? 'inventory-page__status inventory-page__status--agotado'
            : estado === 'por agotarse'
                ? 'inventory-page__status inventory-page__status--low'
                : 'inventory-page__status';
        celdaEstado.appendChild(crearElemento('span', claseEstado, estado));

        const celdaLotes = crearElemento('td', '');
        const verLotes = crearElemento(
            'button',
            'inventory-page__text-action',
            `${lotesDeInventario.length} ${lotesDeInventario.length === 1 ? 'lote' : 'lotes'}`,
        );
        verLotes.type = 'button';
        verLotes.setAttribute('aria-expanded', String(lotesExpandidos.has(idInventario)));
        verLotes.setAttribute('aria-label', `${lotesExpandidos.has(idInventario) ? 'Ocultar' : 'Ver'} lotes de ${inventario.nombre_alimento}`);
        verLotes.addEventListener('click', () => {
            if (lotesExpandidos.has(idInventario)) lotesExpandidos.delete(idInventario);
            else lotesExpandidos.add(idInventario);
            renderizar();
        });
        celdaLotes.appendChild(verLotes);

        const celdaAcciones = crearElemento('td', '');
        const agregarLote = crearElemento('button', 'inventory-page__action', '+');
        agregarLote.type = 'button';
        agregarLote.disabled = usuarioAutenticado.estadoOrganizacion !== 'activo';
        agregarLote.setAttribute('aria-label', `Agregar lote de ${inventario.nombre_alimento}`);
        agregarLote.addEventListener('click', () => abrirFormulario(inventario.id_alimento));
        celdaAcciones.appendChild(agregarLote);

        fila.append(
            nombre,
            crearElemento('td', '', unidad),
            crearElemento('td', 'inventory-page__stock', cantidad(cantidadTotal, unidad)),
            celdaEstado,
            celdaLotes,
            celdaAcciones,
        );
        filas.push(fila);

        if (!lotesExpandidos.has(idInventario)) continue;
        const filaDetalle = crearElemento('tr', 'inventory-page__lots-row');
        const celdaDetalle = crearElemento('td', '');
        celdaDetalle.colSpan = 6;
        const detalle = crearElemento('div', 'inventory-page__lots-detail');
        detalle.appendChild(crearElemento('h3', '', `Lotes de ${inventario.nombre_alimento}`));
        if (!lotesDeInventario.length) {
            detalle.appendChild(crearElemento('p', 'inventory-page__lots-empty', 'No hay lotes registrados para este alimento.'));
        } else {
            const listaLotes = crearElemento('ul', 'inventory-page__lots-list');
            detalle.appendChild(listaLotes);
            const estadoPaginaLotes = paginasLotes.get(idInventario) ?? { pagina: 1 };
            paginasLotes.set(idInventario, estadoPaginaLotes);
            const paginacionLotes = crearPaginacion(listaLotes, 'lotes', estadoPaginaLotes);
            const lotesVisibles = paginacionLotes.paginar(lotesDeInventario, renderizar);
            for (const lote of lotesVisibles) {
                const loteFila = crearElemento('li', 'inventory-page__lot');
                loteFila.append(
                    crearElemento('strong', '', lote.numero_lote || `Lote ${lote.id_lote}`),
                    crearElemento('span', '', `Caducidad: ${fecha(lote.fecha_caducidad)}`),
                    crearElemento('span', '', `Recepción: ${fecha(lote.fecha_recepcion)}`),
                    crearElemento('span', 'inventory-page__lot-stock', cantidad(lote.cantidad_actual, unidad)),
                );
                const editarLote = crearElemento('button', 'inventory-page__lot-edit', 'Ajustar lote');
                editarLote.type = 'button';
                editarLote.disabled = usuarioAutenticado.estadoOrganizacion !== 'activo';
                editarLote.setAttribute('aria-label', `Ajustar lote ${lote.numero_lote || lote.id_lote}`);
                editarLote.addEventListener('click', () => abrirFormulario(inventario.id_alimento, lote));
                loteFila.appendChild(editarLote);
                listaLotes.appendChild(loteFila);
            }
        }
        celdaDetalle.appendChild(detalle);
        filaDetalle.appendChild(celdaDetalle);
        filas.push(filaDetalle);
    }
    inventarioLista.replaceChildren(...filas);
}

function poblarAlimentos() {
    const fragmento = document.createDocumentFragment();
    for (const alimento of alimentos.filter(item => item.estado === 'activo')) {
        const option = document.createElement('option');
        option.value = String(alimento.id_alimento);
        option.textContent = `${alimento.nombre_alimento} (${alimento.unidad_medida})`;
        fragmento.appendChild(option);
    }
    selectorAlimento.appendChild(fragmento);
}

function abrirFormulario(idAlimento = '', lote = null) {
    formulario.reset();
    errorFormulario.hidden = true;
    loteEditando = lote;
    selectorAlimento.value = idAlimento ? String(idAlimento) : '';
    selectorAlimento.disabled = Boolean(lote);
    document.getElementById('inventory-dialog-title').textContent = lote ? 'Ajustar lote' : 'Agregar existencias';
    botonGuardar.textContent = lote ? 'Guardar cambios' : 'Guardar lote';
    if (lote) {
        formulario.elements.namedItem('numero_lote').value = lote.numero_lote;
        formulario.elements.namedItem('cantidad_inicial').value = String(lote.cantidad_inicial);
        formulario.elements.namedItem('cantidad_actual').value = String(lote.cantidad_actual);
        formulario.elements.namedItem('fecha_recepcion').value = String(lote.fecha_recepcion).slice(0, 10);
        formulario.elements.namedItem('fecha_caducidad').value = String(lote.fecha_caducidad).slice(0, 10);
        formulario.elements.namedItem('fecha_consumo_pref').value = String(lote.fecha_consumo_pref).slice(0, 10);
    }
    dialogo.showModal();
}

function obtenerInventarioParaAlimento(idAlimento) {
    return inventarios.find(item => Number(item.id_alimento) === Number(idAlimento));
}

function validarFechas(datos) {
    if (
        datos.fecha_recepcion
        && datos.fecha_caducidad
        && datos.fecha_caducidad < datos.fecha_recepcion
    ) {
        throw new Error('La fecha de caducidad no puede ser anterior a la fecha de recepción.');
    }
    if (
        datos.fecha_consumo_pref
        && datos.fecha_caducidad
        && datos.fecha_consumo_pref > datos.fecha_caducidad
    ) {
        throw new Error('La fecha de consumo preferente no puede ser posterior a la caducidad.');
    }
    if (
        datos.cantidad_actual !== ''
        && Number(datos.cantidad_actual) > Number(datos.cantidad_inicial)
    ) {
        throw new Error('La cantidad actual no puede exceder la cantidad inicial.');
    }
}

async function cargar() {
    const filaCarga = crearElemento('tr', '');
    const celdaCarga = crearElemento('td', 'inventory-page__message', 'Cargando inventario...');
    celdaCarga.colSpan = 6;
    filaCarga.appendChild(celdaCarga);
    inventarioLista.replaceChildren(filaCarga);
    try {
        const inventarioPropio = await obtenerMiInventario();
        inventarios = inventarioPropio.inventarios;
        lotes = inventarioPropio.lotes;
        alimentos = inventarioPropio.alimentos;
        poblarAlimentos();
        inventarioCargado = true;
        botonAgregar.disabled = usuarioAutenticado.estadoOrganizacion !== 'activo';
        renderizar();
    } catch (error) {
        inventarioCargado = false;
        paginacionInventario.limpiar();
        botonAgregar.disabled = true;
        const fila = crearElemento('tr', '');
        const celda = crearElemento(
            'td',
            'inventory-page__message inventory-page__message--error',
            error instanceof Error ? error.message : 'No se pudo cargar tu inventario.',
        );
        celda.colSpan = 6;
        fila.appendChild(celda);
        inventarioLista.replaceChildren(fila);
    }
}

botonAgregar.addEventListener('click', () => {
    if (!inventarioCargado) {
        mostrarFeedback('El inventario aún no se ha podido cargar. Actualiza la página e inténtalo de nuevo.', true);
        return;
    }
    if (usuarioAutenticado.estadoOrganizacion !== 'activo') {
        mostrarFeedback('La organización debe estar activa para agregar existencias.', true);
        return;
    }
    abrirFormulario();
});

function reiniciarPaginacion() {
    paginacionInventario.reiniciar();
    renderizar();
}

busqueda.addEventListener('input', reiniciarPaginacion);
filtroEstado.addEventListener('change', reiniciarPaginacion);

document.getElementById('inventory-dialog-close').addEventListener('click', () => dialogo.close());
document.getElementById('inventory-cancel').addEventListener('click', () => dialogo.close());
dialogo.addEventListener('click', evento => {
    if (evento.target === dialogo) dialogo.close();
});

formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    errorFormulario.hidden = true;
    if (!formulario.reportValidity()) return;
    const datos = Object.fromEntries(new FormData(formulario));
    try {
        validarFechas(datos);
    } catch (error) {
        errorFormulario.textContent = error.message;
        errorFormulario.hidden = false;
        return;
    }

    botonGuardar.disabled = true;
    botonGuardar.textContent = 'Guardando...';
    mostrarFeedback('');
    try {
        let inventario = obtenerInventarioParaAlimento(datos.id_alimento);
        if (loteEditando) {
            inventario = inventarios.find(item => Number(item.id_inventario) === Number(loteEditando.id_inventario));
            if (!inventario) throw new Error('No se encontró el inventario asociado al lote.');
            await actualizarLotePropio(loteEditando.id_lote, {
                ...datos,
                id_inventario: inventario.id_inventario,
            });
        } else {
            if (!inventario) {
                inventario = await crearInventarioPropio(datos.id_alimento);
            }
            if (!inventario?.id_inventario) {
                throw new Error('El servidor no devolvió el identificador del inventario creado.');
            }
            await crearLotePropio({
                ...datos,
                id_inventario: inventario.id_inventario,
            });
        }
        dialogo.close();
        mostrarFeedback(loteEditando
            ? 'El lote se actualizó correctamente.'
            : 'El lote se agregó al inventario de tu organización.');
        loteEditando = null;
        selectorAlimento.disabled = false;
        await cargar();
    } catch (error) {
        errorFormulario.textContent = error instanceof Error ? error.message : 'No se pudo guardar el lote.';
        errorFormulario.hidden = false;
        await cargar();
    } finally {
        botonGuardar.disabled = false;
        botonGuardar.textContent = loteEditando ? 'Guardar cambios' : 'Guardar lote';
    }
});

if (usuarioAutenticado.estadoOrganizacion !== 'activo') {
    botonAgregar.title = 'La organización debe estar activa para agregar existencias.';
}

await cargar();
