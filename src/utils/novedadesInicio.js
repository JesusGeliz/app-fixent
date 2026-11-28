// Novedades y actividad (RD-035): «qué me perdí». Los eventos se derivan de las marcas de tiempo reales de
// los tickets (nada simulado) y, en la página Actividad, también de la bitácora de auditoría.

import { aMilis, inicioDeDia } from './metricasTickets';

const MS_HORA = 3600000;
const MS_DIA = 86400000;

// En un empate de marca de tiempo manda el evento más «avanzado» del ticket.
const PRIORIDAD = { CERRADO: 6, CANCELADO: 5, BLOQUEO: 4, PAUSA: 3, INICIADO: 2, EN_CAMINO: 1.5, ASIGNADO: 1, NUEVO: 0 };

/**
 * Eventos de un ticket a partir de sus marcas de tiempo. Nuevo, iniciado y cerrado salen siempre; asignado,
 * cancelado, en camino y pausa/bloqueo se incluyen salvo que la bitácora de auditoría los aporte con más detalle.
 */
export const eventosDeTicket = (ticket, { conCambiosDeEstado = true } = {}) => {
  const eventos = [];
  const agregar = (tipo, marca) => {
    const ts = aMilis(marca);
    if (ts > 0) eventos.push({ clave: `${ticket.id}:${tipo}`, tipo, ts, ticket, idTicket: ticket.id });
  };
  agregar('NUEVO', ticket.Creado_En);
  agregar('INICIADO', ticket.Iniciado_En);
  if (ticket.Estado === 'Cerrado') agregar('CERRADO', ticket.Cerrado_En);
  if (conCambiosDeEstado) {
    if (ticket.ID_Tecnico) agregar('ASIGNADO', ticket.Asignado_En);
    // «En camino» (RD-095): solo existe en servicios en campo; si se reasigna, la marca se borra y con ella este evento.
    agregar('EN_CAMINO', ticket.En_Camino_En);
    agregar('CANCELADO', ticket.Cancelado_En);
    if (ticket.Suspension_Tipo) agregar(ticket.Suspension_Tipo === 'BLOQUEO' ? 'BLOQUEO' : 'PAUSA', ticket.Suspension_Desde);
  }
  return eventos;
};

/** Ventana de tiempo { desde, hasta } de un filtro rápido. Sin visita anterior registrada, «desde tu última visita» abarca 24 h. */
export const ventanaDeTiempo = (clave, { ahora, ultimaVisita }) => {
  const hoy = inicioDeDia(ahora);
  switch (clave) {
    case 'hora': return { desde: ahora - MS_HORA, hasta: ahora };
    case 'hoy': return { desde: hoy, hasta: ahora };
    case 'ayer': return { desde: hoy - MS_DIA, hasta: hoy };
    case '7': return { desde: hoy - 6 * MS_DIA, hasta: ahora };
    case '30': return { desde: hoy - 29 * MS_DIA, hasta: ahora };
    default: return { desde: ultimaVisita ?? ahora - MS_DIA, hasta: ahora };
  }
};

/** Un ticket aparece una sola vez, con su novedad más reciente dentro de la ventana. { items, total } */
export const novedadesEnVentana = (tickets, { desde, hasta }, maximo = 5) => {
  const todas = tickets
    .map((ticket) => eventosDeTicket(ticket)
      .filter((e) => e.ts >= desde && e.ts <= hasta)
      .sort((a, b) => b.ts - a.ts || PRIORIDAD[b.tipo] - PRIORIDAD[a.tipo])[0])
    .filter(Boolean)
    .sort((a, b) => b.ts - a.ts);
  return { items: todas.slice(0, maximo), total: todas.length };
};
