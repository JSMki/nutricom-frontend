import { obtenerToken, cerrarSesion } from './sesion.js'

function normalizarBaseApi(baseUrl) {
    let url = String(baseUrl ?? '').trim();
    while (url.endsWith('/')) url = url.slice(0, -1);
    if (url.toLocaleLowerCase().endsWith('/api')) url = url.slice(0, -4);
    return url;
}

const API_URL = normalizarBaseApi(import.meta.env.VITE_API_URL);

export class ApiError extends Error {
    constructor(message, status) {
        super(message)
        this.name = 'ApiError'
        this.status = status
    }
}

async function request(method, ruta, datos, token = obtenerToken()) {
    if (!API_URL) throw new Error('Configura VITE_API_URL para conectar con el backend.');

    const headers = {}

    if (datos !== undefined) headers['Content-Type'] = 'application/json'

    if (token) headers.Authorization = `Bearer ${token}`

    let respuesta

    try {
        respuesta = await fetch(`${API_URL}${ruta}`, {
            method,
            headers,
            body: datos !== undefined ? JSON.stringify(datos) : undefined,
        })
    } catch {
        throw new Error('No se pudo conectar con el servidor. Verifica que Render esté disponible y que CORS permita el origen de este frontend.')
    }

    if (respuesta.status === 401 && !['/api/auth/login', '/api/auth/registro'].includes(ruta)) {
        cerrarSesion()
        throw new ApiError('Tu sesión ya no es válida. Inicia sesión de nuevo.', 401)
    }

    const contenido = await respuesta.json().catch(() => null)

    if (!respuesta.ok) {
        const mensaje = contenido?.message
            ?? contenido?.mensaje
            ?? contenido?.error
            ?? (respuesta.status === 400
                ? 'Los datos enviados no son válidos. Revísalos e inténtalo de nuevo.'
                : respuesta.status === 401
                    ? 'Correo o contraseña incorrectos.'
                    : respuesta.status === 403
                        ? 'Tu cuenta no tiene permiso para realizar esta acción.'
                        : respuesta.status === 404
                            ? 'No se encontró el recurso solicitado.'
                            : respuesta.status === 409
                                ? 'La solicitud entra en conflicto con un registro existente.'
                                : `Error ${respuesta.status}`)
        throw new ApiError(mensaje, respuesta.status)
    }
    return contenido
}

export const api = {
    get: (ruta, token) => request('GET', ruta, undefined, token),
    post: (ruta, datos, token) => request('POST', ruta, datos, token),
    put: (ruta, datos, token) => request('PUT', ruta, datos, token),
    delete: (ruta, token) => request('DELETE', ruta, undefined, token),
}
