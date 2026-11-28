// Reglas de saneamiento compartidas por el alta y la edición de etiquetas QR.
// Los límites replican los de firestore.rules (`ubicacionValida`).

// eslint-disable-next-line no-control-regex
export const CARACTERES_CONTROL = /[\u0000-\u001F\u007F]/g;

export const LIMITES_UBICACION = { Sede: 40, Piso: 40, Zona: 60, Equipo: 80 };
export const CLAVES_UBICACION = Object.keys(LIMITES_UBICACION);

export const sanearTexto = (valor, limite) =>
  valor.replace(CARACTERES_CONTROL, '').replace(/\s+/g, ' ').trim().slice(0, limite);
