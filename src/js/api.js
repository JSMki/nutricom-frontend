import { obtenerToken, cerrarSesion } from './sesion.js'

const API_URL = (import.meta.env.VITE_API_URL || 'https://nutricom-backend.onrender.com')
    .replace(/\/+$/, '')

export class ApiError extends Error {
    constructor(message, status) {
        super(message)
        this.name = 'ApiError'
        this.status = status
    }
}

async function request(method, ruta, datos, token = obtenerToken()) {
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
            ?? (respuesta.status === 401
                ? 'Correo o contraseña incorrectos.'
                : respuesta.status === 403
                    ? 'Tu cuenta no tiene permiso para realizar esta acción.'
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
