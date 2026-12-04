const CLAVE = 'sesion'

export function guardarSesion(token, usuario, recordar = true) {
    const almacenamiento = recordar ? localStorage : sessionStorage
    const alterno = recordar ? sessionStorage : localStorage
    almacenamiento.setItem(CLAVE, JSON.stringify({ token, usuario }))
    alterno.removeItem(CLAVE)
}

function leerSesion() {
    const texto = localStorage.getItem(CLAVE) ?? sessionStorage.getItem(CLAVE)
    return texto ? JSON.parse(texto) : null
}

export function obtenerToken() {
    return leerSesion()?.token ?? null
}

export function obtenerUsuario() {
    return leerSesion()?.usuario ?? null
}

export function cerrarSesion() {
    localStorage.removeItem(CLAVE)
    sessionStorage.removeItem(CLAVE)
    location.href = 'login.html'
}