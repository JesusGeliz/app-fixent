import { createContext, useCallback, useContext, useRef, useState, useSyncExternalStore } from 'react';

// Animaciones de la interfaz (RD-034). Regla única, para gráficos y cifras actuales y futuros:
//   · Si el dispositivo pide «reducir movimiento», NUNCA se anima, aunque el interruptor esté activo.
//   · Si no, decide el interruptor «Animaciones» de la persona (activo por defecto, se guarda en su perfil).
// Las barras animan con CSS (clases fx-barra-v / fx-barra-h en index.css, que leen el atributo
// data-animaciones del panel); las cifras usan <NumeroAnimado>, que consulta este contexto.
// Además (RD-041) nada se anima fuera de pantalla: cada gráfico o cifra espera a entrar en el área visible
// al hacer scroll y se anima una sola vez por visita (useAlEntrar / <AlEntrar>).

const CONSULTA_MOVIMIENTO_REDUCIDO = '(prefers-reduced-motion: reduce)';

const suscribirse = (avisar) => {
  const medio = window.matchMedia(CONSULTA_MOVIMIENTO_REDUCIDO);
  medio.addEventListener('change', avisar);
  return () => medio.removeEventListener('change', avisar);
};

/** true cuando el dispositivo pide reducir el movimiento. */
export const useMovimientoReducido = () =>
  useSyncExternalStore(suscribirse, () => window.matchMedia(CONSULTA_MOVIMIENTO_REDUCIDO).matches, () => false);

/** ¿Se debe animar? `preferencia` es el interruptor de la persona (undefined cuenta como activo). */
export const debeAnimar = (preferencia, movimientoReducido) => !movimientoReducido && preferencia !== false;

export const ContextoAnimaciones = createContext({ animar: true });

export const useAnimaciones = () => useContext(ContextoAnimaciones);

/** Escalonado entre barras: pequeño y con tope, para que la entrada completa dure menos de 1 s. */
export const retardoEscalonado = (indice, paso = 30, tope = 320, extra = 0) => ({ '--fx-retardo': `${Math.min(indice * paso, tope) + extra}ms` });


// Espera de estabilidad: al cargar, la página crece a medida que llegan los datos y un gráfico puede cruzar la pantalla un
// instante antes de quedar abajo. Solo cuenta como «entró» si sigue a la vista después de esta espera.
const ESPERA_ESTABLE_MS = 350;

/**
 * Devuelve `[ref, visto]`: `visto` pasa a true la primera vez que el elemento entra en pantalla y se queda a la
 * vista (no basta con rozarla mientras la página aún se acomoda) y ya no vuelve a false: la animación corre una
 * vez por visita. Si no hay animaciones (interruptor apagado, «reducir movimiento» o un navegador sin
 * IntersectionObserver) `visto` es true desde el principio.
 */
export const useAlEntrar = () => {
  const { animar } = useAnimaciones();
  const [entro, setEntro] = useState(false);
  const observador = useRef(null);
  const temporizador = useRef(0);
  const ref = useCallback((elemento) => {
    observador.current?.disconnect();
    observador.current = null;
    clearTimeout(temporizador.current);
    if (!elemento || typeof IntersectionObserver === 'undefined') return;
    const nuevo = new IntersectionObserver((entradas) => {
      clearTimeout(temporizador.current);
      if (!entradas[entradas.length - 1].isIntersecting) return;
      temporizador.current = setTimeout(() => {
        setEntro(true);
        nuevo.disconnect();
      }, ESPERA_ESTABLE_MS);
    }, { threshold: 0.1 });
    nuevo.observe(elemento);
    observador.current = nuevo;
  }, []);
  return [ref, entro || !animar || typeof IntersectionObserver === 'undefined'];
};
