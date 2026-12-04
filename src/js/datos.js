// src/js/datos.js
import { ApiError, api } from './api.js';
import { obtenerUsuario } from './sesion.js';

const alimentosResumen = [
    { id: 1, nombre: "Manzana Red", cantidad_disponible: 150, estado: "disponible" },
    { id: 2, nombre: "Arroz Integral", cantidad_disponible: 50, estado: "por caducar" }
];

const beneficiarios = [
    { id_beneficiario: 1, nombre: "Elena", apellido: "Martínez", telefono: "5551234101", correo: "elena.martinez@example.com", numero_integrantes: 4, colonia: "Las Flores", direccion: "Calle Nardo 12" },
    { id_beneficiario: 2, nombre: "Carlos", apellido: "Pérez", telefono: "5551234102", correo: "carlos.perez@example.com", numero_integrantes: 5, colonia: "San Miguel", direccion: "Av. Hidalgo 45" },
    { id_beneficiario: 3, nombre: "Lucía", apellido: "Gómez", telefono: "5551234103", correo: "lucia.gomez@example.com", numero_integrantes: 3, colonia: "Centro", direccion: "Calle Reforma 8" },
    { id_beneficiario: 4, nombre: "Roberto", apellido: "García", telefono: "5551234104", correo: "roberto.garcia@example.com", numero_integrantes: 2, colonia: "La Esperanza", direccion: "Calle Olivo 21" }
];

let donaciones = [];

// Función para obtener los widgets del Home
export async function obtenerResumenDashboard() {
    const rol = String(obtenerUsuario()?.role ?? obtenerUsuario()?.rol ?? '')
        .toLocaleLowerCase('es-MX');
    const normalizarEstado = valor => String(valor ?? '').trim().toLocaleLowerCase('es-MX');
    const cargarLista = async (ruta, claves) => {
        const respuesta = await api.get(ruta);
        const lista = obtenerLista(respuesta, claves);
        if (!lista) throw new Error('El servidor devolvió una lista inválida.');
        return lista;
    };
    const crearIndicador = (titulo, resultado, seleccionarValor, detalle, href, accion) => ({
        titulo,
        valor: resultado.status === 'fulfilled' ? seleccionarValor(resultado.value) : null,
        detalle,
        href,
        accion,
        error: resultado.status === 'rejected' ? resultado.reason : null,
    });
    const estadoEs = (registro, estados) => estados.includes(normalizarEstado(
        registro.estado ?? registro.estado_reclamo ?? registro.estadoReclamo ?? registro.status,
    ));
    const fechaLimite = new Date();
    fechaLimite.setDate(fechaLimite.getDate() + 30);
    const hoy = new Date().toISOString().slice(0, 10);
    const limite = fechaLimite.toISOString().slice(0, 10);
    const lotesPorCaducar = lotes => lotes.filter(lote => {
        const fecha = lote.fechaCaducidad ?? lote.fecha_caducidad;
        return fecha && fecha >= hoy && fecha <= limite;
    }).length;
    const metricas = [];

    if (rol === 'admin') {
        const [usuarios, organizaciones, donaciones, beneficiarios] = await Promise.allSettled([
            cargarLista('/api/usuarios', ['usuarios', 'users']),
            cargarLista('/api/organizaciones/pendientes', ['organizaciones', 'organizations', 'items']),
            obtenerDonaciones(),
            cargarLista('/api/beneficiarios', ['beneficiarios']),
        ]);
        metricas.push(
            crearIndicador('Cuentas registradas', usuarios, lista => lista.length, 'Usuarios en el sistema', './usuarios.html', 'Administrar usuarios'),
            crearIndicador('Organizaciones por validar', organizaciones, lista => lista.length, 'Pendientes de aprobación', './organizaciones-pendientes.html', 'Revisar organizaciones'),
            crearIndicador('Donaciones disponibles', donaciones, lista => lista.filter(item => estadoEs(item, ['disponible'])).length, 'Listas para asignarse', './donaciones.html', 'Ver donaciones'),
            crearIndicador('Perfiles beneficiarios', beneficiarios, lista => lista.length, 'Registrados en la plataforma', './usuarios.html', 'Ver usuarios'),
        );
    } else if (rol === 'comercio') {
        const [donaciones, lotes] = await Promise.allSettled([
            obtenerDonaciones(),
            cargarLista('/api/lots/mine', ['lots', 'lotes']),
        ]);
        metricas.push(
            crearIndicador('Mis donaciones', donaciones, lista => lista.length, 'Registros de tu comercio', './donaciones.html', 'Administrar donaciones'),
            crearIndicador('Disponibles', donaciones, lista => lista.filter(item => estadoEs(item, ['disponible'])).length, 'A la espera de asignación', './donaciones.html', 'Revisar reclamos'),
            crearIndicador('Asignadas o entregadas', donaciones, lista => lista.filter(item => estadoEs(item, ['asignada', 'assigned', 'entregada', 'delivered'])).length, 'Donaciones en seguimiento', './donaciones.html', 'Ver seguimiento'),
            crearIndicador('Lotes por caducar', lotes, lotesPorCaducar, 'Con caducidad en los próximos 30 días', './donaciones.html', 'Revisar existencias'),
        );
    } else if (rol === 'organizacion') {
        const [reclamos, asignadas, lotes, solicitudes] = await Promise.allSettled([
            obtenerMisReclamosDonaciones(),
            obtenerDonacionesRecibidas(),
            cargarLista('/api/lots/mine', ['lots', 'lotes']),
            cargarLista('/api/requests', ['requests', 'solicitudes', 'items']),
        ]);
        metricas.push(
            crearIndicador('Reclamos pendientes', reclamos, lista => lista.filter(item => estadoEs(item, ['solicitado', 'pendiente', 'requested', 'pending'])).length, 'A la espera del comercio', './mis-reclamos.html', 'Revisar reclamos'),
            crearIndicador('Donaciones asignadas', asignadas, lista => lista.length, 'Confirma la recepción al recibirlas', './mis-reclamos.html', 'Ver donaciones'),
            crearIndicador('Lotes en inventario', lotes, lista => lista.filter(item => Number(item.cantidadActual ?? item.cantidad_actual ?? 0) > 0).length, 'Con existencias disponibles', './mi-inventario.html', 'Abrir inventario'),
            crearIndicador('Solicitudes pendientes', solicitudes, lista => lista.length, 'Disponibles para atender', './solicitudes-recibidas.html', 'Atender solicitudes'),
        );
    } else if (rol === 'beneficiario') {
        const [solicitudes, preferencias, alergias] = await Promise.allSettled([
            obtenerSolicitudesApoyo(),
            obtenerPreferenciasBeneficiario(),
            obtenerAlergiasBeneficiario(),
        ]);
        const bienestar = preferencias.status === 'fulfilled' && alergias.status === 'fulfilled'
            ? {
                status: 'fulfilled',
                value: preferencias.value.length + alergias.value.filter(item => item.declarada).length,
            }
            : {
                status: 'rejected',
                reason: preferencias.status === 'rejected' ? preferencias.reason : alergias.reason,
            };
        metricas.push(
            crearIndicador('Mis solicitudes', solicitudes, lista => lista.length, 'Solicitudes registradas', './mis-pedidos.html', 'Consultar pedidos'),
            crearIndicador('En espera', solicitudes, lista => lista.filter(item => estadoEs(item, ['pendiente', 'pending'])).length, 'Pendientes de atención', './mis-pedidos.html', 'Ver estado'),
            crearIndicador('Atendidas', solicitudes, lista => lista.filter(item => estadoEs(item, ['atendida', 'served', 'entregada', 'delivered'])).length, 'Solicitudes completadas', './mis-pedidos.html', 'Ver historial'),
            crearIndicador('Preferencias y alergias', bienestar, total => total, 'Preferencias y alergias declaradas', './preferencias-alergias.html', 'Consultar bienestar'),
        );
    } else {
        throw new Error('No se pudo identificar tu rol para cargar el resumen.');
    }

    return {
        metricas,
        errores: metricas.filter(metrica => metrica.error).map(metrica => metrica.titulo),
    };
}

const categorias = [
    { id_categoria: 1, nombre_categoria: "Frutas", descripcion: "Frutas frescas y de temporada.", estado: "activa" },
    { id_categoria: 2, nombre_categoria: "Verduras", descripcion: "Verduras y hortalizas.", estado: "activa" },
    { id_categoria: 3, nombre_categoria: "Cereales", descripcion: "Granos y cereales básicos.", estado: "activa" },
    { id_categoria: 4, nombre_categoria: "Legumbres", descripcion: "Leguminosas secas.", estado: "activa" },
    { id_categoria: 5, nombre_categoria: "Lácteos", descripcion: "Leche y productos lácteos.", estado: "activa" }
];

const alimentosIniciales = [
    { id_alimento: 1, id_categoria: 1, nombre_alimento: "Manzana gala", descripcion: "Manzana fresca.", unidad_medida: "Pieza", calorias_porcion: 52, proteinas: 0.3, carbohidratos: 14, grasas: 0.2, estado: "disponible" },
    { id_alimento: 2, id_categoria: 2, nombre_alimento: "Jitomate saladette", descripcion: "Jitomate fresco.", unidad_medida: "Kilogramo", calorias_porcion: 18, proteinas: 0.9, carbohidratos: 3.9, grasas: 0.2, estado: "agotado" },
    { id_alimento: 3, id_categoria: 3, nombre_alimento: "Arroz blanco", descripcion: "Arroz de grano largo.", unidad_medida: "Kilogramo", calorias_porcion: 130, proteinas: 2.7, carbohidratos: 28, grasas: 0.3, estado: "disponible" },
    { id_alimento: 4, id_categoria: 4, nombre_alimento: "Frijol negro", descripcion: "Frijol seco.", unidad_medida: "Kilogramo", calorias_porcion: 132, proteinas: 8.9, carbohidratos: 23.7, grasas: 0.5, estado: "disponible" },
    { id_alimento: 5, id_categoria: 5, nombre_alimento: "Leche entera", descripcion: "Leche de vaca entera.", unidad_medida: "Litro", calorias_porcion: 61, proteinas: 3.2, carbohidratos: 4.8, grasas: 3.3, estado: "agotado" },
    { id_alimento: 6, id_categoria: 1, nombre_alimento: "Plátano", descripcion: "Plátano fresco.", unidad_medida: "Pieza", calorias_porcion: 89, proteinas: 1.1, carbohidratos: 22.8, grasas: 0.3, estado: "disponible" },
    { id_alimento: 7, id_categoria: 2, nombre_alimento: "Zanahoria", descripcion: "Zanahoria fresca.", unidad_medida: "Kilogramo", calorias_porcion: 41, proteinas: 0.9, carbohidratos: 9.6, grasas: 0.2, estado: "disponible" },
    { id_alimento: 8, id_categoria: 3, nombre_alimento: "Avena", descripcion: "Avena en hojuelas.", unidad_medida: "Kilogramo", calorias_porcion: 389, proteinas: 16.9, carbohidratos: 66.3, grasas: 6.9, estado: "disponible" },
    { id_alimento: 9, id_categoria: 4, nombre_alimento: "Lenteja", descripcion: "Lenteja seca.", unidad_medida: "Kilogramo", calorias_porcion: 116, proteinas: 9, carbohidratos: 20.1, grasas: 0.4, estado: "disponible" },
    { id_alimento: 10, id_categoria: 5, nombre_alimento: "Yogur natural", descripcion: "Yogur natural sin azúcar.", unidad_medida: "Litro", calorias_porcion: 61, proteinas: 3.5, carbohidratos: 4.7, grasas: 3.3, estado: "disponible" }
];

const comercios = [
    { id_comercio: 1, nombre_comercial: "Abarrotes La Esperanza", razon_social: "Abarrotes La Esperanza S.A.", tipo_comercio: "Abarrotes" },
    { id_comercio: 2, nombre_comercial: "Frutas Don Luis", razon_social: "Luis Hernández", tipo_comercio: "Frutería" },
    { id_comercio: 3, nombre_comercial: "Panadería El Trigal", razon_social: "Panadería El Trigal S. de R.L.", tipo_comercio: "Panadería", telefono: "5551234567", correo: "contacto@eltrigal.example", direccion: "Calle Reforma 24", colonia: "Centro" }
];

const donacionesIniciales = [
    { id_donacion: 1, id_comercio: 1, id_organizacion: 1, fecha_donacion: "2026-11-18", cantidad_total: 50, estado: "pendiente", observaciones: "Donación de prueba para mostrar el seguimiento." }
];

const detallesDonacionesIniciales = [
    { id_donacion: 1, id_alimento: 3, cantidad: 30, fecha_caducidad: "2027-02-20", fecha_consumo_preferente: null },
    { id_donacion: 1, id_alimento: 4, cantidad: 20, fecha_caducidad: null, fecha_consumo_preferente: "2027-01-15" }
];

const donacionesDisponiblesIniciales = [
    { id_donacion: 248, id_comercio: 1, id_organizacion: null, fecha_donacion: "2026-11-19", cantidad_total: 36, estado: "disponible", observaciones: "Productos secos en buen estado." },
    { id_donacion: 249, id_comercio: 2, id_organizacion: null, fecha_donacion: "2026-11-18", cantidad_total: 28, estado: "disponible", observaciones: "Fruta y verdura fresca." },
    { id_donacion: 250, id_comercio: 3, id_organizacion: null, fecha_donacion: "2026-11-17", cantidad_total: 42, estado: "disponible", observaciones: "Pan del día y productos de despensa." },
    { id_donacion: 251, id_comercio: 1, id_organizacion: null, fecha_donacion: "2026-11-16", cantidad_total: 31, estado: "disponible", observaciones: "Alimentos empacados y etiquetados." },
    { id_donacion: 252, id_comercio: 2, id_organizacion: 1, fecha_donacion: "2026-11-15", cantidad_total: 18, estado: "recibida", observaciones: "Recibida por el comedor." },
    { id_donacion: 253, id_comercio: 3, id_organizacion: null, fecha_donacion: "2026-11-14", cantidad_total: 12, estado: "cancelada", observaciones: "Cancelada por el comercio." }
];

const detalle_donaciones = [
    { id_donacion: 248, id_alimento: 3, cantidad: 20, fecha_caducidad: "2027-02-20", fecha_consumo_preferente: null },
    { id_donacion: 248, id_alimento: 4, cantidad: 10, fecha_caducidad: null, fecha_consumo_preferente: "2027-01-15" },
    { id_donacion: 248, id_alimento: 8, cantidad: 6, fecha_caducidad: "2026-12-30", fecha_consumo_preferente: null },
    { id_donacion: 249, id_alimento: 1, cantidad: 12, fecha_caducidad: "2026-11-25", fecha_consumo_preferente: null },
    { id_donacion: 249, id_alimento: 6, cantidad: 10, fecha_caducidad: "2026-11-24", fecha_consumo_preferente: null },
    { id_donacion: 249, id_alimento: 7, cantidad: 6, fecha_caducidad: "2026-11-27", fecha_consumo_preferente: null },
    { id_donacion: 250, id_alimento: 8, cantidad: 18, fecha_caducidad: "2027-03-10", fecha_consumo_preferente: null },
    { id_donacion: 250, id_alimento: 9, cantidad: 14, fecha_caducidad: null, fecha_consumo_preferente: "2027-02-01" },
    { id_donacion: 250, id_alimento: 10, cantidad: 10, fecha_caducidad: "2026-11-26", fecha_consumo_preferente: null },
    { id_donacion: 251, id_alimento: 3, cantidad: 12, fecha_caducidad: "2027-04-20", fecha_consumo_preferente: null },
    { id_donacion: 251, id_alimento: 6, cantidad: 11, fecha_caducidad: "2026-11-26", fecha_consumo_preferente: null },
    { id_donacion: 251, id_alimento: 9, cantidad: 8, fecha_caducidad: null, fecha_consumo_preferente: "2027-03-01" },
    { id_donacion: 252, id_alimento: 1, cantidad: 8, fecha_caducidad: "2027-01-12", fecha_consumo_preferente: null },
    { id_donacion: 252, id_alimento: 7, cantidad: 6, fecha_caducidad: "2027-01-10", fecha_consumo_preferente: null },
    { id_donacion: 252, id_alimento: 8, cantidad: 4, fecha_caducidad: "2027-04-20", fecha_consumo_preferente: null },
    { id_donacion: 253, id_alimento: 3, cantidad: 5, fecha_caducidad: "2027-02-20", fecha_consumo_preferente: null },
    { id_donacion: 253, id_alimento: 4, cantidad: 4, fecha_caducidad: null, fecha_consumo_preferente: "2027-02-01" },
    { id_donacion: 253, id_alimento: 10, cantidad: 3, fecha_caducidad: "2027-01-10", fecha_consumo_preferente: null }
];

const unidades_medida = [
    { id_unidad: 1, nombre_unidad: "Kilogramo", abreviatura: "kg" },
    { id_unidad: 2, nombre_unidad: "Gramo", abreviatura: "g" },
    { id_unidad: 3, nombre_unidad: "Litro", abreviatura: "L" },
    { id_unidad: 4, nombre_unidad: "Mililitro", abreviatura: "ml" },
    { id_unidad: 5, nombre_unidad: "Pieza", abreviatura: "pieza" },
    { id_unidad: 6, nombre_unidad: "Porción", abreviatura: "porción" }
];

let inventarios = [];
let lotes = [];

const claveDonacionesGuardadas = "nutricom.donaciones";
let detallesDonaciones = [];

function combinarPorClave(iniciales, guardados, obtenerClave) {
    const registros = new Map(iniciales.map(registro => [obtenerClave(registro), { ...registro }]));
    for (const registro of guardados) {
        const clave = obtenerClave(registro);
        registros.set(clave, { ...registros.get(clave), ...registro });
    }
    return [...registros.values()];
}

function cargarDonaciones() {
    const donacionesBase = [...donacionesIniciales, ...donacionesDisponiblesIniciales];
    const detallesBase = [...detallesDonacionesIniciales, ...detalle_donaciones];
    const datosBase = {
        donaciones: donacionesBase.map(donacion => ({ ...donacion })),
        detalles: detallesBase.map(detalle => ({ ...detalle })),
        inventarios: [],
        lotes: []
    };

    if (typeof localStorage === "undefined") {
        return datosBase;
    }

    const guardados = localStorage.getItem(claveDonacionesGuardadas);
    if (guardados === null) {
        return datosBase;
    }

    const datosGuardados = JSON.parse(guardados);
    if (
        !datosGuardados
        || !Array.isArray(datosGuardados.donaciones)
        || !Array.isArray(datosGuardados.detalles)
        || (datosGuardados.inventarios !== undefined && !Array.isArray(datosGuardados.inventarios))
        || (datosGuardados.lotes !== undefined && !Array.isArray(datosGuardados.lotes))
    ) {
        throw new Error("Las donaciones guardadas localmente tienen un formato inválido.");
    }

    return {
        donaciones: combinarPorClave(
            donacionesBase,
            datosGuardados.donaciones,
            donacion => donacion.id_donacion,
        ),
        detalles: combinarPorClave(
            detallesBase,
            datosGuardados.detalles,
            detalle => `${detalle.id_donacion}:${detalle.id_alimento}`,
        ),
        inventarios: Array.isArray(datosGuardados.inventarios) ? datosGuardados.inventarios : [],
        lotes: Array.isArray(datosGuardados.lotes) ? datosGuardados.lotes : []
    };
}

function guardarDonaciones(
    nuevasDonaciones,
    nuevosDetalles,
    nuevosInventarios = inventarios,
    nuevosLotes = lotes,
) {
    if (typeof localStorage !== "undefined") {
        localStorage.setItem(claveDonacionesGuardadas, JSON.stringify({
            donaciones: nuevasDonaciones,
            detalles: nuevosDetalles,
            inventarios: nuevosInventarios,
            lotes: nuevosLotes
        }));
    }
}

donaciones = [...donacionesIniciales, ...donacionesDisponiblesIniciales];
detallesDonaciones = [...detallesDonacionesIniciales, ...detalle_donaciones];
inventarios = [];
lotes = [];

const claveAlimentosGuardados = "nutricom.alimentos";

function cargarAlimentosCatalogo() {
    if (typeof localStorage === "undefined") {
        return alimentosIniciales.map(alimento => ({ ...alimento }));
    }

    const guardados = localStorage.getItem(claveAlimentosGuardados);
    if (guardados === null) {
        return alimentosIniciales.map(alimento => ({ ...alimento }));
    }

    const alimentosParseados = JSON.parse(guardados);
    if (!Array.isArray(alimentosParseados)) {
        throw new Error("Los alimentos guardados localmente tienen un formato inválido.");
    }

    return alimentosParseados;
}

let alimentos = alimentosIniciales.map(alimento => ({ ...alimento }));

function guardarAlimentosCatalogo() {
    if (typeof localStorage !== "undefined") {
        localStorage.setItem(claveAlimentosGuardados, JSON.stringify(alimentos));
    }
}

function normalizarDatosAlimento(datos, categoriasApi, unidadesApi) {
    if (!datos || typeof datos !== "object") {
        throw new Error("Los datos del alimento no son válidos.");
    }

    const camposNumericos = ["calorias_porcion", "proteinas", "carbohidratos", "grasas"];
    if (camposNumericos.some(campo => datos[campo] === "" || datos[campo] === null || datos[campo] === undefined)) {
        throw new Error("Completa todos los valores nutricionales.");
    }

    const idCategoria = Number(datos.id_categoria);
    const idUnidad = Number(datos.id_unidad)
        || unidadesApi.find(unidad => normalizarUnidad(unidad.nombre_unidad) === normalizarUnidad(datos.unidad_medida)
            || normalizarUnidad(unidad.abreviatura) === normalizarUnidad(datos.unidad_medida))?.id_unidad;
    const nombreAlimento = String(datos.nombre_alimento ?? "").trim();
    const estado = String(datos.estado ?? "").trim().toLocaleLowerCase('es-MX');

    if (!categoriasApi.some(categoria => categoria.id_categoria === idCategoria)) {
        throw new Error("Selecciona una categoría válida para el alimento.");
    }
    if (!nombreAlimento || !idUnidad) {
        throw new Error("El nombre y la unidad de medida son obligatorios.");
    }
    if (!['activo', 'inactivo'].includes(estado)) {
        throw new Error("Selecciona un estado válido para el alimento.");
    }
    const valoresNumericos = [datos.calorias_porcion, datos.proteinas, datos.carbohidratos, datos.grasas].map(Number);
    if (valoresNumericos
        .some(valor => !Number.isFinite(valor) || valor < 0)) {
        throw new Error("Los valores nutricionales deben ser números iguales o mayores a cero.");
    }

    return {
        nombreAlimento,
        descripcion: String(datos.descripcion ?? '').trim(),
        idCategoria,
        idUnidad,
        caloriasPorcion: Number(datos.calorias_porcion),
        proteinas: Number(datos.proteinas),
        carbohidratos: Number(datos.carbohidratos),
        grasas: Number(datos.grasas),
        estado,
    };
}

function obtenerLista(respuesta, claves = []) {
    if (Array.isArray(respuesta)) return respuesta;
    for (const clave of ['data', ...claves]) {
        if (Array.isArray(respuesta?.[clave])) return respuesta[clave];
    }
    return null;
}

function normalizarCategoria(categoria) {
    const estado = String(categoria.estado ?? '').toLocaleLowerCase('es-MX');
    return {
        ...categoria,
        id_categoria: categoria.idCategoria ?? categoria.id_categoria ?? categoria.id,
        nombre_categoria: categoria.nombreCategoria ?? categoria.nombre_categoria ?? categoria.nombre ?? '',
        estado: estado === 'activo' ? 'activa' : estado === 'inactivo' ? 'inactiva' : estado,
    };
}

function normalizarUnidadApi(unidad) {
    return {
        ...unidad,
        id_unidad: unidad.idUnidad ?? unidad.id_unidad ?? unidad.id,
        nombre_unidad: unidad.nombreUnidad ?? unidad.nombre_unidad ?? unidad.nombre ?? '',
        abreviatura: unidad.abreviatura ?? unidad.simbolo ?? '',
    };
}

function normalizarAlimento(alimento, unidadesApi) {
    const idUnidad = alimento.idUnidad ?? alimento.id_unidad;
    const unidad = unidadesApi.find(item => Number(item.id_unidad) === Number(idUnidad));
    return {
        ...alimento,
        id_alimento: alimento.idAlimento ?? alimento.id_alimento ?? alimento.id,
        id_categoria: alimento.idCategoria ?? alimento.id_categoria,
        id_unidad: idUnidad,
        nombre_alimento: alimento.nombreAlimento ?? alimento.nombre_alimento ?? alimento.nombre ?? '',
        descripcion: alimento.descripcion ?? '',
        unidad_medida: alimento.unidadMedida ?? alimento.unidad_medida ?? unidad?.nombre_unidad ?? '',
        unidad_abreviatura: alimento.abreviatura ?? alimento.unitAbbreviation ?? unidad?.abreviatura ?? unidad?.nombre_unidad ?? '',
        calorias_porcion: alimento.caloriasPorcion ?? alimento.calorias_porcion ?? 0,
        proteinas: alimento.proteinas ?? 0,
        carbohidratos: alimento.carbohidratos ?? 0,
        grasas: alimento.grasas ?? 0,
        estado: String(alimento.estado ?? '').toLocaleLowerCase('es-MX'),
    };
}

export async function obtenerCategorias() {
    const respuesta = await api.get('/api/categories');
    const lista = obtenerLista(respuesta, ['categories', 'categorias']);
    if (!lista) throw new Error('El servidor devolvió un catálogo de categorías inválido.');
    return lista.map(normalizarCategoria);
}

export async function obtenerAlimentos() {
    const [respuesta, unidades] = await Promise.all([
        api.get('/api/foods'),
        obtenerUnidades(),
    ]);
    const lista = obtenerLista(respuesta, ['foods', 'alimentos']);
    if (!lista) throw new Error('El servidor devolvió un catálogo de alimentos inválido.');
    return lista.map(alimento => normalizarAlimento(alimento, unidades));
}

export async function obtenerUnidades() {
    const respuesta = await api.get('/api/units');
    const lista = obtenerLista(respuesta, ['units', 'unidades']);
    if (!lista) throw new Error('El servidor devolvió un catálogo de unidades inválido.');
    return lista.map(normalizarUnidadApi);
}

const recetasEconomicas = [
    {
        id: 1,
        nombre: 'Ensalada tibia de verduras',
        imagen: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80',
        textoAlternativo: 'Ensalada de verduras frescas',
        tiempoMinutos: 25,
        porciones: 4,
        costoEstimado: 68,
        ingredientes: [
            { nombre: 'Jitomate', cantidad: '2 piezas', disponible: false },
            { nombre: 'Zanahoria', cantidad: '2 piezas', disponible: true },
            { nombre: 'Calabacita', cantidad: '1 pieza', disponible: true },
            { nombre: 'Cebolla', cantidad: '1/2 pieza', disponible: true },
            { nombre: 'Limón', cantidad: '2 piezas', disponible: true },
            { nombre: 'Aceite vegetal', cantidad: '1 cucharada', disponible: true },
        ],
        preparacion: [
            'Lava y corta las verduras en piezas pequeñas.',
            'Calienta el aceite y cocina las verduras hasta que estén suaves.',
            'Agrega limón al gusto y sirve tibia.',
        ],
    },
    {
        id: 2,
        nombre: 'Sopa nutritiva de temporada',
        imagen: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=800&q=80',
        textoAlternativo: 'Tazón de sopa nutritiva',
        tiempoMinutos: 35,
        porciones: 6,
        costoEstimado: 82,
        ingredientes: [
            { nombre: 'Zanahoria', cantidad: '2 piezas', disponible: true },
            { nombre: 'Papa', cantidad: '2 piezas', disponible: true },
            { nombre: 'Calabacita', cantidad: '1 pieza', disponible: true },
            { nombre: 'Cebolla', cantidad: '1/2 pieza', disponible: true },
            { nombre: 'Caldo de verduras', cantidad: '1 litro', disponible: true },
        ],
        preparacion: [
            'Lava, pela y corta las verduras en cubos.',
            'Coloca las verduras y el caldo en una olla.',
            'Cocina a fuego medio hasta que las verduras estén suaves.',
        ],
    },
    {
        id: 3,
        nombre: 'Tortitas de arroz y frijol',
        imagen: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80',
        textoAlternativo: 'Tortitas preparadas para servir',
        tiempoMinutos: 30,
        porciones: 5,
        costoEstimado: 54,
        ingredientes: [
            { nombre: 'Arroz cocido', cantidad: '2 tazas', disponible: true },
            { nombre: 'Frijol negro cocido', cantidad: '1 taza', disponible: true },
            { nombre: 'Avena', cantidad: '1/2 taza', disponible: true },
            { nombre: 'Cebolla', cantidad: '1/4 pieza', disponible: true },
            { nombre: 'Huevo', cantidad: '1 pieza', disponible: false },
        ],
        preparacion: [
            'Machaca los frijoles y mézclalos con el arroz.',
            'Incorpora la avena, el huevo y la cebolla picada.',
            'Forma tortitas y cocínalas en un sartén hasta que estén doradas.',
        ],
    },
];

export async function obtenerRecetasEconomicas() {
    const usuario = obtenerUsuario();
    const rol = String(usuario?.role ?? usuario?.rol ?? '').toLocaleLowerCase('es-MX');
    const respuesta = await api.get(rol === 'beneficiario' ? '/api/recipes/recommended' : '/api/recipes');
    const lista = obtenerLista(respuesta, ['recipes', 'recetas']);
    if (!lista) throw new Error('El servidor devolvió una lista de recetas inválida.');
    return Promise.all(lista.map(async receta => {
        const id = receta.idReceta ?? receta.id_receta ?? receta.id;
        const respuestaIngredientes = await api.get(`/api/recipes/${encodeURIComponent(id)}/ingredients`);
        const ingredientes = obtenerLista(respuestaIngredientes, ['ingredients', 'ingredientes']) ?? [];
        return {
            ...receta,
            id,
            nombre: receta.nombreReceta ?? receta.nombre_receta ?? receta.nombre ?? '',
            tiempoMinutos: receta.tiempoPreparacion ?? receta.tiempo_preparacion ?? 0,
            porciones: receta.porciones ?? 0,
            costoEstimado: receta.costoEstimado ?? receta.costo_estimado ?? 0,
            imagen: receta.imagen ?? '',
            textoAlternativo: receta.nombreReceta ?? receta.nombre_receta ?? receta.nombre ?? 'Receta',
            ingredientes: ingredientes.map(ingrediente => ({
                ...ingrediente,
                nombre: ingrediente.nombreAlimento ?? ingrediente.nombre_alimento ?? ingrediente.nombre ?? '',
                cantidad: ingrediente.cantidadTexto ?? ingrediente.cantidad_texto ?? ingrediente.cantidad ?? '',
            })),
            propuesta: receta.propuesta ?? '',
        };
    }));
}

export async function obtenerAlimento(id) {
    const [respuesta, unidades] = await Promise.all([
        api.get(`/api/foods/${encodeURIComponent(id)}`),
        obtenerUnidades(),
    ]);
    const alimento = respuesta?.alimento ?? respuesta?.data ?? respuesta;
    return alimento && typeof alimento === 'object' ? normalizarAlimento(alimento, unidades) : null;
}

export async function obtenerComercios() {
    const respuesta = await api.get('/api/commerces');
    const lista = obtenerLista(respuesta, ['commerces', 'comercios']);
    if (!lista) throw new Error('El servidor devolvió una lista de comercios inválida.');
    return lista.map(normalizarComercio).map(comercio => ({
        ...comercio,
        nombre_comercial: comercio.nombreComercial,
        razon_social: comercio.razonSocial,
        tipo_comercio: comercio.tipoComercio,
    }));
}

function normalizarOrganizacion(organizacion) {
    const nombreOrganizacion = organizacion.nombreOrganizacion ?? organizacion.nombre_organizacion ?? '';
    const tipoOrganizacion = organizacion.tipoOrganizacion ?? organizacion.tipo_organizacion ?? '';
    return {
        ...organizacion,
        id_organizacion: organizacion.idOrganizacion ?? organizacion.id_organizacion ?? organizacion.id,
        nombreOrganizacion,
        nombre_organizacion: nombreOrganizacion,
        tipoOrganizacion,
        tipo_organizacion: tipoOrganizacion,
        responsable: organizacion.responsable ?? '',
        direccion: organizacion.direccion ?? '',
        estado: organizacion.estado ?? organizacion.status ?? '',
    };
}

function normalizarBeneficiario(beneficiario) {
    return {
        ...beneficiario,
        id_beneficiario: beneficiario.idBeneficiario ?? beneficiario.id_beneficiario ?? beneficiario.id,
        nombre: beneficiario.nombre ?? beneficiario.name ?? '',
        apellido: beneficiario.apellido ?? '',
        apellidoMaterno: beneficiario.apellidoMaterno ?? beneficiario.apellido_materno ?? '',
        telefono: beneficiario.telefono ?? '',
        correo: beneficiario.correo ?? beneficiario.email ?? '',
        numeroIntegrantes: beneficiario.numeroIntegrantes ?? beneficiario.numero_integrantes ?? '',
        idColonia: beneficiario.idColonia ?? beneficiario.id_colonia ?? '',
        colonia: beneficiario.colonia ?? '',
        calle: beneficiario.calle ?? '',
        numero: beneficiario.numero ?? '',
        direccion: beneficiario.direccion ?? '',
    };
}

function normalizarComercio(comercio) {
    return {
        ...comercio,
        id_comercio: comercio.idComercio ?? comercio.id_comercio ?? comercio.id,
        nombreComercial: comercio.nombreComercial ?? comercio.nombre_comercial ?? '',
        razonSocial: comercio.razonSocial ?? comercio.razon_social ?? '',
        tipoComercio: comercio.tipoComercio ?? comercio.tipo_comercio ?? '',
        direccion: comercio.direccion ?? '',
        colonia: comercio.colonia ?? '',
    };
}

export async function obtenerOrganizaciones() {
    const respuesta = await api.get('/api/organizaciones');
    const lista = Array.isArray(respuesta) ? respuesta : respuesta?.data;
    if (!Array.isArray(lista)) {
        throw new Error('El servidor devolvió una lista de organizaciones inválida.');
    }
    return lista.map(normalizarOrganizacion);
}

export async function obtenerOrganizacionesPendientes() {
    const respuesta = await api.get('/api/organizaciones/pendientes');
    const lista = obtenerLista(respuesta, ['organizaciones', 'organizations', 'items']);
    if (!lista) {
        throw new Error('El servidor devolvió una lista de organizaciones pendientes inválida.');
    }
    return lista.map(normalizarOrganizacion);
}

export async function actualizarEstadoOrganizacion(id, estado) {
    if (!['activo', 'rechazado'].includes(estado)) {
        throw new Error('Selecciona un estado válido para la organización.');
    }
    const respuesta = await api.put(
        `/api/organizaciones/${encodeURIComponent(id)}/estado`,
        { estado },
    );
    const organizacion = respuesta?.organizacion ?? respuesta?.data ?? respuesta;
    return organizacion && typeof organizacion === 'object'
        ? normalizarOrganizacion(organizacion)
        : organizacion;
}

export async function obtenerOrganizacionMia() {
    const respuesta = await api.get('/api/organizaciones/mia');
    const organizacion = respuesta?.organizacion ?? respuesta?.data ?? respuesta;
    if (!organizacion || typeof organizacion !== 'object') {
        throw new Error('El servidor devolvió un perfil de organización inválido.');
    }
    return normalizarOrganizacion(organizacion);
}

export async function crearOrganizacion(datos, token) {
    return normalizarOrganizacion(await api.post('/api/organizaciones', datos, token));
}

export async function actualizarOrganizacionMia(datos) {
    return normalizarOrganizacion(await api.put('/api/organizaciones/mia', datos));
}

export async function obtenerBeneficiarioMio() {
    const respuesta = await api.get('/api/beneficiarios/mia');
    const perfil = respuesta?.beneficiario ?? respuesta?.data ?? respuesta;
    if (!perfil || typeof perfil !== 'object') {
        throw new Error('El servidor devolvió un perfil de beneficiario inválido.');
    }
    return normalizarBeneficiario(perfil);
}

export async function crearBeneficiarioMio(datos) {
    const respuesta = await api.post('/api/beneficiarios', datos);
    const perfil = respuesta?.beneficiario ?? respuesta?.data ?? respuesta;
    return normalizarBeneficiario(perfil);
}

export async function actualizarBeneficiarioMio(datos) {
    const respuesta = await api.put('/api/beneficiarios/mia', datos);
    const perfil = respuesta?.beneficiario ?? respuesta?.data ?? respuesta;
    return normalizarBeneficiario(perfil);
}

export async function obtenerComercioMio() {
    const respuesta = await api.get('/api/commerces/mine');
    const perfil = respuesta?.comercio ?? respuesta?.data ?? respuesta;
    if (!perfil || typeof perfil !== 'object') {
        throw new Error('El servidor devolvió un perfil de comercio inválido.');
    }
    return normalizarComercio(perfil);
}

export async function crearComercioMio(datos) {
    const respuesta = await api.post('/api/commerces', datos);
    const perfil = respuesta?.comercio ?? respuesta?.data ?? respuesta;
    return normalizarComercio(perfil);
}

export async function actualizarComercioMio(datos) {
    const respuesta = await api.put('/api/commerces/mine', datos);
    const perfil = respuesta?.comercio ?? respuesta?.data ?? respuesta;
    return normalizarComercio(perfil);
}

function normalizarInventarioApi(inventario, alimentos = []) {
    const alimento = inventario.food ?? inventario.alimento ?? null;
    const idAlimento = inventario.idAlimento ?? inventario.id_alimento
        ?? alimento?.idAlimento ?? alimento?.id_alimento ?? alimento?.id;
    const alimentoCatalogo = alimentos.find(item => Number(item.id_alimento) === Number(idAlimento));
    return {
        ...inventario,
        id_inventario: inventario.idInventario ?? inventario.id_inventario ?? inventario.id,
        id_alimento: idAlimento,
        nombre_alimento: inventario.nombreAlimento ?? inventario.nombre_alimento
            ?? alimento?.nombreAlimento ?? alimento?.nombre_alimento ?? alimentoCatalogo?.nombre_alimento ?? 'Alimento',
        unidad_medida: inventario.unidadMedida ?? inventario.unidad_medida
            ?? alimento?.unidadMedida ?? alimento?.unidad_medida ?? alimentoCatalogo?.unidad_medida ?? 'unidad',
        cantidad_disponible: Number(inventario.cantidadDisponible ?? inventario.cantidad_disponible ?? inventario.quantity ?? 0),
        estado: String(inventario.estado ?? inventario.status ?? 'disponible').toLocaleLowerCase('es-MX'),
    };
}

function normalizarLoteApi(lote) {
    const inventario = lote.inventory ?? lote.inventario ?? null;
    const alimento = lote.food ?? lote.alimento ?? inventario?.food ?? inventario?.alimento ?? null;
    return {
        ...lote,
        id_lote: lote.idLote ?? lote.id_lote ?? lote.id,
        id_inventario: lote.idInventario ?? lote.id_inventario
            ?? inventario?.idInventario ?? inventario?.id_inventario ?? inventario?.id,
        id_alimento: lote.idAlimento ?? lote.id_alimento
            ?? inventario?.idAlimento ?? inventario?.id_alimento
            ?? alimento?.idAlimento ?? alimento?.id_alimento ?? alimento?.id,
        nombre_alimento: lote.nombreAlimento ?? lote.nombre_alimento
            ?? alimento?.nombreAlimento ?? alimento?.nombre_alimento ?? alimento?.nombre ?? 'Alimento',
        numero_lote: lote.numeroLote ?? lote.numero_lote ?? '',
        cantidad_inicial: Number(lote.cantidadInicial ?? lote.cantidad_inicial ?? 0),
        cantidad_actual: Number(lote.cantidadActual ?? lote.cantidad_actual ?? 0),
        fecha_recepcion: lote.fechaRecepcion ?? lote.fecha_recepcion ?? '',
        fecha_caducidad: lote.fechaCaducidad ?? lote.fecha_caducidad ?? '',
        fecha_consumo_pref: lote.fechaConsumoPref ?? lote.fecha_consumo_pref ?? lote.fecha_consumo_preferente ?? '',
    };
}

export async function obtenerMiInventario() {
    const [respuestaInventarios, respuestaLotes, alimentos] = await Promise.all([
        api.get('/api/inventories/mine'),
        api.get('/api/lots/mine'),
        obtenerAlimentos(),
    ]);
    const inventarios = obtenerLista(respuestaInventarios, ['inventories', 'inventarios', 'items']);
    const lotes = obtenerLista(respuestaLotes, ['lots', 'lotes', 'items']);
    if (!inventarios || !lotes) {
        throw new Error('El servidor devolvió datos de inventario inválidos.');
    }
    return {
        inventarios: inventarios.map(inventario => normalizarInventarioApi(inventario, alimentos)),
        lotes: lotes.map(normalizarLoteApi),
        alimentos,
    };
}

export async function crearInventarioPropio(idAlimento) {
    const respuesta = await api.post('/api/inventories', {
        idAlimento: Number(idAlimento),
        estado: 'disponible',
    });
    const inventario = respuesta?.inventory ?? respuesta?.inventario ?? respuesta?.data ?? respuesta;
    const alimentos = await obtenerAlimentos();
    return normalizarInventarioApi(inventario, alimentos);
}

export async function crearLotePropio(datos) {
    const payload = {
        idInventario: Number(datos.id_inventario),
        numeroLote: String(datos.numero_lote ?? '').trim() || undefined,
        cantidadInicial: Number(datos.cantidad_inicial),
        cantidadActual: datos.cantidad_actual === '' || datos.cantidad_actual === undefined
            ? Number(datos.cantidad_inicial)
            : Number(datos.cantidad_actual),
        fechaRecepcion: datos.fecha_recepcion || undefined,
        fechaCaducidad: datos.fecha_caducidad || undefined,
        fechaConsumoPref: datos.fecha_consumo_pref || undefined,
    };
    const respuesta = await api.post('/api/lots', payload);
    return normalizarLoteApi(respuesta?.lot ?? respuesta?.lote ?? respuesta?.data ?? respuesta);
}

export async function actualizarLotePropio(idLote, datos) {
    const respuesta = await api.put(`/api/lots/${encodeURIComponent(idLote)}`, {
        idInventario: Number(datos.id_inventario),
        numeroLote: String(datos.numero_lote ?? '').trim() || undefined,
        cantidadInicial: Number(datos.cantidad_inicial),
        cantidadActual: datos.cantidad_actual === '' || datos.cantidad_actual === undefined
            ? Number(datos.cantidad_inicial)
            : Number(datos.cantidad_actual),
        fechaRecepcion: datos.fecha_recepcion || undefined,
        fechaCaducidad: datos.fecha_caducidad || undefined,
        fechaConsumoPref: datos.fecha_consumo_pref || undefined,
    });
    return normalizarLoteApi(respuesta?.lot ?? respuesta?.lote ?? respuesta?.data ?? respuesta);
}

export async function obtenerDonaciones() {
    const rol = String(obtenerUsuario()?.role ?? obtenerUsuario()?.rol ?? '').toLocaleLowerCase('es-MX');
    const [respuesta, catalogoAlimentos] = await Promise.all([
        api.get(rol === 'comercio' ? '/api/donations/mine' : '/api/donations'),
        obtenerAlimentos(),
    ]);
    const lista = obtenerLista(respuesta, ['donations', 'donaciones']);
    if (!lista) throw new Error('El servidor devolvió una lista de donaciones inválida.');
    return Promise.all(lista.map(donacion => cargarDonacionCompleta(donacion, catalogoAlimentos)));
}

export async function obtenerReclamosDonacion(idDonacion) {
    const respuesta = await api.get(`/api/donations/${encodeURIComponent(idDonacion)}/claims`);
    const lista = obtenerLista(respuesta, ['claims', 'reclamos', 'items']);
    if (!lista) throw new Error('El servidor devolvió una lista de reclamos inválida.');
    return lista;
}

export async function aceptarSiguienteReclamoDonacion(idDonacion) {
    return api.post(`/api/donations/${encodeURIComponent(idDonacion)}/claims/accept-next`, undefined);
}

export async function obtenerMisReclamosDonaciones() {
    const respuesta = await api.get('/api/donations/claims/mine');
    const lista = obtenerLista(respuesta, ['claims', 'reclamos', 'items']);
    if (!lista) throw new Error('El servidor devolvió una lista de reclamos inválida.');
    return lista.map(reclamo => {
        const donacion = reclamo.donation ?? reclamo.donacion ?? null;
        return {
            ...reclamo,
            id_donacion: reclamo.idDonacion ?? reclamo.id_donacion
                ?? reclamo.donationId ?? reclamo.donation_id
                ?? donacion?.idDonacion ?? donacion?.id_donacion ?? donacion?.id,
            estado_reclamo: String(reclamo.estadoReclamo ?? reclamo.estado_reclamo
                ?? reclamo.claimStatus ?? reclamo.claim_status ?? reclamo.estado ?? reclamo.status ?? '')
                .toLocaleLowerCase('es-MX'),
            fecha_reclamo: reclamo.fechaReclamo ?? reclamo.fecha_reclamo ?? reclamo.createdAt ?? '',
            donacion: donacion ? normalizarDonacionApi(donacion, donacion.detalles ?? donacion.details ?? []) : null,
        };
    });
}

export async function obtenerDonacionesRecibidas() {
    const [respuesta, catalogoAlimentos] = await Promise.all([
        api.get('/api/donations/received'),
        obtenerAlimentos(),
    ]);
    const lista = obtenerLista(respuesta, ['donations', 'donaciones', 'received', 'recibidas', 'items']);
    if (!lista) throw new Error('El servidor devolvió una lista de donaciones asignadas inválida.');
    return Promise.all(lista.map(donacion => cargarDonacionCompleta(
        donacion.donation ?? donacion.donacion ?? donacion,
        catalogoAlimentos,
    )));
}

export async function confirmarRecepcionDonacion(idDonacion) {
    return api.put(`/api/donations/${encodeURIComponent(idDonacion)}/receive`, undefined);
}

function normalizarDetalleDonacionApi(detalle, catalogoAlimentos = []) {
    const idAlimento = detalle.idAlimento ?? detalle.id_alimento ?? detalle.food?.idAlimento ?? detalle.alimento?.id_alimento;
    const alimento = detalle.food ?? detalle.alimento
        ?? catalogoAlimentos.find(item => Number(item.id_alimento) === Number(idAlimento));
    const unidad = detalle.unit ?? detalle.unidad ?? alimento?.unidad;
    return {
        ...detalle,
        id_donacion: detalle.idDonacion ?? detalle.id_donacion,
        id_alimento: idAlimento,
        nombre_alimento: detalle.nombreAlimento ?? detalle.nombre_alimento ?? detalle.foodName
            ?? alimento?.nombreAlimento ?? alimento?.nombre_alimento ?? alimento?.nombre ?? '',
        cantidad: detalle.cantidad ?? detalle.quantity ?? 0,
        fecha_caducidad: detalle.fechaCaducidad ?? detalle.fecha_caducidad ?? null,
        fecha_consumo_preferente: detalle.fechaConsumoPref ?? detalle.fechaConsumoPreferente
            ?? detalle.fecha_consumo_preferente ?? null,
        unidad_medida: detalle.unidadMedida ?? detalle.unidad_medida
            ?? unidad?.nombreUnidad ?? unidad?.nombre_unidad ?? alimento?.unidad_medida ?? '',
        abreviatura: detalle.abreviatura ?? detalle.unitAbbreviation
            ?? unidad?.abreviatura ?? unidad?.simbolo ?? alimento?.unidad_abreviatura ?? alimento?.unidad_medida ?? '',
    };
}

function normalizarDonacionApi(donacion, detalles = [], catalogoAlimentos = []) {
    const comercioApi = donacion.comercio ?? donacion.commerce ?? {
        idComercio: donacion.idComercio ?? donacion.id_comercio,
        nombreComercial: donacion.nombreComercial ?? donacion.nombre_comercial,
        tipoComercio: donacion.tipoComercio ?? donacion.tipo_comercio,
        direccion: donacion.direccionComercio ?? '',
        colonia: donacion.coloniaComercio ?? '',
    };
    const organizacion = donacion.organizacion ?? donacion.organization ?? null;
    return {
        ...donacion,
        id_donacion: donacion.idDonacion ?? donacion.id_donacion ?? donacion.id,
        id_comercio: donacion.idComercio ?? donacion.id_comercio ?? comercioApi.idComercio ?? comercioApi.id_comercio,
        id_organizacion: donacion.idOrganizacion ?? donacion.id_organizacion ?? organizacion?.idOrganizacion ?? null,
        fecha_donacion: donacion.fechaDonacion ?? donacion.fecha_donacion ?? donacion.createdAt ?? '',
        cantidad_total: donacion.cantidadTotal ?? donacion.cantidad_total ?? donacion.total ?? 0,
        estado: String(donacion.estado ?? '').toLocaleLowerCase('es-MX'),
        observaciones: donacion.observaciones ?? '',
        nombre_comercial: comercioApi.nombreComercial ?? comercioApi.nombre_comercial ?? donacion.nombreComercial ?? '',
        nombre_organizacion: organizacion?.nombreOrganizacion ?? organizacion?.nombre_organizacion
            ?? donacion.nombreOrganizacion ?? null,
        comercio: {
            ...normalizarComercio(comercioApi),
            nombre_comercial: comercioApi.nombreComercial ?? comercioApi.nombre_comercial ?? '',
            tipo_comercio: comercioApi.tipoComercio ?? comercioApi.tipo_comercio ?? '',
        },
        detalles: detalles.map(detalle => normalizarDetalleDonacionApi(detalle, catalogoAlimentos)),
    };
}

    async function cargarDonacionCompleta(donacion, catalogoAlimentos) {
    const id = donacion.idDonacion ?? donacion.id_donacion ?? donacion.id;
    let detalles = donacion.detalles ?? donacion.details ?? [];
    if (!Array.isArray(detalles) || detalles.length === 0) {
        const respuesta = await api.get(`/api/donations/${encodeURIComponent(id)}/details`);
        detalles = obtenerLista(respuesta, ['details', 'detalles', 'foods']) ?? [];
    }
    return normalizarDonacionApi(donacion, detalles, catalogoAlimentos);
}

function normalizarUnidad(texto) {
    return String(texto ?? "")
        .trim()
        .toLocaleLowerCase("es-MX")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function obtenerUnidadAlimento(alimento) {
    const id_unidad = Number(alimento?.id_unidad)
        || unidades_medida.find(unidad =>
            normalizarUnidad(unidad.nombre_unidad) === normalizarUnidad(alimento?.unidad_medida)
            || normalizarUnidad(unidad.abreviatura) === normalizarUnidad(alimento?.unidad_medida)
        )?.id_unidad;
    return unidades_medida.find(unidad => unidad.id_unidad === id_unidad) ?? null;
}

function resolverDetalleDonacion(detalle) {
    const alimento = alimentos.find(item => item.id_alimento === Number(detalle.id_alimento));
    const unidad = obtenerUnidadAlimento(alimento);
    const categoria = categorias.find(item => item.id_categoria === Number(alimento?.id_categoria));
    return {
        ...detalle,
        id_unidad: unidad?.id_unidad ?? alimento?.id_unidad ?? null,
        nombre_alimento: alimento?.nombre_alimento ?? "Alimento no disponible",
        nombre_categoria: categoria?.nombre_categoria ?? "Sin categoría",
        abreviatura: unidad?.abreviatura ?? "unidad",
        unidad_medida: unidad?.abreviatura ?? alimento?.unidad_medida ?? "Unidad"
    };
}

function resolverComercioDonacion(id_comercio) {
    const comercio = comercios.find(item => item.id_comercio === Number(id_comercio));
    return comercio
        ? {
            id_comercio: comercio.id_comercio,
            nombre_comercial: comercio.nombre_comercial,
            razon_social: comercio.razon_social ?? "",
            tipo_comercio: comercio.tipo_comercio ?? "",
            telefono: comercio.telefono ?? "",
            correo: comercio.correo ?? "",
            direccion: comercio.direccion ?? "",
            colonia: comercio.colonia ?? ""
        }
        : null;
}

function resolverDonacion(donacion) {
    if (!donacion) return null;
    return {
        ...donacion,
        comercio: resolverComercioDonacion(donacion.id_comercio),
        detalles: detallesDonaciones
            .filter(detalle => Number(detalle.id_donacion) === Number(donacion.id_donacion))
            .map(resolverDetalleDonacion)
    };
}

export async function obtenerDonacionesDisponibles() {
    const [respuesta, catalogoAlimentos] = await Promise.all([
        api.get('/api/donations?estado=disponible'),
        obtenerAlimentos(),
    ]);
    const lista = obtenerLista(respuesta, ['donations', 'donaciones']);
    if (!lista) throw new Error('El servidor devolvió una lista de donaciones inválida.');
    return Promise.all(lista.map(donacion => cargarDonacionCompleta(donacion, catalogoAlimentos)));
}

export async function obtenerDonacion(id_donacion) {
    try {
        const [respuesta, catalogoAlimentos] = await Promise.all([
            api.get(`/api/donations/${encodeURIComponent(id_donacion)}`),
            obtenerAlimentos(),
        ]);
        const donacion = respuesta?.donation ?? respuesta?.donacion ?? respuesta?.data ?? respuesta;
        return cargarDonacionCompleta(donacion, catalogoAlimentos);
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
    }
}

function validarFechaDetalle(fecha, etiqueta, hoy) {
    if (!fecha) return null;
    const valor = String(fecha).trim();
    const [anio, mes, dia] = valor.split("-").map(Number);
    const fechaParsed = new Date(Date.UTC(anio, mes - 1, dia));
    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(valor)
        || Number.isNaN(fechaParsed.getTime())
        || fechaParsed.getUTCFullYear() !== anio
        || fechaParsed.getUTCMonth() !== mes - 1
        || fechaParsed.getUTCDate() !== dia
    ) {
        throw new Error(`La fecha de ${etiqueta} no es válida.`);
    }
    if (valor < hoy) {
        throw new Error(`La fecha de ${etiqueta} no puede ser anterior a hoy.`);
    }
    return valor;
}

function obtenerFechaLocal() {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, "0");
    const dia = String(hoy.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

export async function reclamarDonacion(id_donacion, id_organizacion) {
    return api.post(`/api/donations/${encodeURIComponent(id_donacion)}/claims`, {});
}

export async function crearDonacion(datos) {
    if (!datos || typeof datos !== "object") {
        throw new Error("Los datos de la donación no son válidos.");
    }
    if (!Array.isArray(datos.detalles) || datos.detalles.length === 0) {
        throw new Error("Agrega al menos un alimento a la donación.");
    }

    const idsAlimentos = new Set();
    const hoy = obtenerFechaLocal();
    const detallesValidados = datos.detalles.map(detalle => {
        const id_alimento = Number(detalle.id_alimento);
        const cantidad = Number(detalle.cantidad);
        if (!Number.isInteger(id_alimento) || id_alimento <= 0) throw new Error('Selecciona un alimento válido.');
        if (idsAlimentos.has(id_alimento)) {
            throw new Error("No repitas el mismo alimento; ajusta su cantidad en una sola línea.");
        }
        if (!Number.isFinite(cantidad) || cantidad <= 0) {
            throw new Error("La cantidad de cada alimento debe ser mayor que cero.");
        }
        const fecha_caducidad = validarFechaDetalle(detalle.fecha_caducidad, "caducidad", hoy);
        const fecha_consumo_preferente = validarFechaDetalle(
            detalle.fecha_consumo_preferente,
            "consumo preferente",
            hoy,
        );
        if (!fecha_caducidad && !fecha_consumo_preferente) {
            throw new Error("Indica la fecha de caducidad o la de consumo preferente para cada alimento.");
        }
        idsAlimentos.add(id_alimento);
        return {
            idAlimento: id_alimento,
            cantidad,
            fechaCaducidad: fecha_caducidad,
            fechaConsumoPref: fecha_consumo_preferente,
        };
    });
    const respuesta = await api.post('/api/donations', {
        observaciones: String(datos.observaciones ?? '').trim(),
        detalles: detallesValidados,
    });
    const creada = respuesta?.donation ?? respuesta?.donacion ?? respuesta?.data ?? respuesta;
    const id = creada?.idDonacion ?? creada?.id_donacion ?? creada?.id;
    const catalogoAlimentos = await obtenerAlimentos();
    return id
        ? cargarDonacionCompleta(creada, catalogoAlimentos)
        : normalizarDonacionApi(creada, detallesValidados, catalogoAlimentos);
}

export async function crearAlimento(datos) {
    const [categoriasApi, unidadesApi] = await Promise.all([obtenerCategorias(), obtenerUnidades()]);
    const payload = normalizarDatosAlimento(datos, categoriasApi, unidadesApi);
    const respuesta = await api.post('/api/foods', payload);
    const alimento = respuesta?.food ?? respuesta?.alimento ?? respuesta?.data ?? respuesta;
    return normalizarAlimento(alimento, unidadesApi);
}

export async function actualizarAlimento(id, datos) {
    const [categoriasApi, unidadesApi] = await Promise.all([obtenerCategorias(), obtenerUnidades()]);
    const payload = normalizarDatosAlimento(datos, categoriasApi, unidadesApi);
    const respuesta = await api.put(`/api/foods/${encodeURIComponent(id)}`, payload);
    const alimento = respuesta?.food ?? respuesta?.alimento ?? respuesta?.data ?? respuesta;
    return normalizarAlimento(alimento, unidadesApi);
}

const claveBienestarBeneficiario = 'nutricom.bienestar-beneficiario';
const preferenciasIniciales = [
    { id: 1, nombre: 'Vegetariana', descripcion: 'Evitar carnes rojas', aplica_a: 'Dos integrantes' },
    { id: 2, nombre: 'Baja en sodio', descripcion: 'Preferir alimentos sin sal añadida', aplica_a: 'Adulto mayor' },
    { id: 3, nombre: 'Sin azúcar añadida', descripcion: 'Evitar bebidas azucaradas', aplica_a: 'Toda la familia' },
];
const alergiasDisponibles = [
    { id: 1, nombre: 'Cacahuate' },
    { id: 2, nombre: 'Lactosa' },
    { id: 3, nombre: 'Gluten' },
    { id: 4, nombre: 'Huevo' },
    { id: 5, nombre: 'Mariscos' },
    { id: 6, nombre: 'Soya' },
    { id: 7, nombre: 'Frutos secos' },
];
const alergiasIniciales = [1];

function cargarBienestarBeneficiario() {
    const inicial = {
        preferencias: preferenciasIniciales.map(preferencia => ({ ...preferencia })),
        alergias: [...alergiasIniciales],
    };
    if (typeof localStorage === 'undefined') return inicial;

    const guardado = localStorage.getItem(claveBienestarBeneficiario);
    if (guardado === null) {
        localStorage.setItem(claveBienestarBeneficiario, JSON.stringify(inicial));
        return inicial;
    }

    const datos = JSON.parse(guardado);
    if (!datos || !Array.isArray(datos.preferencias) || !Array.isArray(datos.alergias)) {
        throw new Error('Las preferencias y alergias guardadas localmente tienen un formato inválido.');
    }
    return {
        preferencias: datos.preferencias,
        alergias: datos.alergias.map(Number).filter(Number.isInteger),
    };
}

function guardarBienestarBeneficiario(datos) {
    if (typeof localStorage !== 'undefined') {
        localStorage.setItem(claveBienestarBeneficiario, JSON.stringify(datos));
    }
}

export async function obtenerPreferenciasBeneficiario() {
    const [catalogos, respuesta] = await Promise.all([
        obtenerCatalogosBeneficiario(),
        api.get('/api/beneficiarios/mia/preferencias'),
    ]);
    const lista = obtenerLista(respuesta, ['preferencias', 'preferences']) ?? [];
    return lista.map(preferencia => {
        const idTipoPreferencia = Number(preferencia.idTipoPreferencia ?? preferencia.id_tipo_preferencia ?? preferencia.id);
        const tipo = catalogos.tiposPreferencia.find(item => Number(item.id) === idTipoPreferencia);
        const observaciones = preferencia.observaciones ?? '';
        return {
            ...preferencia,
            id: preferencia.id ?? idTipoPreferencia,
            idTipoPreferencia,
            nombre: tipo?.nombre ?? preferencia.nombre ?? preferencia.descripcion ?? 'Preferencia',
            descripcion: preferencia.descripcion ?? tipo?.descripcion ?? '',
            observaciones,
            aplica_a: observaciones,
        };
    });
}

export async function agregarPreferenciaBeneficiario(datos) {
    const idTipoPreferencia = Number(datos?.idTipoPreferencia);
    const catalogos = await obtenerCatalogosBeneficiario();
    const tipo = catalogos.tiposPreferencia.find(item => Number(item.id) === idTipoPreferencia);
    if (!tipo) throw new Error('Selecciona una preferencia del catálogo.');
    const actuales = await obtenerPreferenciasBeneficiario();
    if (actuales.some(item => Number(item.idTipoPreferencia) === idTipoPreferencia)) {
        throw new Error('Esta preferencia ya está registrada.');
    }
    const nueva = {
        idTipoPreferencia,
        descripcion: String(datos?.descripcion ?? tipo.descripcion ?? '').trim(),
        observaciones: String(datos?.observaciones ?? '').trim(),
    };
    await api.put('/api/beneficiarios/mia/preferencias', {
        preferencias: [...actuales.map(({ idTipoPreferencia: idTipo, descripcion: detalle, observaciones }) => ({
            idTipoPreferencia: idTipo,
            descripcion: detalle,
            observaciones,
        })), nueva],
    });
    return {
        ...nueva,
        id: idTipoPreferencia,
        nombre: tipo.nombre,
        aplica_a: nueva.observaciones,
    };
}

export async function eliminarPreferenciaBeneficiario(id) {
    const actuales = await obtenerPreferenciasBeneficiario();
    const preferencias = actuales.filter(preferencia => Number(preferencia.id) !== Number(id));
    if (preferencias.length === actuales.length) throw new Error(`No se encontró la preferencia con ID ${id}.`);
    await api.put('/api/beneficiarios/mia/preferencias', {
        preferencias: preferencias.map(({ idTipoPreferencia, descripcion, observaciones }) => ({
            idTipoPreferencia,
            descripcion,
            observaciones,
        })),
    });
}

export async function obtenerCatalogosBeneficiario() {
    const respuesta = await api.get('/api/beneficiarios/catalogos');
    const datos = respuesta?.data ?? respuesta;
    const tiposPreferencia = obtenerLista(datos, ['tiposPreferencia', 'tipos_preferencia']) ?? [];
    const alergias = obtenerLista(datos, ['alergias']) ?? [];
    return {
        tiposPreferencia: tiposPreferencia.map(tipo => {
            const id = tipo.idTipoPreferencia ?? tipo.id_tipo_preferencia ?? tipo.id;
            const nombre = tipo.nombreTipoPreferencia ?? tipo.nombre_tipo_preferencia ?? tipo.nombre ?? tipo.descripcion ?? '';
            return { ...tipo, id, nombre: String(nombre).trim(), descripcion: tipo.descripcion ?? '' };
        }).filter(tipo => Number.isInteger(Number(tipo.id)) && Number(tipo.id) > 0 && tipo.nombre),
        alergias: alergias.map(alergia => {
            const id = alergia.idAlergia ?? alergia.id_alergia ?? alergia.id;
            const nombre = alergia.nombreAlergia ?? alergia.nombre_alergia ?? alergia.nombre ?? alergia.descripcion ?? '';
            return { ...alergia, id, nombre: String(nombre).trim() };
        }).filter(alergia => Number.isInteger(Number(alergia.id)) && Number(alergia.id) > 0 && alergia.nombre),
    };
}

export async function obtenerAlergiasBeneficiario() {
    const [catalogos, respuesta] = await Promise.all([
        obtenerCatalogosBeneficiario(),
        api.get('/api/beneficiarios/mia/alergias'),
    ]);
    const lista = obtenerLista(respuesta, ['alergias', 'allergies']) ?? [];
    const declaradas = new Set(lista.map(alergia => Number(
        typeof alergia === 'object' ? alergia.idAlergia ?? alergia.id_alergia ?? alergia.id : alergia,
    )));
    return catalogos.alergias.map(alergia => ({ ...alergia, declarada: declaradas.has(Number(alergia.id)) }));
}

export async function actualizarAlergiaBeneficiario(id, declarada) {
    const catalogos = await obtenerCatalogosBeneficiario();
    if (!catalogos.alergias.some(alergia => Number(alergia.id) === Number(id))) {
        throw new Error(`No se encontró la alergia con ID ${id}.`);
    }
    if (typeof declarada !== 'boolean') throw new Error('Indica si la alergia debe declararse o quitarse.');
    const actuales = await obtenerAlergiasBeneficiario();
    const ids = new Set(actuales.filter(alergia => alergia.declarada).map(alergia => Number(alergia.id)));
    if (declarada) ids.add(Number(id));
    else ids.delete(Number(id));
    await api.put('/api/beneficiarios/mia/alergias', { alergias: [...ids] });
}

export async function registrarCuenta(datos) {
    const tiposValidos = ['beneficiario', 'comercio', 'organizacion'];
    const tipoCuenta = String(datos?.tipoCuenta ?? '').trim();
    const nombre = String(datos?.nombre ?? '').trim();
    const apellido = String(datos?.apellido ?? '').trim();
    const correo = String(datos?.correo ?? '').trim().toLocaleLowerCase('es-MX');
    const contraseña = String(datos?.contraseña ?? '');
    const aceptaPrivacidad = datos?.aceptaPrivacidad === 'on' || datos?.aceptaPrivacidad === true;
    const direccion = String(datos?.direccion ?? '').trim();

    if (!tiposValidos.includes(tipoCuenta)) throw new Error('Selecciona un tipo de cuenta válido.');
    if (!nombre || !apellido || !correo) {
        throw new Error('Completa todos los campos obligatorios.');
    }
    if (contraseña.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
    if (!aceptaPrivacidad) throw new Error('Acepta el aviso de privacidad y los términos de uso.');

    const nombreCompleto = `${nombre} ${apellido}`.trim();
    const cuenta = {
        name: nombreCompleto,
        email: correo,
        password: contraseña,
        role: tipoCuenta,
    };

    if (tipoCuenta === 'beneficiario') {
        const numeroIntegrantes = Number(datos?.integrantes);
        if (!Number.isInteger(numeroIntegrantes) || numeroIntegrantes < 1) {
            throw new Error('El número de integrantes debe ser un entero positivo.');
        }
        cuenta.beneficiario = {
            nombre,
            apellido,
            numeroIntegrantes,
            correo,
        };
        const telefono = String(datos?.telefono ?? '').trim();
        const colonia = String(datos?.colonia ?? '').trim();
        const calle = String(datos?.calle ?? '').trim();
        const numero = String(datos?.numero ?? '').trim();
        if (telefono) cuenta.beneficiario.telefono = telefono;
        if (colonia) cuenta.beneficiario.colonia = colonia;
        if (calle) cuenta.beneficiario.calle = calle;
        if (numero) cuenta.beneficiario.numero = numero;
    } else if (tipoCuenta === 'comercio') {
        const nombreComercial = String(datos?.nombreComercial ?? '').trim();
        if (!nombreComercial) throw new Error('El nombre del comercio es obligatorio.');
        cuenta.comercio = { nombreComercial };
        const tipoComercio = String(datos?.tipoComercio ?? '').trim();
        const colonia = String(datos?.colonia ?? '').trim();
        if (tipoComercio) cuenta.comercio.tipoComercio = tipoComercio;
        if (direccion) cuenta.comercio.direccion = direccion;
        if (colonia) cuenta.comercio.colonia = colonia;
    } else {
        const nombreOrganizacion = String(datos?.nombreOrganizacion ?? '').trim();
        const tipoOrganizacion = String(datos?.tipoOrganizacion ?? '').trim();
        if (!nombreOrganizacion) throw new Error('El nombre de la organización es obligatorio.');
        cuenta.organizacion = {
            nombreOrganizacion,
            responsable: nombreCompleto,
        };
        if (tipoOrganizacion) cuenta.organizacion.tipoOrganizacion = tipoOrganizacion;
        if (direccion) cuenta.organizacion.direccion = direccion;
    }

    const respuesta = await api.post('/api/auth/registro', cuenta, null);
    return respuesta?.user ?? respuesta?.data?.user ?? respuesta;
}

const claveSolicitudesGuardadas = 'nutricom.solicitudes';
const claveEntregasGuardadas = 'nutricom.entregas';
const entregasIniciales = [
    {
        id_entrega: 1,
        id_solicitud: 98,
        id_organizacion: 1,
        fecha_entrega: '2025-05-14',
        responsable: 'María López',
        estado: 'Entregada',
        observaciones: 'Apoyo entregado a la persona beneficiaria.',
    },
];
const solicitudesIniciales = [
    {
        id_solicitud: 184,
        id_beneficiario: 1,
        folio: 'SOL-0184',
        fecha_solicitud: '2025-06-16',
        motivo: 'Apoyo alimentario para mi familia.',
        numero_integrantes: 4,
        prioridad: 'Alta',
        estado: 'Pendiente',
        alimentos: [
            { id_alimento: 2, nombre_alimento: 'Jitomate saladette', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 3, nombre_alimento: 'Arroz blanco', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 4, nombre_alimento: 'Frijol negro', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 1, nombre_alimento: 'Manzana gala', cantidad: 1, unidad_medida: 'Pieza' },
        ],
    },
    {
        id_solicitud: 139,
        id_beneficiario: 2,
        folio: 'SOL-0139',
        fecha_solicitud: '2025-06-02',
        motivo: 'Solicitud de despensa familiar.',
        numero_integrantes: 5,
        prioridad: 'Media',
        estado: 'Aprobada',
        alimentos: [
            { id_alimento: 3, nombre_alimento: 'Arroz blanco', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 4, nombre_alimento: 'Frijol negro', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 5, nombre_alimento: 'Leche entera', cantidad: 1, unidad_medida: 'Litro' },
            { id_alimento: 1, nombre_alimento: 'Manzana gala', cantidad: 1, unidad_medida: 'Pieza' },
            { id_alimento: 6, nombre_alimento: 'Plátano', cantidad: 1, unidad_medida: 'Pieza' },
            { id_alimento: 7, nombre_alimento: 'Zanahoria', cantidad: 1, unidad_medida: 'Kilogramo' },
        ],
    },
    {
        id_solicitud: 98,
        id_beneficiario: 3,
        folio: 'SOL-0098',
        fecha_solicitud: '2025-05-12',
        motivo: 'Apoyo para completar la despensa.',
        numero_integrantes: 3,
        prioridad: 'Baja',
        estado: 'Entregada',
        alimentos: [
            { id_alimento: 3, nombre_alimento: 'Arroz blanco', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 4, nombre_alimento: 'Frijol negro', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 5, nombre_alimento: 'Leche entera', cantidad: 1, unidad_medida: 'Litro' },
        ],
    },
    {
        id_solicitud: 72,
        id_beneficiario: 4,
        folio: 'SOL-0072',
        fecha_solicitud: '2025-04-28',
        motivo: 'Solicitud de apoyo alimentario.',
        numero_integrantes: 4,
        prioridad: 'Media',
        estado: 'Rechazada',
        alimentos: [
            { id_alimento: 2, nombre_alimento: 'Jitomate saladette', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 3, nombre_alimento: 'Arroz blanco', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 4, nombre_alimento: 'Frijol negro', cantidad: 1, unidad_medida: 'Kilogramo' },
            { id_alimento: 5, nombre_alimento: 'Leche entera', cantidad: 1, unidad_medida: 'Litro' },
            { id_alimento: 1, nombre_alimento: 'Manzana gala', cantidad: 1, unidad_medida: 'Pieza' },
        ],
    },
];

let solicitudesColaMemoria = solicitudesIniciales.map(solicitud => ({
    ...solicitud,
    alimentos: solicitud.alimentos.map(alimento => ({ ...alimento })),
}));
let entregasColaMemoria = entregasIniciales.map(entrega => ({ ...entrega }));

function copiarSolicitud(solicitud) {
    return {
        ...solicitud,
        alimentos: Array.isArray(solicitud.alimentos)
            ? solicitud.alimentos.map(alimento => ({ ...alimento }))
            : [],
    };
}

function obtenerSolicitudesGuardadas() {
    if (typeof localStorage === 'undefined') {
        return solicitudesColaMemoria.map(copiarSolicitud);
    }

    const guardadas = localStorage.getItem(claveSolicitudesGuardadas);
    if (guardadas === null) {
        const iniciales = solicitudesIniciales.map(copiarSolicitud);
        localStorage.setItem(claveSolicitudesGuardadas, JSON.stringify(iniciales));
        solicitudesColaMemoria = iniciales;
        return iniciales.map(copiarSolicitud);
    }

    const parseadas = JSON.parse(guardadas);
    if (!Array.isArray(parseadas)) {
        throw new Error('Las solicitudes guardadas localmente tienen un formato inválido.');
    }
    return parseadas.map(copiarSolicitud);
}

function guardarSolicitudes(solicitudes) {
    solicitudesColaMemoria = solicitudes.map(copiarSolicitud);
    if (typeof localStorage !== 'undefined') {
        localStorage.setItem(claveSolicitudesGuardadas, JSON.stringify(solicitudesColaMemoria));
    }
}

function copiarEntrega(entrega) {
    return { ...entrega };
}

function obtenerEntregasGuardadas() {
    if (typeof localStorage === 'undefined') {
        return entregasColaMemoria.map(copiarEntrega);
    }

    const guardadas = localStorage.getItem(claveEntregasGuardadas);
    if (guardadas === null) {
        entregasColaMemoria = entregasIniciales.map(copiarEntrega);
        return entregasColaMemoria.map(copiarEntrega);
    }

    const parseadas = JSON.parse(guardadas);
    if (!Array.isArray(parseadas)) {
        throw new Error('Las entregas guardadas localmente tienen un formato inválido.');
    }
    const registros = new Map(entregasIniciales.map(entrega => [Number(entrega.id_entrega), copiarEntrega(entrega)]));
    for (const entrega of parseadas) registros.set(Number(entrega.id_entrega), copiarEntrega(entrega));
    entregasColaMemoria = [...registros.values()];
    return entregasColaMemoria.map(copiarEntrega);
}

function guardarEntregas(entregas) {
    entregasColaMemoria = entregas.map(copiarEntrega);
    if (typeof localStorage !== 'undefined') {
        localStorage.setItem(claveEntregasGuardadas, JSON.stringify(entregasColaMemoria));
    }
}

function obtenerBeneficiario(id_beneficiario) {
    return beneficiarios.find(item => Number(item.id_beneficiario) === Number(id_beneficiario)) ?? null;
}

function resolverEntrega(entrega, solicitudes = obtenerSolicitudesGuardadas()) {
    const solicitud = solicitudes.find(item =>
        Number(item.id_solicitud ?? item.id) === Number(entrega.id_solicitud),
    );
    const beneficiario = obtenerBeneficiario(solicitud?.id_beneficiario);
    return {
        ...entrega,
        solicitud: solicitud ? copiarSolicitud(solicitud) : null,
        beneficiario,
        nombre_beneficiario: beneficiario
            ? `${beneficiario.nombre} ${beneficiario.apellido}`.trim()
            : solicitud?.titular ?? 'Beneficiario no identificado',
        nombre_organizacion: entrega.nombre_organizacion ?? 'Organización no disponible',
    };
}

function obtenerFechaHoy() {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
}

function validarFechaProgramacion(fecha) {
    const valor = String(fecha ?? '').trim();
    const [anio, mes, dia] = valor.split('-').map(Number);
    const parsed = new Date(Date.UTC(anio, mes - 1, dia));
    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(valor)
        || Number.isNaN(parsed.getTime())
        || parsed.getUTCFullYear() !== anio
        || parsed.getUTCMonth() !== mes - 1
        || parsed.getUTCDate() !== dia
    ) {
        throw new Error('Selecciona una fecha de entrega válida.');
    }
    if (valor < obtenerFechaHoy()) {
        throw new Error('La fecha de entrega no puede ser anterior a hoy.');
    }
    return valor;
}

function normalizarSolicitudApi(solicitud) {
    const beneficiario = solicitud.beneficiario ?? solicitud.beneficiary ?? null;
    const alimentosSolicitud = solicitud.alimentos ?? solicitud.items ?? solicitud.detalles ?? [];
    return {
        ...solicitud,
        id_solicitud: solicitud.idSolicitud ?? solicitud.id_solicitud ?? solicitud.id,
        fecha_solicitud: solicitud.fechaSolicitud ?? solicitud.fecha_solicitud ?? solicitud.createdAt ?? '',
        numero_integrantes: solicitud.numeroIntegrantes ?? solicitud.numero_integrantes ?? 0,
        motivo: solicitud.motivo ?? '',
        prioridad: solicitud.prioridad ?? '',
        estado: solicitud.estado ?? '',
        nombre_beneficiario: solicitud.nombreBeneficiario ?? solicitud.nombre_beneficiario
            ?? beneficiario?.nombreCompleto
            ?? [beneficiario?.nombre, beneficiario?.apellido, beneficiario?.apellidoMaterno].filter(Boolean).join(' '),
        beneficiario: beneficiario ? normalizarBeneficiario(beneficiario) : null,
        alimentos: alimentosSolicitud.map(alimento => ({
            ...alimento,
            id_alimento: alimento.idAlimento ?? alimento.id_alimento ?? alimento.id,
            nombre_alimento: alimento.nombreAlimento ?? alimento.nombre_alimento ?? alimento.nombre ?? '',
            cantidad: alimento.cantidad ?? 0,
            unidad_medida: alimento.unidadMedida ?? alimento.unidad_medida ?? '',
        })),
        entrega: solicitud.entrega ?? solicitud.delivery ?? null,
    };
}

function normalizarEntregaApi(entrega) {
    const solicitud = entrega.solicitud ?? entrega.request ?? null;
    const beneficiario = entrega.beneficiario ?? solicitud?.beneficiario ?? null;
    const fechaEntrega = entrega.fechaEntrega ?? entrega.fecha_entrega ?? null;
    const estadoOriginal = String(entrega.estado ?? entrega.status ?? '').toLocaleLowerCase('es-MX');
    const estado = ['entregada', 'completada', 'completed', 'delivered'].includes(estadoOriginal)
        ? 'Entregada'
        : ['programada', 'scheduled'].includes(estadoOriginal) || (fechaEntrega && ['pendiente', 'pending'].includes(estadoOriginal))
            ? 'Programada'
            : 'Pendiente';
    return {
        ...entrega,
        id_entrega: entrega.idEntrega ?? entrega.id_entrega ?? entrega.id,
        id_solicitud: entrega.idSolicitud ?? entrega.id_solicitud ?? solicitud?.idSolicitud ?? solicitud?.id,
        fecha_entrega: fechaEntrega,
        responsable: entrega.responsable ?? '',
        estado,
        observaciones: entrega.observaciones ?? '',
        solicitud: solicitud ? normalizarSolicitudApi(solicitud) : null,
        beneficiario: beneficiario ? normalizarBeneficiario(beneficiario) : null,
        nombre_beneficiario: entrega.nombreBeneficiario ?? entrega.nombre_beneficiario
            ?? [beneficiario?.nombre, beneficiario?.apellido].filter(Boolean).join(' '),
        nombre_organizacion: entrega.nombreOrganizacion ?? entrega.nombre_organizacion ?? '',
    };
}

export async function obtenerSolicitudesApoyo() {
    const respuesta = await api.get('/api/requests/mine');
    const lista = obtenerLista(respuesta, ['requests', 'solicitudes', 'items']);
    if (!lista) throw new Error('El servidor devolvió una lista de solicitudes inválida.');
    return lista.map(normalizarSolicitudApi);
}

export async function obtenerDetalleSolicitudApoyo(idSolicitud) {
    const id = Number(idSolicitud);
    if (!Number.isInteger(id) || id <= 0) throw new Error('El ID del pedido no es válido.');
    const respuesta = await api.get(`/api/requests/${encodeURIComponent(id)}`);
    const data = respuesta?.data ?? respuesta;
    const solicitud = data?.request ?? data?.solicitud ?? data;
    if (!solicitud || typeof solicitud !== 'object' || Array.isArray(solicitud)) {
        throw new Error('El servidor devolvió un detalle de pedido inválido.');
    }
    return normalizarSolicitudApi(solicitud);
}

export async function obtenerSolicitudesRecibidas() {
    const [pendientesRespuesta, atendidasRespuesta] = await Promise.all([
        api.get('/api/requests'),
        api.get('/api/requests/served'),
    ]);
    const pendientes = obtenerLista(pendientesRespuesta, ['requests', 'solicitudes', 'items']);
    const atendidas = obtenerLista(atendidasRespuesta, ['requests', 'solicitudes', 'items']);
    if (!pendientes || !atendidas) throw new Error('El servidor devolvió una lista de solicitudes inválida.');
    return [
        ...pendientes.map(solicitud => normalizarSolicitudApi({ ...solicitud, estado: solicitud.estado ?? 'pendiente' })),
        ...atendidas.map(solicitud => normalizarSolicitudApi({ ...solicitud, estado: solicitud.estado ?? 'atendida' })),
    ];
}

export async function atenderSiguienteSolicitud() {
    const respuesta = await api.post('/api/requests/serve', undefined);
    const entrega = respuesta?.delivery ?? respuesta?.entrega ?? respuesta?.data ?? respuesta;
    return normalizarEntregaApi(entrega);
}

export async function obtenerEntregas() {
    const respuesta = await api.get('/api/deliveries/mine');
    const lista = obtenerLista(respuesta, ['deliveries', 'entregas', 'items']);
    if (!lista) throw new Error('El servidor devolvió una lista de entregas inválida.');
    return lista.map(normalizarEntregaApi);
}

export async function programarEntrega(id_entrega, datos) {
    const fechaEntrega = validarFechaProgramacion(datos?.fecha_entrega);
    const responsable = String(datos?.responsable ?? '').trim();
    if (!responsable) throw new Error('Indica quién será responsable de la entrega.');
    const respuesta = await api.put(`/api/deliveries/${encodeURIComponent(id_entrega)}`, {
        fechaEntrega,
        responsable,
        observaciones: String(datos?.observaciones ?? '').trim(),
    });
    const entrega = respuesta?.delivery ?? respuesta?.entrega ?? respuesta?.data ?? respuesta;
    return normalizarEntregaApi(entrega);
}

export async function marcarEntregaEntregada(id_entrega) {
    const respuesta = await api.post(`/api/deliveries/${encodeURIComponent(id_entrega)}/complete`, undefined);
    const entrega = respuesta?.delivery ?? respuesta?.entrega ?? respuesta?.data ?? respuesta;
    return normalizarEntregaApi(entrega);
}

export async function crearSolicitudApoyo(solicitud) {
    if (!solicitud || typeof solicitud !== 'object') throw new Error('Los datos de la solicitud no son válidos.');
    const motivo = String(solicitud.motivo ?? '').trim();
    const integrantes = Number(solicitud.numeroIntegrantes ?? solicitud.numero_integrantes ?? solicitud.integrantes);
    const alimentosSolicitud = Array.isArray(solicitud.alimentos) ? solicitud.alimentos : [];
    if (!motivo) throw new Error('El motivo de la solicitud es obligatorio.');
    if (!Number.isInteger(integrantes) || integrantes < 1) throw new Error('El número de integrantes debe ser un entero positivo.');
    if (alimentosSolicitud.length === 0) throw new Error('Agrega al menos un alimento a la solicitud.');
    const ids = new Set();
    const alimentosApi = alimentosSolicitud.map(alimento => {
        const idAlimento = Number(alimento.idAlimento ?? alimento.id_alimento ?? alimento.id);
        const cantidad = Number(alimento.cantidad);
        if (!Number.isInteger(idAlimento) || idAlimento <= 0 || !Number.isFinite(cantidad) || cantidad <= 0) {
            throw new Error('Cada alimento debe tener un ID válido y una cantidad mayor que cero.');
        }
        if (ids.has(idAlimento)) throw new Error('No repitas el mismo alimento en la solicitud.');
        ids.add(idAlimento);
        return { idAlimento, cantidad };
    });
    const prioridad = String(solicitud.prioridad ?? '').trim().toLocaleLowerCase('es-MX');
    const payload = {
        motivo,
        numeroIntegrantes: integrantes,
        alimentos: alimentosApi,
    };
    if (prioridad) payload.prioridad = prioridad;
    if (solicitud.fechaSolicitud ?? solicitud.fecha_solicitud) {
        payload.fechaSolicitud = solicitud.fechaSolicitud ?? solicitud.fecha_solicitud;
    }
    const respuesta = await api.post('/api/requests', payload);
    const creada = respuesta?.request ?? respuesta?.solicitud ?? respuesta?.data ?? respuesta;
    return normalizarSolicitudApi(creada);
}

async function obtenerSolicitudesApoyoLocal() {
    const entregas = obtenerEntregasGuardadas();
    const solicitudes = obtenerSolicitudesGuardadas();
    return solicitudes.map(solicitud => {
        const entrega = entregas.find(
            item => item.id_solicitud === Number(solicitud.id_solicitud ?? solicitud.id),
        );
        return {
            ...solicitud,
            entrega: entrega
                ? resolverEntrega(entrega, solicitudes)
                : null,
        };
    });
}

async function obtenerSolicitudesRecibidasLocal() {
    const entregas = obtenerEntregasGuardadas();
    return obtenerSolicitudesGuardadas()
        .map(solicitud => {
            const beneficiario = obtenerBeneficiario(solicitud.id_beneficiario);
            const entrega = entregas.find(item =>
                Number(item.id_solicitud) === Number(solicitud.id_solicitud ?? solicitud.id),
            );
            return {
                ...copiarSolicitud(solicitud),
                beneficiario,
                nombre_beneficiario: beneficiario
                    ? `${beneficiario.nombre} ${beneficiario.apellido}`.trim()
                    : solicitud.titular ?? 'Beneficiario no identificado',
                entrega: entrega ? resolverEntrega(entrega) : null,
            };
        })
        .sort((a, b) => String(b.fecha_solicitud).localeCompare(String(a.fecha_solicitud)));
}

async function aceptarSolicitudLocal(id_solicitud, id_organizacion) {
    const idSolicitud = Number(id_solicitud);
    const idOrganizacion = Number(id_organizacion);
    const organizaciones = await obtenerOrganizaciones();
    if (!organizaciones.some(item => Number(item.id_organizacion) === idOrganizacion)) {
        throw new Error('No se encontró una organización válida para aceptar la solicitud.');
    }

    const solicitudes = obtenerSolicitudesGuardadas();
    const solicitud = solicitudes.find(item => Number(item.id_solicitud ?? item.id) === idSolicitud);
    if (!solicitud) throw new Error('No se encontró la solicitud.');
    if (String(solicitud.estado).toLocaleLowerCase('es-MX') !== 'pendiente') {
        throw new Error('La solicitud ya fue atendida y no se puede aceptar nuevamente.');
    }
    if (!Array.isArray(solicitud.alimentos) || solicitud.alimentos.length === 0) {
        throw new Error('La solicitud no tiene alimentos y no puede aceptarse.');
    }

    const entregas = obtenerEntregasGuardadas();
    if (entregas.some(item => Number(item.id_solicitud) === idSolicitud)) {
        throw new Error('La solicitud ya tiene una entrega registrada.');
    }
    const id_entrega = entregas.reduce(
        (maximo, item) => Math.max(maximo, Number(item.id_entrega) || 0),
        0,
    ) + 1;
    const nuevaEntrega = {
        id_entrega,
        id_solicitud: idSolicitud,
        id_organizacion: idOrganizacion,
        fecha_entrega: null,
        responsable: '',
        estado: 'Pendiente',
        observaciones: '',
    };
    const solicitudesActualizadas = solicitudes.map(item =>
        Number(item.id_solicitud ?? item.id) === idSolicitud
            ? { ...item, estado: 'Aceptada' }
            : item,
    );
    guardarSolicitudes(solicitudesActualizadas);
    guardarEntregas([nuevaEntrega, ...entregas]);
    return resolverEntrega(nuevaEntrega, solicitudesActualizadas);
}

async function rechazarSolicitudLocal(id_solicitud) {
    const idSolicitud = Number(id_solicitud);
    const solicitudes = obtenerSolicitudesGuardadas();
    const solicitud = solicitudes.find(item => Number(item.id_solicitud ?? item.id) === idSolicitud);
    if (!solicitud) throw new Error('No se encontró la solicitud.');
    if (String(solicitud.estado).toLocaleLowerCase('es-MX') !== 'pendiente') {
        throw new Error('La solicitud ya fue atendida y no se puede rechazar nuevamente.');
    }
    const actualizadas = solicitudes.map(item =>
        Number(item.id_solicitud ?? item.id) === idSolicitud
            ? { ...item, estado: 'Rechazada' }
            : item,
    );
    guardarSolicitudes(actualizadas);
    return copiarSolicitud(actualizadas.find(item => Number(item.id_solicitud ?? item.id) === idSolicitud));
}

async function obtenerEntregasLocal(id_organizacion) {
    const idOrganizacion = Number(id_organizacion);
    return obtenerEntregasGuardadas()
        .filter(entrega => Number(entrega.id_organizacion) === idOrganizacion)
        .map(entrega => resolverEntrega(entrega))
        .sort((a, b) => {
            const estadoA = String(a.estado).toLocaleLowerCase('es-MX') === 'entregada' ? 1 : 0;
            const estadoB = String(b.estado).toLocaleLowerCase('es-MX') === 'entregada' ? 1 : 0;
            return estadoA - estadoB || String(a.fecha_entrega ?? '').localeCompare(String(b.fecha_entrega ?? ''));
        });
}

async function programarEntregaLocal(id_entrega, id_organizacion, datos) {
    const idEntrega = Number(id_entrega);
    const idOrganizacion = Number(id_organizacion);
    const entregas = obtenerEntregasGuardadas();
    const entrega = entregas.find(item => Number(item.id_entrega) === idEntrega);
    if (!entrega || Number(entrega.id_organizacion) !== idOrganizacion) {
        throw new Error('No se encontró la entrega para esta organización.');
    }
    if (entrega.estado !== 'Pendiente') {
        throw new Error('Solo se pueden programar entregas pendientes.');
    }
    const responsable = String(datos?.responsable ?? '').trim();
    if (!responsable) throw new Error('Indica quién será responsable de la entrega.');
    const fecha_entrega = validarFechaProgramacion(datos?.fecha_entrega);
    const actualizada = {
        ...entrega,
        fecha_entrega,
        responsable,
        observaciones: String(datos?.observaciones ?? '').trim(),
        estado: 'Programada',
    };
    guardarEntregas(entregas.map(item => item.id_entrega === idEntrega ? actualizada : item));
    return resolverEntrega(actualizada);
}

async function marcarEntregaEntregadaLocal(id_entrega, id_organizacion) {
    const idEntrega = Number(id_entrega);
    const idOrganizacion = Number(id_organizacion);
    const entregas = obtenerEntregasGuardadas();
    const entrega = entregas.find(item => Number(item.id_entrega) === idEntrega);
    if (!entrega || Number(entrega.id_organizacion) !== idOrganizacion) {
        throw new Error('No se encontró la entrega para esta organización.');
    }
    if (entrega.estado !== 'Programada') {
        throw new Error('Solo se pueden completar entregas programadas.');
    }
    const solicitudes = obtenerSolicitudesGuardadas();
    const solicitud = solicitudes.find(item =>
        Number(item.id_solicitud ?? item.id) === Number(entrega.id_solicitud),
    );
    if (!solicitud || !Array.isArray(solicitud.alimentos) || solicitud.alimentos.length === 0) {
        throw new Error('No se encontró el detalle de alimentos de la solicitud.');
    }

    const donacionesGuardadas = cargarDonaciones();
    const inventarios = donacionesGuardadas.inventarios.map(item => ({ ...item }));
    const lotes = donacionesGuardadas.lotes.map(item => ({ ...item }));
    const hoy = obtenerFechaHoy();
    const consumos = [];
    for (const alimento of solicitud.alimentos) {
        const id_alimento = Number(alimento.id_alimento ?? alimento.id);
        const cantidad = Number(alimento.cantidad);
        if (!Number.isFinite(cantidad) || cantidad <= 0) {
            throw new Error('La cantidad solicitada de cada alimento debe ser mayor que cero.');
        }
        const inventario = inventarios.find(item =>
            Number(item.id_organizacion) === idOrganizacion
            && Number(item.id_alimento) === id_alimento,
        );
        if (!inventario || Number(inventario.cantidad_disponible) < cantidad) {
            throw new Error(`Inventario insuficiente para ${alimento.nombre_alimento ?? 'un alimento'}; no se completó la entrega.`);
        }
        const lotesDisponibles = lotes
            .filter(item => Number(item.id_inventario) === Number(inventario.id_inventario)
                && Number(item.cantidad_actual) > 0
                && (!item.fecha_caducidad || item.fecha_caducidad >= hoy))
            .sort((a, b) => String(a.fecha_caducidad ?? a.fecha_consumo_preferente ?? '9999-12-31')
                .localeCompare(String(b.fecha_caducidad ?? b.fecha_consumo_preferente ?? '9999-12-31')));
        const totalLotes = lotesDisponibles.reduce((total, lote) => total + Number(lote.cantidad_actual), 0);
        if (totalLotes < cantidad) {
            throw new Error(`Los lotes disponibles de ${alimento.nombre_alimento ?? 'un alimento'} no alcanzan para completar la entrega.`);
        }
        let restante = cantidad;
        const movimientos = [];
        for (const lote of lotesDisponibles) {
            if (restante <= 0) break;
            const cantidadConsumida = Math.min(Number(lote.cantidad_actual), restante);
            movimientos.push({ id_lote: lote.id_lote, cantidad: cantidadConsumida });
            restante -= cantidadConsumida;
        }
        consumos.push({ inventario, id_alimento, cantidad, movimientos });
    }

    for (const consumo of consumos) {
        consumo.inventario.cantidad_disponible = Number(consumo.inventario.cantidad_disponible) - consumo.cantidad;
        consumo.inventario.fecha_actualizacion = new Date().toISOString();
        consumo.inventario.estado = consumo.inventario.cantidad_disponible > 0 ? 'disponible' : 'agotado';
        for (const movimiento of consumo.movimientos) {
            const lote = lotes.find(item => item.id_lote === movimiento.id_lote);
            lote.cantidad_actual = Number(lote.cantidad_actual) - movimiento.cantidad;
        }
    }
    guardarDonaciones(
        donacionesGuardadas.donaciones,
        donacionesGuardadas.detalles,
        inventarios,
        lotes,
    );

    const entregaActualizada = {
        ...entrega,
        fecha_entrega: hoy,
        estado: 'Entregada',
    };
    const solicitudesActualizadas = solicitudes.map(item =>
        Number(item.id_solicitud ?? item.id) === Number(entrega.id_solicitud)
            ? { ...item, estado: 'Entregada' }
            : item,
    );
    guardarSolicitudes(solicitudesActualizadas);
    guardarEntregas(entregas.map(item => item.id_entrega === idEntrega ? entregaActualizada : item));
    return resolverEntrega(entregaActualizada, solicitudesActualizadas);
}

function normalizarUsuarioDirectorio(usuario) {
    const { password, contrasenaHash, contraseña_hash, ...perfil } = usuario;
    const nombreUsuario = perfil.nombreUsuario ?? perfil.username ?? perfil.name ?? '';
    return {
        ...perfil,
        id: perfil.id ?? perfil.idUsuario ?? perfil.id_usuario,
        username: nombreUsuario,
        nombre: perfil.nombre ?? perfil.name ?? nombreUsuario,
        correo: perfil.correo ?? perfil.email ?? '',
        telefono: perfil.telefono ?? null,
        estado: String(perfil.estado ?? 'activo').toLocaleLowerCase('es-MX'),
        rol: String(perfil.rol ?? perfil.role ?? '').toLocaleLowerCase('es-MX'),
        color: 'green',
    };
}

function normalizarDatosUsuario(datos) {
    const campos = ['nombreUsuario', 'correo', 'password', 'telefono', 'estado', 'rol'];
    return Object.fromEntries(
        campos
            .filter(campo => Object.hasOwn(datos ?? {}, campo))
            .map(campo => [
                campo,
                campo === 'telefono' && datos[campo] === null
                    ? null
                    : campo === 'password'
                        ? String(datos[campo] ?? '')
                        : String(datos[campo] ?? '').trim(),
            ]),
    );
}

export async function obtenerDirectorioUsuarios() {
    const respuesta = await api.get('/api/usuarios');
    const lista = Array.isArray(respuesta) ? respuesta : respuesta?.data ?? respuesta?.usuarios;
    if (!Array.isArray(lista)) {
        throw new Error('El servidor devolvió una lista de usuarios inválida.');
    }
    return lista.map(normalizarUsuarioDirectorio);
}

export async function obtenerUsuarioDirectorio(id) {
    const respuesta = await api.get(`/api/usuarios/${encodeURIComponent(id)}`);
    const usuario = respuesta?.usuario ?? respuesta?.data ?? respuesta;
    if (!usuario || typeof usuario !== 'object') {
        throw new Error('El servidor devolvió un usuario inválido.');
    }
    return normalizarUsuarioDirectorio(usuario);
}

export async function agregarUsuarioDirectorio(nuevoUsuario) {
    const datos = normalizarDatosUsuario(nuevoUsuario);
    if (!datos.telefono) delete datos.telefono;
    if (!datos.rol) delete datos.rol;
    return api.post('/api/usuarios', datos);
}

export async function actualizarUsuarioDirectorio(id, usuario) {
    return api.put(
        `/api/usuarios/${encodeURIComponent(id)}`,
        normalizarDatosUsuario(usuario),
    );
}

export async function eliminarUsuarioDirectorio(id) {
    await api.delete(`/api/usuarios/${encodeURIComponent(id)}`);
}

async function crearSolicitudApoyoLocal(solicitud) {
    if (!solicitud || typeof solicitud !== 'object') {
        throw new Error('Los datos de la solicitud no son válidos.');
    }

    const tipo = String(solicitud.tipo ?? 'Apoyo alimentario').trim();
    const motivo = String(solicitud.motivo ?? solicitud.descripcion ?? 'Solicitud de apoyo').trim();
    const numero_integrantes = Number(solicitud.numero_integrantes ?? solicitud.integrantes ?? 1);
    const prioridad = String(solicitud.prioridad ?? 'Baja').trim();
    const prioridadesValidas = ['Baja', 'Media', 'Alta'];

    if (!tipo || !motivo) {
        throw new Error('El tipo de apoyo y el motivo son obligatorios.');
    }
    if (!Number.isInteger(numero_integrantes) || numero_integrantes < 1 || numero_integrantes > 30) {
        throw new Error('El número de integrantes debe ser un entero entre 1 y 30.');
    }
    if (!prioridadesValidas.includes(prioridad)) {
        throw new Error('Selecciona una prioridad válida.');
    }

    const alimentosSolicitud = Array.isArray(solicitud.alimentos)
        ? solicitud.alimentos.map(alimento => {
            const cantidad = Number(alimento.cantidad);
            if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 99) {
                throw new Error('La cantidad de cada alimento debe ser un entero entre 1 y 99.');
            }
            return {
                id_alimento: Number(alimento.id_alimento ?? alimento.id),
                nombre_alimento: String(alimento.nombre_alimento ?? alimento.nombre ?? 'Alimento'),
                cantidad,
                unidad_medida: String(alimento.unidad_medida ?? alimento.unidad ?? 'Unidad'),
            };
        })
        : [];
    const solicitudes = obtenerSolicitudesGuardadas();
    const id_solicitud = solicitudes.reduce(
        (maximo, existente) => Math.max(maximo, Number(existente.id_solicitud ?? existente.id) || 0),
        0,
    ) + 1;
    const hoy = new Date();
    const fecha_solicitud = [
        hoy.getFullYear(),
        String(hoy.getMonth() + 1).padStart(2, '0'),
        String(hoy.getDate()).padStart(2, '0'),
    ].join('-');
    const nuevaSolicitud = {
        id_solicitud,
        folio: `SOL-${String(id_solicitud).padStart(4, '0')}`,
        fecha_solicitud,
        tipo,
        motivo,
        descripcion: motivo,
        numero_integrantes,
        prioridad,
        estado: 'Pendiente',
        alimentos: alimentosSolicitud,
    };

    const id_beneficiario = Number(solicitud.id_beneficiario);
    if (Number.isInteger(id_beneficiario) && id_beneficiario > 0) {
        nuevaSolicitud.id_beneficiario = id_beneficiario;
    }
    if (solicitud.titular) nuevaSolicitud.titular = String(solicitud.titular);
    guardarSolicitudes([nuevaSolicitud, ...solicitudes]);
    return copiarSolicitud(nuevaSolicitud);
}