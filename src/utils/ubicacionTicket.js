// Ubicación de un ticket. Un ticket con etiqueta QR hereda sede, piso, zona y equipo de ella; un
// ticket sin etiqueta («Nuevo ticket» con ubicación manual) guarda lo que declaró quien lo registró
// en `Ubicacion_Manual`. Esta es la única definición de cómo se resuelve, para toda la app.
import { codigoQR } from './idCorto';

export const sinEtiqueta = (ticket) => !ticket?.ID_QR;

/**
 * Devuelve la etiqueta QR del ticket (tal cual) o, si se reportó sin etiqueta, un objeto con
 * `Sede`, `Piso`, `Zona`, `Equipo` (si lo indicaron) y `manual: true`. `null` si no se puede resolver.
 */
export const ubicacionDeTicket = (ticket, ubicaciones = []) => {
  if (ticket?.ID_QR) return ubicaciones.find((u) => u.id === ticket.ID_QR) ?? null;
  const manual = ticket?.Ubicacion_Manual;
  if (!manual) return null;
  return { Sede: manual.Sede, Piso: manual.Piso, Zona: manual.Zona, Equipo: manual.Equipo || undefined, manual: true };
};

/** «QR-0003» para una etiqueta; «Sin etiqueta» para una ubicación declarada a mano. */
export const codigoUbicacion = (ubicacion, idioma = 'es') => {
  if (!ubicacion) return '';
  return ubicacion.manual ? (idioma === 'es' ? 'Sin etiqueta' : 'No label') : codigoQR(ubicacion);
};
