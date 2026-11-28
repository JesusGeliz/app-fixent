// «Requieren atención ahora» (RD-033): lista dinámica de ASUNTOS de distintos tipos, no solo tickets.
// Todo se deriva de datos reales; el orden es el tiempo que lleva esperando (de mayor a menor) y
// ningún tipo pesa más que otro: si está en la lista, es importante. Función pura.
//
// Tipos:
//   ticket        un ticket abierto con SLA vencido, sin técnico tras el umbral, bloqueado o pausado demasiado; un servicio
//                 agendado con la hora vencida sin iniciar o próximo a su hora sin técnico (RD-098); o la tercera falla (o más)
//                 del mismo activo en 90 días (RD-107), que se apaga sola cuando el ticket se cierra
//   especialidad  una especialidad sin técnicos activos (los tickets de esa categoría no se pueden asignar)
//   tecnicoLibre  un técnico en jornada sin tickets abiertos mientras hay tickets sin técnico

import { aMilis, desdeCuandoEspera, estaAbierto, programadoPara, sinTecnicoEnEspera, slaVencido } from './metricasTickets';
import { servicioProximoSinTecnico, visitaVencida } from './puntualidad';
import { cubreEspecialidad } from './especialidadesTecnico';
import { reincidenciasAbiertas } from './reincidencia';

const MS_MIN = 60000;

/** Una pausa (no un bloqueo) entra a la lista cuando supera este tiempo. Los bloqueos entran de inmediato. */
export const UMBRAL_PAUSA_MIN = 240;

/**
 * @param {{ tickets: object[], especialidades: object[], personal: object[], jornadaPorTecnico: Map<string, { estado: string, desde: number|null }>, ahora: number, umbrales: { sinAsignarMin: number, toleranciaMin?: number } }} entrada
 * @returns {Array<{ clave: string, tipo: string, esperaMs: number|null, [dato: string]: unknown }>}
 */
export const asuntosDeAtencion = ({ tickets, especialidades, personal, jornadaPorTecnico, ahora, umbrales }) => {
  const asuntos = [];
  // Una sola pasada por los tickets para todos los activos: ID de ticket abierto → cuántas fallas lleva su activo en 90 días.
  const reincidencias = reincidenciasAbiertas(tickets, ahora);

  tickets.filter(estaAbierto).forEach((ticket) => {
    const creado = aMilis(ticket.Creado_En);
    const desdeSuspension = aMilis(ticket.Suspension_Desde);
    const motivos = [];
    const esperas = [];
    if (slaVencido(ticket, especialidades, ahora)) {
      motivos.push('sla');
      esperas.push(ahora - creado);
    }
    // Un servicio agendado no tiene SLA: su plazo es la hora programada más la tolerancia (RD-098).
    if (visitaVencida(ticket, ahora, umbrales.toleranciaMin)) {
      motivos.push('horaVencida');
      esperas.push(ahora - programadoPara(ticket));
    }
    if (servicioProximoSinTecnico(ticket, ahora, umbrales.toleranciaMin)) motivos.push('proximoSinTecnico');
    // «Sin técnico» cuenta desde cuándo espera (un servicio agendado, desde su hora; no desde que se creó).
    if (sinTecnicoEnEspera(ticket, ahora, umbrales.sinAsignarMin)) {
      motivos.push('sinTecnico');
      esperas.push(ahora - desdeCuandoEspera(ticket));
    }
    if (ticket.Suspension_Tipo === 'BLOQUEO') {
      motivos.push('bloqueo');
      if (desdeSuspension) esperas.push(ahora - desdeSuspension);
    } else if (ticket.Suspension_Tipo && desdeSuspension && ahora - desdeSuspension >= UMBRAL_PAUSA_MIN * MS_MIN) {
      motivos.push('pausa');
      esperas.push(ahora - desdeSuspension);
    }
    // Repetir la falla de un activo pide mirar la causa, no solo repararlo otra vez (RD-107). El aviso es del ticket abierto.
    const repeticiones = reincidencias.get(ticket.id);
    if (repeticiones) {
      motivos.push('reincidencia');
      const desde = desdeCuandoEspera(ticket);
      if (desde > 0) esperas.push(ahora - desde);
    }
    if (motivos.length === 0) return;
    asuntos.push({ clave: `ticket:${ticket.id}`, tipo: 'ticket', ticket, motivos, esperaMs: Math.max(0, ...esperas), ...(repeticiones ? { repeticiones } : {}) });
  });

  const tecnicosActivos = personal.filter((p) => (p.rol || 'tecnico') === 'tecnico' && p.estado === 'Activo');

  especialidades.forEach((especialidad) => {
    if (tecnicosActivos.some((p) => cubreEspecialidad(p, especialidad))) return;
    const pendientes = tickets
      .filter((t) => estaAbierto(t) && t.ID_Categoria_Falla === especialidad.id)
      .map((t) => desdeCuandoEspera(t))
      .filter(Boolean);
    asuntos.push({
      clave: `especialidad:${especialidad.id}`,
      tipo: 'especialidad',
      especialidad,
      abiertos: pendientes.length,
      esperaMs: pendientes.length ? Math.max(0, ahora - Math.min(...pendientes)) : null,
    });
  });

  // Un técnico libre solo es un asunto si hay trabajo que darle: tickets abiertos sin técnico.
  const hayReportesSinTecnico = tickets.some((t) => estaAbierto(t) && !t.ID_Tecnico);
  if (hayReportesSinTecnico) {
    tecnicosActivos.forEach((tecnico) => {
      const jornada = jornadaPorTecnico.get(tecnico.id);
      if (jornada?.estado !== 'activo') return;
      const propios = tickets.filter((t) => t.ID_Tecnico === tecnico.id);
      if (propios.some(estaAbierto)) return;
      // Libre desde que empezó su jornada o desde su último movimiento conocido, lo que ocurra después.
      const libreDesde = Math.max(jornada.desde ?? 0, ...propios.flatMap((t) => [aMilis(t.Cancelado_En), aMilis(t.Cerrado_En)]));
      asuntos.push({
        clave: `tecnicoLibre:${tecnico.id}`,
        tipo: 'tecnicoLibre',
        tecnico,
        esperaMs: libreDesde ? Math.max(0, ahora - libreDesde) : null,
      });
    });
  }

  return asuntos.sort((a, b) => (b.esperaMs ?? -1) - (a.esperaMs ?? -1));
};
