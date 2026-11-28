import { abiertoEnDia, cerradoEnDia, enProgresoEnDia, estaAbierto, estaBloqueado, sinTecnicoEnEspera } from './metricasTickets';
import { plazoVencido, servicioProximoSinTecnico } from './puntualidad';
import { esServicioEnCampo } from './servicioCampo';

// Las cuatro pestañas de la Bandeja de tickets y a cuál pertenece cada ticket. Una sola definición para la
// Bandeja y para quien necesita llevar a una persona «a la lista donde vive ese ticket» (acciones rápidas de Inicio).

export const FILTROS_BANDEJA = ['abierta', 'asignados', 'cerrados', 'todos'];

const esAbiertoSinAsignar = (t) => t.Estado === 'Abierto' && !t.ID_Tecnico;
const esAsignado = (t) => (t.Estado === 'Abierto' && Boolean(t.ID_Tecnico)) || t.Estado === 'En Progreso';
const esCerrado = (t) => t.Estado === 'Cerrado' || t.Estado === 'Cancelado';

export const PREDICADOS_BANDEJA = {
  abierta: esAbiertoSinAsignar,
  asignados: esAsignado,
  cerrados: esCerrado,
  todos: () => true,
};

/** Pestaña de la Bandeja en la que está un ticket («todos» si ninguna otra lo reclama). */
export const pestanaDeTicket = (ticket) =>
  ticket ? (['abierta', 'asignados', 'cerrados'].find((clave) => PREDICADOS_BANDEJA[clave](ticket)) ?? 'todos') : 'todos';

// ---- Filtro «Estado» de la Bandeja ----------------------------------------------------------------
// Las cifras de Inicio llevan a la Bandeja con uno de estos filtros puestos; la cifra y la lista salen de la
// misma función, así que siempre coinciden. Las variantes «Ayer» cuentan lo que ocurrió durante ese día.

// «slaVencido», «sinTecnico», «bloqueados» y «proximoSinTecnico» son los motivos de salud del saludo de Inicio (RD-063, RD-102): cada chip lleva a la Bandeja
// con el mismo criterio con el que se contó. Necesitan `contexto` = { especialidades, sinAsignarMin, toleranciaMin }.
export const ESTADOS_BANDEJA = ['abiertos', 'activos', 'enprogreso', 'cerrados', 'cerradosHoy', 'cancelados', 'abiertosAyer', 'enprogresoAyer', 'cerradosAyer', 'slaVencido', 'sinTecnico', 'bloqueados', 'proximoSinTecnico'];

export const coincideConEstado = (ticket, estado, ahora, contexto = {}) => {
  switch (estado) {
    case 'abiertos': return abiertoEnDia(ticket, 'hoy', ahora);
    case 'abiertosAyer': return abiertoEnDia(ticket, 'ayer', ahora);
    case 'activos': return estaAbierto(ticket);
    case 'enprogreso': return enProgresoEnDia(ticket, 'hoy', ahora);
    case 'enprogresoAyer': return enProgresoEnDia(ticket, 'ayer', ahora);
    case 'cerrados': return ticket.Estado === 'Cerrado';
    case 'cerradosHoy': return cerradoEnDia(ticket, 'hoy', ahora);
    case 'cerradosAyer': return cerradoEnDia(ticket, 'ayer', ahora);
    case 'cancelados': return ticket.Estado === 'Cancelado';
    case 'slaVencido': return plazoVencido(ticket, contexto.especialidades ?? [], ahora, contexto.toleranciaMin);
    case 'sinTecnico': return sinTecnicoEnEspera(ticket, ahora, contexto.sinAsignarMin ?? 0);
    case 'bloqueados': return estaBloqueado(ticket);
    case 'proximoSinTecnico': return servicioProximoSinTecnico(ticket, ahora, contexto.toleranciaMin);
    default: return true;
  }
};

// ---- Filtro «Tipo» de la Bandeja (RD-085) ---------------------------------------------------------
// 'SEDES' = trabajo en las sedes de la empresa; 'CAMPO' = servicio en las instalaciones de un cliente; vacío = todos.
export const TIPOS_BANDEJA = ['SEDES', 'CAMPO'];

export const coincideConTipo = (ticket, tipo) => !tipo || esServicioEnCampo(ticket) === (tipo === 'CAMPO');
