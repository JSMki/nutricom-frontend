export const rolesValidos = [
    'admin',
    'comercio',
    'beneficiario',
    'organizacion',
];

const paginasPorRol = {
    home: rolesValidos,
    perfil: rolesValidos,
    'nueva-solicitud': ['beneficiario'],
    'mis-pedidos': ['beneficiario'],
    'preferencias-alergias': ['beneficiario'],
    'catalogo-alimentos': ['beneficiario'],
    usuarios: ['admin'],
    'organizaciones-pendientes': ['admin'],
    usuario: ['admin'],
    alimentos: ['admin'],
    'alimento-detalle': ['admin'],
    'alimento-form': ['admin'],
    recetas: ['admin', 'beneficiario'],
    donaciones: ['admin', 'comercio'], 
    'donaciones-disponibles': ['organizacion'],
    'mis-reclamos': ['organizacion'],
    'mi-inventario': ['organizacion'],
    'detalle-donacion': ['organizacion'],
    'reclamar-donacion': ['organizacion'],
    'solicitudes-recibidas': ['organizacion'],
    entregas: ['organizacion'],
};

export function normalizarRol(rol) {
    if (typeof rol !== 'string') return '';

    const rolNormalizado = rol.trim().toLocaleLowerCase('es-MX');
    return rolNormalizado === 'administrador' ? 'admin' : rolNormalizado;
}

export function puedeEntrar(pagina, rol) {
    return paginasPorRol[pagina]?.includes(normalizarRol(rol)) ?? false;
}
