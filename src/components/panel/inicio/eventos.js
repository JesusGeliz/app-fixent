import { Ban, CheckCircle2, Flag, PauseCircle, PlayCircle, Plus, Repeat, Truck, UserCheck, XCircle } from 'lucide-react';
import { motivoLegible } from '../../../utils/suspension';
import { etiquetaCausa } from '../../../utils/cierreTarea';

// Presentación común de los eventos de ticket (Novedades de Inicio, página Actividad y Seguimiento del ticket).

export const ICONO_EVENTO = {
  NUEVO: Plus, ASIGNADO: UserCheck, REASIGNADO: Repeat, INICIADO: PlayCircle, CERRADO: CheckCircle2,
  CANCELADO: XCircle, BLOQUEO: Ban, PAUSA: PauseCircle, REANUDADO: PlayCircle, IMPACTO: Flag, EN_CAMINO: Truck,
};
// Todos los eventos usan el mismo tono neutro (RD-067): el color queda reservado para lo realmente crítico y lo que
// pasó se lee por el icono y por el título, no por el color.
export const TONO_EVENTO = Object.fromEntries(Object.keys(ICONO_EVENTO).map((tipo) => [tipo, 'bg-slate-100 text-slate-600']));

// Patrón único (RD-067): el hecho primero, en pasado y empezando por «Ticket», y después la persona o el motivo.
const TEXTOS = {
  es: {
    NUEVO: (actor) => (actor ? `Ticket creado por ${actor}` : 'Ticket creado'),
    CERRADO: (actor) => (actor ? `Ticket cerrado por ${actor}` : 'Ticket cerrado'),
    CANCELADO: (actor) => (actor ? `Ticket cancelado por ${actor}` : 'Ticket cancelado'),
    REANUDADO: (actor) => (actor ? `Ticket reanudado por ${actor}` : 'Ticket reanudado'),
    ASIGNADO: (n, porTecnico) => (n ? (porTecnico ? `Ticket tomado por ${n}` : `Ticket asignado a ${n}`) : 'Ticket asignado'),
    INICIADO: (n) => (n ? `Ticket iniciado por ${n}` : 'Ticket iniciado'),
    EN_CAMINO: (n) => (n ? `Ticket en camino: ${n}` : 'Ticket en camino'),
    REASIGNADO: (antes, despues) => `Ticket reasignado${antes || despues ? `: ${antes ?? 'sin técnico'} → ${despues ?? 'sin técnico'}` : ''}`,
    IMPACTO: (antes, despues) => `Impacto: ${antes} → ${despues}`,
    PAUSA: (motivo, actor) => (actor ? `Ticket pausado por ${actor}` : `Ticket pausado${motivo ? `: ${motivo}` : ''}`),
    BLOQUEO: (motivo, actor) => (actor ? `Ticket bloqueado por ${actor}` : `Ticket bloqueado${motivo ? `: ${motivo}` : ''}`),
    reportadoPor: (n) => `Reportado por ${n}`, anonimo: 'Anónimo (QR público)', por: (n) => `Por ${n}`, auto: 'Automático', motivo: 'Motivo',
    causa: 'Causa', sinConexion: (fecha) => `Hecho sin conexión el ${fecha}; se registró al reconectar.`,
    impactos: { Bajo: 'Bajo', Medio: 'Medio', Alto: 'Alto', 'Crítico': 'Crítico' },
  },
  en: {
    NUEVO: (actor) => (actor ? `Ticket created by ${actor}` : 'Ticket created'),
    CERRADO: (actor) => (actor ? `Ticket closed by ${actor}` : 'Ticket closed'),
    CANCELADO: (actor) => (actor ? `Ticket cancelled by ${actor}` : 'Ticket cancelled'),
    REANUDADO: (actor) => (actor ? `Ticket resumed by ${actor}` : 'Ticket resumed'),
    ASIGNADO: (n, porTecnico) => (n ? (porTecnico ? `Ticket taken by ${n}` : `Ticket assigned to ${n}`) : 'Ticket assigned'),
    INICIADO: (n) => (n ? `Ticket started by ${n}` : 'Ticket started'),
    EN_CAMINO: (n) => (n ? `Ticket on the way: ${n}` : 'Ticket on the way'),
    REASIGNADO: (antes, despues) => `Ticket reassigned${antes || despues ? `: ${antes ?? 'no technician'} → ${despues ?? 'no technician'}` : ''}`,
    IMPACTO: (antes, despues) => `Impact: ${antes} → ${despues}`,
    PAUSA: (motivo, actor) => (actor ? `Ticket paused by ${actor}` : `Ticket paused${motivo ? `: ${motivo}` : ''}`),
    BLOQUEO: (motivo, actor) => (actor ? `Ticket blocked by ${actor}` : `Ticket blocked${motivo ? `: ${motivo}` : ''}`),
    reportadoPor: (n) => `Reported by ${n}`, anonimo: 'Anonymous (public QR)', por: (n) => `By ${n}`, auto: 'Automatic', motivo: 'Reason',
    causa: 'Cause', sinConexion: (fecha) => `Done offline on ${fecha}; recorded when the connection returned.`,
    impactos: { Bajo: 'Low', Medio: 'Medium', Alto: 'High', 'Crítico': 'Critical' },
  },
};

export const etiquetaMotivo = (idioma) => (TEXTOS[idioma] ?? TEXTOS.es).motivo;

const enMinuscula = (texto) => (texto ? texto.charAt(0).toLowerCase() + texto.slice(1) : '');

/**
 * Qué pasó, en una línea y siempre con el mismo patrón: «Ticket creado», «Ticket asignado a Ana», «Ticket iniciado por Ana»,
 * «Ticket pausado: descanso o alimentación», «Impacto: Medio → Crítico». Es el único vocabulario de eventos de la app
 * (Novedades, Actividad y Seguimiento del ticket).
 * Con `conActor` (Novedades, que no tiene línea aparte para «quién») el título dice quién lo hizo cuando se sabe:
 * «Ticket creado por Marta», «Ticket pausado por Ana». Sin dato, queda el título sin persona: nunca se inventa.
 */
export const textoDeEvento = (evento, idioma, { conActor = false } = {}) => {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const { tipo, ticket } = evento;
  const actor = conActor ? (evento.actor ?? null) : null;
  switch (tipo) {
    case 'ASIGNADO': return t.ASIGNADO(evento.tecnicoNuevo ?? ticket?.Tecnico_Nombre, evento.porTecnico === true);
    case 'INICIADO': return t.INICIADO(evento.actor ?? ticket?.Tecnico_Nombre);
    case 'EN_CAMINO': return t.EN_CAMINO(evento.actor ?? ticket?.Tecnico_Nombre);
    case 'REASIGNADO': return t.REASIGNADO(evento.tecnicoAnterior, evento.tecnicoNuevo);
    case 'IMPACTO': return t.IMPACTO(t.impactos[evento.impactoAnterior] ?? evento.impactoAnterior, t.impactos[evento.impactoNuevo] ?? evento.impactoNuevo);
    case 'BLOQUEO':
    case 'PAUSA': return t[tipo](enMinuscula(motivoLegible(evento.motivoCodigo ?? ticket?.Suspension_Motivo, idioma)), actor);
    case 'NUEVO':
    case 'CERRADO':
    case 'CANCELADO':
    case 'REANUDADO': return t[tipo](actor);
    default: return tipo;
  }
};

/**
 * Quién lo hizo: «Reportado por Marta», «Anónimo (QR público)», «Automático» o «Por Ana». Nada cuando el propio
 * título ya lo dice (quien empezó a trabajar, quien tomó el ticket) o cuando no hay dato.
 */
export const quienDeEvento = (evento, idioma) => {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  if (evento.tipo === 'NUEVO') return evento.actor ? t.reportadoPor(evento.actor) : t.anonimo;
  if (evento.tipo === 'INICIADO' || evento.tipo === 'EN_CAMINO' || evento.porTecnico) return null;
  if (evento.automatico) return t.auto;
  return evento.actor ? t.por(evento.actor) : null;
};

/** Lo que la persona escribió (detalle de una pausa o bloqueo, justificación de una cancelación), tal cual. */
export const motivoDeEvento = (evento) => {
  const texto = [evento.detalle, evento.motivo].find((x) => typeof x === 'string' && x.trim() !== '');
  return texto ? texto.trim() : null;
};

/** Causa de la falla indicada al cerrar: `{ etiqueta: 'Causa', texto: 'Desgaste normal' }`, o null si no se indicó. */
export const causaDeEvento = (evento, idioma) => {
  if (evento.tipo !== 'CERRADO' || !evento.causaCodigo) return null;
  return { etiqueta: (TEXTOS[idioma] ?? TEXTOS.es).causa, texto: etiquetaCausa(evento.causaCodigo, idioma) };
};

/** Aviso de un cierre hecho sin conexión (la hora del dispositivo, ya formateada en `fecha`), o null. */
export const avisoSinConexion = (evento, idioma, fecha) => {
  if (evento.tipo !== 'CERRADO' || !evento.declaradoMs || !fecha) return null;
  return (TEXTOS[idioma] ?? TEXTOS.es).sinConexion(fecha);
};
