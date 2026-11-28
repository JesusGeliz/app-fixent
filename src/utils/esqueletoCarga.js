// Regla única de los esqueletos de carga de Fixent (RD-066).
//   · Un esqueleto solo aparece si la carga tarda más de RETARDO_ESQUELETO_MS: una carga rápida no parpadea.
//   · Una vez que aparece, se queda al menos MINIMO_ESQUELETO_MS: no se muestra y se quita en un instante.
// El control no depende de React ni del reloj real (se le inyectan `ahora`, `programar` y `cancelar`), de modo que
// la regla se prueba con tiempos simulados (tests/esqueleto). El hook `useEsqueleto` solo lo conecta a un componente.

export const RETARDO_ESQUELETO_MS = 200;
export const MINIMO_ESQUELETO_MS = 500;

/**
 * Fase de una carga, a partir de si hay datos pendientes y de si el esqueleto ya está a la vista.
 *   'listo'     → los datos están: se muestra el contenido.
 *   'espera'    → se carga, pero aún no pasaron 200 ms: no se muestra nada (ni esqueleto ni un vacío engañoso).
 *   'esqueleto' → se muestra el esqueleto (cargando, o ya cargado pero todavía dentro de su mínimo de 0,5 s).
 */
export const faseDeCarga = (cargando, esqueletoVisible) => {
  if (esqueletoVisible) return 'esqueleto';
  return cargando ? 'espera' : 'listo';
};

/**
 * Crea el control temporal de un esqueleto.
 * @param {object} opciones
 * @param {(visible: boolean) => void} opciones.alCambiar  Se llama solo desde un temporizador (nunca de forma síncrona).
 * @param {number} [opciones.retardoMs]
 * @param {number} [opciones.minimoMs]
 * @param {() => number} [opciones.ahora]
 * @param {(fn: () => void, ms: number) => unknown} [opciones.programar]
 * @param {(id: unknown) => void} [opciones.cancelar]
 * @returns {{ actualizar: (cargando: boolean) => void, detener: () => void, visible: () => boolean }}
 */
export function crearControlEsqueleto({
  alCambiar,
  retardoMs = RETARDO_ESQUELETO_MS,
  minimoMs = MINIMO_ESQUELETO_MS,
  ahora = Date.now,
  programar = (fn, ms) => setTimeout(fn, ms),
  cancelar = (id) => clearTimeout(id),
}) {
  let visible = false;
  let visibleDesde = 0;
  let temporizador = null;

  const detener = () => {
    if (temporizador !== null) cancelar(temporizador);
    temporizador = null;
  };

  const actualizar = (cargando) => {
    detener();
    if (cargando) {
      // Si el esqueleto ya está a la vista (volvió a cargar antes de quitarlo), sigue donde está.
      if (visible) return;
      temporizador = programar(() => {
        temporizador = null;
        visible = true;
        visibleDesde = ahora();
        alCambiar(true);
      }, retardoMs);
      return;
    }
    // Terminó de cargar: si nunca se vio, no hay nada que quitar; si se vio, se completa su mínimo.
    if (!visible) return;
    const falta = Math.max(0, visibleDesde + minimoMs - ahora());
    temporizador = programar(() => {
      temporizador = null;
      visible = false;
      alCambiar(false);
    }, falta);
  };

  return { actualizar, detener, visible: () => visible };
}
