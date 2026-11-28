// Desplazamiento suave hacia el inicio de una zona con scroll (RD-067).
//
// Antes el botón «Volver arriba» delegaba en `scrollTo({ behavior: 'smooth' })` del navegador, cuya suavidad depende de
// la configuración del sistema operativo (en varios equipos sube de golpe). Aquí la curva y la duración las pone Fixent,
// así que se ve igual en todos los equipos, y se corta en cuanto la persona toca la rueda, la pantalla o el teclado.

/** Aceleración y frenado suaves (cúbica). `t` va de 0 a 1. */
export const suavizado = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
};

const DURACION_MINIMA_MS = 260;
const DURACION_MAXIMA_MS = 650;

/** Más distancia, más tiempo, pero siempre entre un cuarto y dos tercios de segundo. */
export const duracionPara = (distanciaPx) =>
  Math.round(Math.min(DURACION_MAXIMA_MS, Math.max(DURACION_MINIMA_MS, 220 + Math.abs(distanciaPx) * 0.12)));

/** Posición intermedia entre `desde` y `hasta` cuando han pasado `transcurridoMs` de `duracionMs`. */
export const posicionEn = (desde, hasta, transcurridoMs, duracionMs) =>
  desde + (hasta - desde) * suavizado(duracionMs <= 0 ? 1 : transcurridoMs / duracionMs);

const EVENTOS_QUE_CORTAN = ['wheel', 'touchstart', 'keydown', 'pointerdown'];

/**
 * Lleva `elemento.scrollTop` hasta `destino`. Sin `animar` (interruptor apagado o «reducir movimiento») salta directo.
 * Devuelve una función que cancela el desplazamiento. Las dependencias de tiempo se inyectan para poder probarlo.
 */
export function desplazarHasta(elemento, destino, { animar = true, ahora = () => performance.now(), pedirCuadro = (f) => requestAnimationFrame(f), cancelarCuadro = (i) => cancelAnimationFrame(i), escuchar = true } = {}) {
  if (!elemento) return () => {};
  const desde = elemento.scrollTop;
  if (!animar || Math.abs(destino - desde) < 2) {
    elemento.scrollTop = destino;
    return () => {};
  }
  const duracion = duracionPara(destino - desde);
  const inicio = ahora();
  let cuadro = 0;
  let activo = true;
  const detener = () => {
    activo = false;
    cancelarCuadro(cuadro);
    if (escuchar) EVENTOS_QUE_CORTAN.forEach((evento) => elemento.removeEventListener(evento, detener));
  };
  const paso = () => {
    if (!activo) return;
    const transcurrido = ahora() - inicio;
    elemento.scrollTop = posicionEn(desde, destino, transcurrido, duracion);
    if (transcurrido >= duracion) { detener(); return; }
    cuadro = pedirCuadro(paso);
  };
  if (escuchar) EVENTOS_QUE_CORTAN.forEach((evento) => elemento.addEventListener(evento, detener, { passive: true }));
  cuadro = pedirCuadro(paso);
  return detener;
}
