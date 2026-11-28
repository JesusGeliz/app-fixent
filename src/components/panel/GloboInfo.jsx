import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';

const MARGEN_VENTANA = 8; // separación mínima entre el globo y el borde de la ventana (px)
const SEPARACION = 8; // separación entre el elemento que lo dispara y el globo (px)

/** true si el foco llegó por teclado (`:focus-visible`); con el ratón el globo lo gobierna el cursor, no el foco. */
const focoDeTeclado = (elemento) => {
  try { return elemento.matches(':focus-visible'); } catch { return true; }
};

/**
 * Globo de texto que se abre al pasar el cursor, al enfocar con el teclado o al tocar (queda fijo hasta tocar
 * fuera o pulsar Esc). `children` recibe las propiedades de accesibilidad que debe llevar el elemento que lo dispara.
 *
 * El globo se pinta en el <body> con posición fija y se coloca midiendo al disparador (RD-062). Antes era un
 * hijo absoluto del disparador: dentro de una ventana con scroll alargaba su contenido, aparecía la barra de
 * desplazamiento, el disparador se movía bajo el cursor, el globo se cerraba, la barra desaparecía y el ciclo
 * se repetía (el globo «vibraba»). Fuera del flujo no puede cambiar el tamaño de nada, y además se mantiene
 * dentro de la ventana y pasa al lado contrario si no cabe.
 *
 * `lado`: 'abajo' (por defecto) o 'arriba' (se usa en botones pegados al borde inferior).
 * `comoEtiqueta`: para botones de solo icono; el texto del globo también es su nombre accesible (aria-label), que
 * antes daba el atributo `title` del navegador.
 */
export default function GloboInfo({ texto, alineacion = 'centro', lado = 'abajo', className = '', aislar = false, comoEtiqueta = false, children }) {
  const id = useId();
  const raiz = useRef(null);
  const globo = useRef(null);
  const [encima, setEncima] = useState(false);
  const [enfocado, setEnfocado] = useState(false);
  const [fijo, setFijo] = useState(false);
  const visible = Boolean(texto) && (encima || enfocado || fijo);

  useEffect(() => {
    if (!visible) return undefined;
    const alPulsar = (evento) => { if (evento.key === 'Escape') { setEncima(false); setEnfocado(false); setFijo(false); } };
    const alTocarFuera = (evento) => { if (raiz.current && !raiz.current.contains(evento.target)) setFijo(false); };
    document.addEventListener('keydown', alPulsar);
    document.addEventListener('pointerdown', alTocarFuera);
    return () => {
      document.removeEventListener('keydown', alPulsar);
      document.removeEventListener('pointerdown', alTocarFuera);
    };
  }, [visible]);

  // Coloca el globo antes de pintar (sin parpadeo) y lo recoloca si la página se desplaza o cambia de tamaño.
  useLayoutEffect(() => {
    if (!visible) return undefined;
    const colocar = () => {
      const caja = globo.current;
      const disparador = raiz.current;
      if (!caja || !disparador) return;
      const origen = disparador.getBoundingClientRect();
      const ancho = caja.offsetWidth;
      const alto = caja.offsetHeight;
      let izquierda = origen.left + origen.width / 2 - ancho / 2;
      if (alineacion === 'izquierda') izquierda = origen.left;
      if (alineacion === 'derecha') izquierda = origen.right - ancho;
      izquierda = Math.max(MARGEN_VENTANA, Math.min(izquierda, window.innerWidth - ancho - MARGEN_VENTANA));
      const debajo = origen.bottom + SEPARACION;
      const encimaDe = origen.top - alto - SEPARACION;
      const cabeAbajo = debajo + alto <= window.innerHeight - MARGEN_VENTANA;
      const cabeArriba = encimaDe >= MARGEN_VENTANA;
      let arriba = lado === 'arriba' ? encimaDe : debajo;
      if (lado === 'arriba' && !cabeArriba && cabeAbajo) arriba = debajo;
      if (lado === 'abajo' && !cabeAbajo && cabeArriba) arriba = encimaDe;
      caja.style.left = `${Math.round(izquierda)}px`;
      caja.style.top = `${Math.round(Math.max(MARGEN_VENTANA, arriba))}px`;
      caja.style.visibility = 'visible';
    };
    colocar();
    window.addEventListener('scroll', colocar, true);
    window.addEventListener('resize', colocar);
    return () => {
      window.removeEventListener('scroll', colocar, true);
      window.removeEventListener('resize', colocar);
    };
  }, [visible, alineacion, lado, texto]);

  return (
    <span
      ref={raiz}
      className={`${/\b(absolute|fixed|sticky)\b/.test(className) ? '' : 'relative'} inline-flex ${className}`}
      onMouseEnter={() => setEncima(true)}
      onMouseLeave={() => setEncima(false)}
      onFocus={(evento) => { if (focoDeTeclado(evento.target)) setEnfocado(true); }}
      onBlur={() => setEnfocado(false)}
      onClick={(evento) => {
        // Con `aislar`, el clic no sube a la tarjeta que lo contiene (p. ej. una tarjeta que navega al pulsarla).
        if (aislar) evento.stopPropagation();
        if (comoEtiqueta) {
          // Un botón de solo icono ejecuta su acción: el globo ya cumplió su función y no se queda fijo tapando lo que abre.
          setEncima(false);
          setEnfocado(false);
          setFijo(false);
          return;
        }
        setFijo((valor) => !valor);
      }}
    >
      {children({ 'aria-describedby': visible ? id : undefined, ...(comoEtiqueta ? { 'aria-label': texto } : {}) })}
      {visible && createPortal(
        <span
          ref={globo}
          id={id}
          role="tooltip"
          style={{ position: 'fixed', left: 0, top: 0, visibility: 'hidden' }}
          className="pointer-events-none z-[100] w-max max-w-[17rem] rounded-lg bg-slate-900 px-3 py-2 text-left text-xs font-medium leading-snug text-white shadow-lg fx-texto"
        >
          {texto}
        </span>,
        document.body,
      )}
    </span>
  );
}

/** Icono «i» con su globo: la explicación de un bloque sin gastar espacio en pantalla. */
export function IconoInfo({ texto, etiqueta, alineacion = 'izquierda' }) {
  return (
    <GloboInfo texto={texto} alineacion={alineacion} aislar>
      {(propiedades) => (
        <button
          type="button"
          aria-label={etiqueta}
          {...propiedades}
          className="flex h-5 w-5 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-cyan-700 focus-visible:text-cyan-700"
        >
          <Info className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </GloboInfo>
  );
}
