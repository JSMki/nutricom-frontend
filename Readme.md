# NutriComunidad

NutriComunidad es una aplicación web para coordinar donaciones de alimentos, inventario de organizaciones y solicitudes de apoyo de personas beneficiarias. El frontend está desarrollado con HTML, CSS, JavaScript y Vite, y consume la API de NutriCom en Render.

> **Estado:** la rama de trabajo cuenta con autenticación, control de acceso por rol y módulos conectados a la API. El sitio público de Vercel está disponible, pero falta comprobar que este último código ya esté desplegado, que CORS permita su origen y que los flujos funcionen en vivo con cuentas de prueba. `src/js/datos.js` todavía conserva arreglos y lógica heredada con datos de ejemplo/localStorage; por ello, no se debe considerar que todos los datos de todos los módulos ya sean exclusivamente remotos.

## Equipo

- Jahdai Basebét de la Rosa Hernandez
- Jaime Ivan Sanchez Romero

## Enlaces

- **Repositorio:** [JSMki/nutricom-frontend](https://github.com/JSMki/nutricom-frontend)
- **Aplicación en Vercel:** [https://nutricom-frontend.vercel.app/](https://nutricom-frontend.vercel.app/).
- **API en Render:** [https://nutricom-backend.onrender.com](https://nutricom-backend.onrender.com)

## Pantallas

| Pantalla | Archivo | Acceso y propósito |
|---|---|---|
| Inicio público | [`index.html`](./index.html) | Presentación y acceso al registro o inicio de sesión. |
| Inicio de sesión | [`login.html`](./login.html) | Autentica la cuenta contra la API. |
| Registro | [`registro.html`](./registro.html) | Registra una cuenta y su rol usando la API. |
| Inicio / dashboard | [`home.html`](./home.html) | Resumen e indicadores, con accesos que cambian según el rol. |
| Perfil | [`perfil.html`](./perfil.html) | Consulta y edición de información de la cuenta y su perfil. |
| Usuarios | [`usuarios.html`](./usuarios.html) | Directorio y administración de cuentas; solo admin. |
| Organizaciones pendientes | [`organizaciones-pendientes.html`](./organizaciones-pendientes.html) | Revisión y aprobación de organizaciones; solo admin. |
| Alimentos | [`alimentos.html`](./alimentos.html) | Catálogo y gestión de alimentos; solo admin. |
| Detalle de alimento | [`alimento-detalle.html`](./alimento-detalle.html) | Consulta de un alimento; solo admin. |
| Formulario de alimento | [`alimento-form.html`](./alimento-form.html) | Alta y edición de alimentos; solo admin. |
| Donaciones | [`donaciones.html`](./donaciones.html) | Consulta y gestión de donaciones; admin y comercio. |
| Donaciones disponibles | [`donaciones-disponibles.html`](./donaciones-disponibles.html) | Búsqueda de donaciones que puede reclamar una organización. |
| Detalle de donación | [`detalle-donacion.html`](./detalle-donacion.html) | Detalle de una donación; organización. |
| Reclamar donación | [`reclamar-donacion.html`](./reclamar-donacion.html) | Reclamo o confirmación de recepción; organización. |
| Mis reclamos | [`mis-reclamos.html`](./mis-reclamos.html) | Seguimiento de reclamos de la organización. |
| Mi inventario | [`mi-inventario.html`](./mi-inventario.html) | Inventario y lotes propios de la organización. |
| Solicitudes recibidas | [`solicitudes-recibidas.html`](./solicitudes-recibidas.html) | Atención de solicitudes; organización. |
| Entregas | [`entregas.html`](./entregas.html) | Programación y cierre de entregas; organización. |
| Nueva solicitud | [`nueva-solicitud.html`](./nueva-solicitud.html) | Creación de solicitudes de apoyo; beneficiario. |
| Mis pedidos | [`mis-pedidos.html`](./mis-pedidos.html) | Consulta y seguimiento de solicitudes propias; beneficiario. |
| Preferencias y alergias | [`preferencias-alergias.html`](./preferencias-alergias.html) | Administración de preferencias y alergias; beneficiario. |
| Catálogo de alimentos | [`catalogo-alimentos.html`](./catalogo-alimentos.html) | Consulta de alimentos; beneficiario. |
| Recetas | [`recetas.html`](./recetas.html) | Consulta de recetas; admin y beneficiario. |

El encabezado y el menú lateral se reutilizan desde `src/partials/`.

## Roles y permisos

Los permisos de navegación del frontend se definen en [`src/js/permisos.js`](./src/js/permisos.js). El backend también debe validar cada permiso; ocultar un enlace o botón no reemplaza la autorización de la API.

| Rol | Módulos principales |
|---|---|
| **Admin** | Usuarios, organizaciones pendientes, catálogo de alimentos, donaciones y recetas. |
| **Comercio** | Donaciones y recetas. |
| **Organización** | Donaciones disponibles y reclamos, inventario propio, solicitudes recibidas y entregas. |
| **Beneficiario** | Nueva solicitud, mis pedidos, preferencias/alergias, catálogo de alimentos y recetas. |

Todos los roles autenticados pueden abrir el dashboard y el perfil. El menú lateral se filtra por rol; las rutas protegidas también comprueban la sesión y el acceso al módulo.

## Integración con la API

La URL se configura mediante `VITE_API_URL`. El valor de [.env.example](./.env.example) es:

```env
VITE_API_URL=https://nutricom-backend.onrender.com/api
```

En local, crea `.env.local` con esa variable. En Vercel, configura `VITE_API_URL` en las variables de entorno del proyecto y vuelve a desplegar. No subas `.env.local` al repositorio. La configuración de CORS en Render debe permitir el **origen exacto del frontend** (el dominio de Vercel), no el dominio de la API.

Las peticiones pasan por [`src/js/api.js`](./src/js/api.js), que adjunta el token como `Authorization: Bearer <token>` cuando hay sesión. La autenticación se apoya en `src/js/sesion.js` y `src/js/main.js`: `POST /api/auth/login` guarda la sesión, `GET /api/auth/yo` valida el token y un `401` cierra la sesión. Los errores `403` se presentan como falta de permiso.

Los módulos conectados utilizan, entre otros, estos grupos de endpoints:

- **Autenticación:** `/api/auth/registro`, `/api/auth/login`, `/api/auth/yo`.
- **Usuarios (admin):** CRUD de `/api/usuarios`.
- **Organizaciones:** `/api/organizaciones`, `/api/organizaciones/mia` y la ruta de organizaciones pendientes para administración.
- **Perfiles y preferencias de beneficiarios:** `/api/beneficiarios/mia`, sus rutas de preferencias y alergias, y `/api/beneficiarios/catalogos`.
- **Alimentos:** `/api/categories`, `/api/foods` y `/api/units`.
- **Donaciones y reclamos:** `/api/donations` y las rutas relacionadas con reclamos, recepción y donaciones recibidas.
- **Inventario de organización:** `/api/inventories/mine`, `/api/lots/mine` y operaciones de inventarios/lotes.
- **Solicitudes y entregas:** `/api/requests/mine`, `/api/requests/{id}`, `/api/requests`, `/api/requests/served` y `/api/deliveries/mine`.
- **Recetas:** `/api/recipes` o `/api/recipes/recommended`, con sus ingredientes.

Los nombres y formatos de los campos deben mantenerse alineados con el contrato de la API desplegada. En particular, el control de existencias y las autorizaciones definitivas corresponden al backend.

### Datos de ejemplo y alcance actual

Aunque varias pantallas consultan la API, [`src/js/datos.js`](./src/js/datos.js) aún contiene arreglos de ejemplo y lógica de persistencia local heredada. Antes de afirmar que **todos** los módulos trabajan exclusivamente con datos reales, hay que revisar y retirar cualquier ruta activa de fallback/mock que quede en uso y validar cada flujo contra la API. No se debe usar información de ejemplo como si fuera un registro real del servidor.

## Instalación y ejecución

Requisitos: Node.js y npm.

```bash
npm install
npm run dev
```

Abre la dirección local indicada por Vite. No abras los archivos HTML directamente con `file://`; Vite procesa las páginas multipágina y los parciales.

Para compilar y servir una vista previa local:

```bash
npm run build
npm run preview
```

Actualmente `package.json` define `dev`, `build` y `preview`; no hay scripts de pruebas automatizadas ni de lint configurados.

## Estructura

```text
Nutricom/
├── *.html                 # Páginas multipágina de la aplicación
├── src/
│   ├── css/               # Estilos compartidos y por módulo
│   ├── js/                # Interfaz, autenticación, permisos y acceso a API
│   ├── img/               # Recursos gráficos
│   └── partials/          # Header y menú lateral reutilizables
├── .env.example           # Ejemplo sin secretos de configuración
├── package.json
└── vite.config.js
```

Vite configura el proyecto multipágina y procesa las etiquetas `<include>` para insertar los parciales de `src/partials/`.

## Colaboración y entrega

- `main` corresponde a la versión publicada y `develop` a la integración.
- Trabaja en ramas como `feature/...`, `fix/...` o `docs/...`; integra cambios a `develop` mediante pull request y no hagas commits directos a `main` ni a `develop`.
- Usa mensajes y títulos de PR con el formato `tipo: descripción`, agrega descripción y al menos un label, y solicita aprobación de otro integrante antes de integrar.
- Verifica que Vercel despliegue `main`, que `VITE_API_URL` esté configurada en producción y que el Quality Gate de SonarQube Cloud esté aprobado.

## Validación antes de presentar

- Abrir la versión pública de Vercel y comprobar autenticación con al menos dos usuarios de roles distintos.
- Mostrar las diferencias en menú, acciones y acceso directo a páginas protegidas por rol.
- Recorrer un flujo de módulo que incluya lista, detalle, creación y edición.
- Confirmar que listas vacías muestran un mensaje y que los errores de la API se comunican al usuario.
- Confirmar CORS, variables de entorno y Quality Gate de SonarQube Cloud.
- Entregar el enlace del repositorio, el enlace del sitio y las cuentas de prueba por rol en el medio indicado por el curso. **No publiques contraseñas en este README.**
