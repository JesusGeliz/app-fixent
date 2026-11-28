// Columnas «Cerrado» y «Causa de la falla» de la exportación administrativa (Auditoría Final, RD-111).
// Funciones puras, sin Firebase ni navegador. Solo hablan de lo que el ticket guardó: nunca inventan una hora ni una causa.
import { aMilis } from './metricasTickets';
import { CAUSA_NO_INDICADA, etiquetaCausa } from './cierreTarea';

/**
 * Qué lleva la fila de un ticket en las dos columnas de cierre.
 *  · `cerradoMs`: `Cerrado_En` (sello del servidor, RN-401) solo si el ticket está «Cerrado»; 0 si no lo está o si es un
 *    cierre anterior al cierre con evidencia, que no guardó esa hora (la celda queda vacía, no se calcula otra).
 *  · `causa`: texto de la causa en el idioma pedido; «Sin indicar» si se cerró sin elegir una (igual que la Bandeja); vacío
 *    mientras el ticket no esté cerrado.
 */
export const datosDeCierre = (ticket, idioma) => {
  if (ticket?.Estado !== 'Cerrado') return { cerradoMs: 0, causa: '' };
  return {
    cerradoMs: aMilis(ticket.Cerrado_En),
    causa: etiquetaCausa(ticket.Causa_Falla || CAUSA_NO_INDICADA, idioma),
  };
};
