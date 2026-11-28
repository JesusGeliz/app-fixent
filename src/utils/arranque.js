// Continuidad de la pantalla de arranque (RD-070). `index.html` muestra el logo con un barrido de luz antes de que se
// descargue la aplicación; cuando React la sustituye por `PantallaArranque`, la animación nueva empezaría de cero y el
// barrido «saltaría». Para que no se note, la nueva animación arranca en la misma fase en que iba la anterior.

/** Retraso negativo (ms) con el que una animación nueva arranca en la fase `tiempoMs` de un ciclo de `duracionMs`. */
export const retrasoDeFase = (tiempoMs, duracionMs) => {
  if (tiempoMs == null || duracionMs == null) return 0;
  const tiempo = Number(tiempoMs);
  const duracion = Number(duracionMs);
  if (!Number.isFinite(tiempo) || !Number.isFinite(duracion) || tiempo < 0 || duracion <= 0) return 0;
  return -(tiempo % duracion);
};

/**
 * Lee del documento la fase del barrido que ya está en pantalla (la de `index.html` o la de un `PantallaArranque` anterior);
 * 0 si no existe. Se descuenta el retraso de la animación: la de un `PantallaArranque` ya lleva uno negativo.
 */
export const faseDeArranque = (documento = globalThis.document) => {
  const animacion = documento?.querySelector?.('.fx-arranque-brillo > i')?.getAnimations?.()[0];
  const tiempos = animacion?.effect?.getComputedTiming?.();
  return retrasoDeFase(Number(animacion?.currentTime) - Number(tiempos?.delay ?? 0), tiempos?.duration);
};
