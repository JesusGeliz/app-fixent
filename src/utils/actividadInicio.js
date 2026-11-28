// Línea de tiempo de la página Actividad: todos los eventos de los tickets en una ventana de tiempo, de más
// reciente a más antiguo. Combina las marcas de tiempo de los tickets con la bitácora inmutable de auditoría
// (asignaciones, reasignaciones, cancelaciones, pausas, bloqueos, reanudaciones, cambios de impacto y «en camino»).

import { aMilis } from './metricasTickets';
import { eventosDeTicket } from './novedadesInicio';

const TIPO_DE_AUDITORIA = {
  ASIGNACION: 'ASIGNADO', REASIGNACION: 'REASIGNADO', CANCELACION: 'CANCELADO',
  PAUSA: 'PAUSA', BLOQUEO: 'BLOQUEO', REANUDACION: 'REANUDADO', IMPACTO: 'IMPACTO', EN_CAMINO: 'EN_CAMINO',
};

export const eventoDeAuditoria = (registro, ticketsPorId) => {
  const tipo = TIPO_DE_AUDITORIA[registro.Tipo];
  const ts = aMilis(registro.Creado_En);
  if (!tipo || !ts) return null;
  return {
    clave: `auditoria:${registro.id}`,
    tipo,
    ts,
    idTicket: registro.ID_Ticket,
    ticket: ticketsPorId.get(registro.ID_Ticket),
    tecnicoNuevo: registro.Tecnico_Nuevo_Nombre ?? null,
    tecnicoAnterior: registro.Tecnico_Anterior_Nombre ?? null,
    motivoCodigo: registro.Motivo_Codigo ?? null,
    impactoAnterior: registro.Impacto_Anterior ?? null,
    impactoNuevo: registro.Impacto_Nuevo ?? null,
    motivo: registro.Motivo ?? null,
    detalle: registro.Detalle ?? null,
    automatico: registro.Origen === 'AUTO',
    actor: registro.Actor_Nombre ?? null,
  };
};

// En un empate de marca de tiempo manda el evento más «avanzado» del ticket (un cierre va por encima de una pausa y esta por encima de un inicio).
const ORDEN_EMPATE = { CERRADO: 7, CANCELADO: 6, REANUDADO: 5, BLOQUEO: 4, PAUSA: 3, IMPACTO: 3, INICIADO: 2, EN_CAMINO: 1.5, REASIGNADO: 1, ASIGNADO: 1, NUEVO: 0 };

/**
 * Comparador «más reciente primero». Es total y no deja nada al azar: invertido da exactamente la lista al revés,
 * que es lo que muestra el control de orden.
 */
export const compararEventos = (a, b) => b.ts - a.ts || (ORDEN_EMPATE[b.tipo] ?? 0) - (ORDEN_EMPATE[a.tipo] ?? 0) || String(b.clave).localeCompare(String(a.clave));

/** Convierte un uid de Firebase Auth en el nombre de la persona del equipo (o null si no se conoce). */
export const nombreDePersonal = (personal = []) => {
  const nombres = new Map(personal.map((p) => [p.uidAuth, p.nombre]));
  return (uid) => (uid ? nombres.get(uid) ?? null : null);
};

/**
 * Completa un evento sacado de las marcas del ticket con lo que el propio ticket sabe: quién lo hizo y por qué
 * (motivo o detalle escrito por la persona, tal cual). Los eventos de la bitácora ya vienen completos.
 */
export const enriquecerEventoDeTicket = (evento, nombreDe) => {
  const ticket = evento.ticket;
  switch (evento.tipo) {
    case 'NUEVO': return { ...evento, actor: ticket.Reportante_Nombre || null };
    case 'ASIGNADO': return { ...evento, tecnicoNuevo: ticket.Tecnico_Nombre ?? null, automatico: ticket.Origen_Asignacion === 'AUTO', porTecnico: ticket.Origen_Asignacion === 'TECNICO', actor: nombreDe(ticket.Asignado_Por) };
    case 'INICIADO': return { ...evento, actor: nombreDe(ticket.Iniciado_Por) ?? ticket.Tecnico_Nombre ?? null };
    // Solo el técnico asignado marca «En camino» (las reglas lo exigen) y reasignar borra la marca: quien figura en el ticket es quien salió.
    case 'EN_CAMINO': return { ...evento, actor: ticket.Tecnico_Nombre ?? null };
    case 'CANCELADO': return { ...evento, motivo: ticket.Justificacion_Cancelacion ?? null, actor: nombreDe(ticket.Cancelado_Por) };
    // Quién cerró sale de `Cerrado_Por` (sin dato no se muestra persona); la causa y la hora declarada solo existen si se indicaron.
    // `declaradoMs` (hora del dispositivo) únicamente aparece si el cierre se hizo sin conexión; la hora oficial es la del servidor.
    case 'CERRADO': return { ...evento, actor: nombreDe(ticket.Cerrado_Por), causaCodigo: ticket.Causa_Falla ?? null, declaradoMs: aMilis(ticket.Cerrado_Declarado_En) || null };
    case 'PAUSA':
    case 'BLOQUEO': return { ...evento, motivoCodigo: ticket.Suspension_Motivo ?? null, detalle: ticket.Suspension_Detalle ?? null, actor: nombreDe(ticket.Suspension_Por) ?? ticket.Tecnico_Nombre ?? null };
    default: return evento;
  }
};

/**
 * @param {{ tickets: object[], auditoria: object[]|null, desde: number, hasta: number, personal?: object[], orden?: 'reciente'|'antiguo' }} entrada
 *   `auditoria` null = la bitácora no está disponible: los cambios se derivan de las marcas de los tickets.
 *   Por defecto de lo más reciente a lo más antiguo; `orden: 'antiguo'` lo invierte.
 */
export const lineaDeTiempo = ({ tickets, auditoria, desde, hasta, personal = [], orden = 'reciente' }) => {
  const porId = new Map(tickets.map((t) => [t.id, t]));
  const nombreDe = nombreDePersonal(personal);
  const deTickets = tickets
    .flatMap((t) => eventosDeTicket(t, { conCambiosDeEstado: auditoria === null }))
    .map((e) => enriquecerEventoDeTicket(e, nombreDe));
  const deAuditoria = (auditoria ?? []).map((r) => eventoDeAuditoria(r, porId)).filter(Boolean);
  return [...deTickets, ...deAuditoria]
    .filter((e) => e.ts >= desde && e.ts <= hasta)
    .sort((a, b) => (orden === 'antiguo' ? compararEventos(b, a) : compararEventos(a, b)));
};
