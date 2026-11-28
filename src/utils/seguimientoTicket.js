// Seguimiento de UN ticket: todo lo que le ha pasado, de lo más reciente a lo más antiguo, con qué ocurrió,
// cuándo, quién y por qué (motivo o detalle). Une las marcas de tiempo del propio ticket con la bitácora
// inmutable de auditoría. Si la bitácora no está disponible (rol sin permiso, error de lectura), el seguimiento
// se arma solo con las marcas del ticket: queda menos detallado, pero nunca vacío ni roto.

import { compararEventos, enriquecerEventoDeTicket, eventoDeAuditoria, nombreDePersonal } from './actividadInicio';
import { eventosDeTicket } from './novedadesInicio';

const ASIGNACIONES = new Set(['ASIGNADO', 'REASIGNADO']);
const SUSPENSIONES = new Set(['PAUSA', 'BLOQUEO']);

/**
 * @param {{ ticket: object, auditoria: object[]|null, personal?: object[] }} entrada
 *   `auditoria` null = bitácora no disponible. `personal` sirve para convertir un uid en nombre.
 * @returns {Array<{ clave, tipo, ts, actor, automatico, tecnicoNuevo, tecnicoAnterior, motivoCodigo, motivo, detalle, impactoAnterior, impactoNuevo, porTecnico }>}
 */
export const seguimientoDeTicket = ({ ticket, auditoria, personal = [] }) => {
  if (!ticket) return [];
  const nombreDe = nombreDePersonal(personal);
  const porId = new Map([[ticket.id, ticket]]);
  const deAuditoria = (auditoria ?? []).filter((r) => r.ID_Ticket === ticket.id).map((r) => eventoDeAuditoria(r, porId)).filter(Boolean);
  const hay = (grupo) => deAuditoria.some((e) => (grupo instanceof Set ? grupo.has(e.tipo) : e.tipo === grupo));

  // La bitácora manda cuando aporta ese tipo de cambio; las marcas del ticket cubren lo que ella no registra.
  const deTicket = eventosDeTicket(ticket, { conCambiosDeEstado: true })
    .filter((e) => !(ASIGNACIONES.has(e.tipo) && hay(ASIGNACIONES)))
    .filter((e) => !(e.tipo === 'CANCELADO' && hay('CANCELADO')))
    .filter((e) => !(e.tipo === 'EN_CAMINO' && hay('EN_CAMINO')))
    .filter((e) => !(SUSPENSIONES.has(e.tipo) && hay(SUSPENSIONES)))
    .map((e) => enriquecerEventoDeTicket(e, nombreDe));

  return [...deTicket, ...deAuditoria].sort(compararEventos);
};
