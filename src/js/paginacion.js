const ELEMENTOS_POR_PAGINA = 5;

export function crearPaginacion(contenedor, etiqueta, estadoCompartido) {
    const estado = estadoCompartido ?? { pagina: 1 };
    let alCambiarPagina = () => {};

    const pie = document.createElement('footer');
    pie.className = 'records-pagination';
    pie.hidden = true;

    const resumen = document.createElement('span');
    resumen.className = 'records-pagination__summary';
    resumen.setAttribute('aria-live', 'polite');

    const navegacion = document.createElement('nav');
    navegacion.className = 'records-pagination__controls';
    navegacion.setAttribute('aria-label', `Paginación de ${etiqueta}`);
    pie.append(resumen, navegacion);
    contenedor.after(pie);

    function crearBoton(texto, pagina, { actual = false, deshabilitado = false, etiquetaAccesible = texto } = {}) {
        const boton = document.createElement('button');
        boton.className = `records-pagination__button${actual ? ' records-pagination__button--active' : ''}`;
        boton.type = 'button';
        boton.textContent = texto;
        boton.disabled = deshabilitado;
        boton.setAttribute('aria-label', etiquetaAccesible);
        if (actual) boton.setAttribute('aria-current', 'page');
        boton.addEventListener('click', () => {
            estado.pagina = pagina;
            alCambiarPagina();
        });
        navegacion.appendChild(boton);
    }

    function paginar(elementos, alCambiar) {
        alCambiarPagina = alCambiar;
        const total = elementos.length;
        const paginas = Math.max(1, Math.ceil(total / ELEMENTOS_POR_PAGINA));
        estado.pagina = Math.min(estado.pagina, paginas);
        pie.hidden = total <= ELEMENTOS_POR_PAGINA;

        const inicio = total ? (estado.pagina - 1) * ELEMENTOS_POR_PAGINA + 1 : 0;
        const fin = Math.min(estado.pagina * ELEMENTOS_POR_PAGINA, total);
        resumen.textContent = `Mostrando ${inicio}–${fin} de ${total} ${etiqueta}`;
        navegacion.replaceChildren();

        if (pie.hidden) return elementos;

        crearBoton('←', Math.max(1, estado.pagina - 1), {
            deshabilitado: estado.pagina === 1,
            etiquetaAccesible: 'Página anterior',
        });

        const primera = Math.max(1, estado.pagina - 2);
        const ultima = Math.min(paginas, estado.pagina + 2);
        for (let pagina = primera; pagina <= ultima; pagina += 1) {
            crearBoton(String(pagina), pagina, {
                actual: pagina === estado.pagina,
                etiquetaAccesible: `Página ${pagina}`,
            });
        }

        crearBoton('→', Math.min(paginas, estado.pagina + 1), {
            deshabilitado: estado.pagina === paginas,
            etiquetaAccesible: 'Página siguiente',
        });

        return elementos.slice(
            (estado.pagina - 1) * ELEMENTOS_POR_PAGINA,
            estado.pagina * ELEMENTOS_POR_PAGINA,
        );
    }

    return {
        paginar,
        reiniciar() {
            estado.pagina = 1;
        },
        limpiar() {
            estado.pagina = 1;
            pie.hidden = true;
            resumen.textContent = '';
            navegacion.replaceChildren();
        },
    };
}
