import { useEffect } from 'react';

// Navegación con flechas por listas y tablas (RD-062). Una sola regla para todo el panel: las filas navegables
// llevan el atributo `data-fila` y son enfocables (tabIndex 0). Con el foco en una fila:
//   · Flecha abajo / arriba: pasa a la fila siguiente / anterior de la misma lista.
//   · Inicio / Fin: primera / última fila.
//   · Enter (o espacio): abre, porque cada fila ya es un botón o actúa como tal.
// El desplazamiento que mantiene la fila a la vista es suave si las animaciones están activas.

const TECLAS = ['ArrowDown', 'ArrowUp', 'Home', 'End'];

/** `contenedor`: referencia al elemento del panel que contiene las listas; `animar`: si el desplazamiento es suave. */
export const useFlechasEnListas = (contenedor, animar) => {
  useEffect(() => {
    const raiz = contenedor.current;
    if (!raiz) return undefined;
    const alPulsar = (evento) => {
      if (evento.defaultPrevented || evento.altKey || evento.ctrlKey || evento.metaKey || !TECLAS.includes(evento.key)) return;
      const actual = evento.target instanceof Element ? evento.target.closest('[data-fila]') : null;
      if (!actual || actual !== evento.target) return; // solo con el foco en la propia fila
      const lista = actual.closest('[data-lista], tbody, ul, ol') ?? raiz;
      const filas = Array.from(lista.querySelectorAll('[data-fila]'));
      const indice = filas.indexOf(actual);
      if (indice < 0) return;
      let destino = indice;
      if (evento.key === 'ArrowDown') destino = Math.min(filas.length - 1, indice + 1);
      if (evento.key === 'ArrowUp') destino = Math.max(0, indice - 1);
      if (evento.key === 'Home') destino = 0;
      if (evento.key === 'End') destino = filas.length - 1;
      evento.preventDefault();
      const fila = filas[destino];
      fila.focus({ preventScroll: true });
      fila.scrollIntoView({ block: 'nearest', behavior: animar ? 'smooth' : 'auto' });
    };
    raiz.addEventListener('keydown', alPulsar);
    return () => raiz.removeEventListener('keydown', alPulsar);
  }, [contenedor, animar]);
};
