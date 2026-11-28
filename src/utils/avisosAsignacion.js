// Aviso al técnico cuando le asignan un servicio en campo (2E-iii, RD-103).
//
// Sin servidor (plan Spark) el aviso lo calcula la propia aplicación del técnico: compara lo que tenía asignado la última vez
// con lo que tiene ahora y avisa de lo que es nuevo. Por eso solo llega con la aplicación abierta —o al abrirla, si lo
// asignaron mientras estaba cerrada—; un aviso con la aplicación cerrada y un recordatorio antes de la hora piden servidor
// (Cloud Functions y Blaze, paso 8). Todo es puro (sin Firebase ni navegador): el almacén local se inyecta, igual que en las pruebas.
//
// Lo anotado en el dispositivo es el conjunto de tickets que el técnico ya tenía a su cargo y sin empezar. Se vuelve a anotar
// completo en cada cambio, de modo que un ticket que se le quita y se le devuelve vuelve a avisar.

import { esServicioEnCampo } from './servicioCampo';
import { aMilis, inicioDeDia } from './metricasTickets';
import { codigoTicket } from './idCorto';

/** `Origen_Asignacion` de un ticket que el propio técnico tomó de la Bandeja abierta: él lo hizo, no hay nada que avisarle. */
export const ORIGEN_TOMADO_POR_EL_TECNICO = 'TECNICO';

const MS_DIA = 86400000;

const clave = (uid) => `fixent:asignaciones-vistas:${uid}`;

/** Tickets a cargo de este técnico que aún no empieza (abiertos con su ID). */
export const asignadosSinEmpezar = (tickets, idTecnico) =>
  idTecnico ? tickets.filter((t) => t.Estado === 'Abierto' && t.ID_Tecnico === idTecnico) : [];

/** Lee lo anotado. `null` = no hay registro (primera vez en este dispositivo, o el almacén falló o está corrupto). */
export const leerVistos = (almacen, uid) => {
  try {
    const datos = JSON.parse(almacen?.getItem(clave(uid)) ?? 'null');
    return Array.isArray(datos) ? datos.filter((id) => typeof id === 'string') : null;
  } catch {
    return null;
  }
};

/** Anota lo visto; si el almacén falla se sigue sin él (el aviso tras recargar es una ayuda, no una garantía). */
export const guardarVistos = (almacen, uid, ids) => {
  try {
    almacen?.setItem(clave(uid), JSON.stringify(ids));
  } catch {
    // sin almacenamiento local: no hay nada más que hacer
  }
};

/**
 * Compara lo anotado con lo que el técnico tiene ahora.
 *  · `vistos === null` (primera vez): se anota todo lo actual y no se avisa de nada; avisar de golpe todo lo que ya tenía
 *    asignado sería ruido, y lo ve en «Mis tareas».
 *  · un servicio nuevo en su lista, que no tomó él mismo, es `nuevos`.
 * Solo los servicios en campo avisan: el aviso de los tickets internos no se pidió y cambiaría lo que ve toda empresa.
 * @returns {{ vistos: string[], nuevos: object[] }} `vistos` es lo que hay que anotar ahora.
 */
export const conciliarAsignaciones = ({ vistos, tickets, idTecnico }) => {
  const actuales = asignadosSinEmpezar(tickets, idTecnico);
  const ids = actuales.map((t) => t.id);
  if (vistos === null) return { vistos: ids, nuevos: [] };
  const conocidos = new Set(vistos);
  const nuevos = actuales.filter((t) =>
    !conocidos.has(t.id) && esServicioEnCampo(t) && t.Origen_Asignacion !== ORIGEN_TOMADO_POR_EL_TECNICO);
  return { vistos: ids, nuevos };
};

const NBSP = /[\u202f\u00a0]/g; // los espacios que Intl pone antes de «p. m.» o «PM» se vuelven un espacio normal

/** «hoy, 2:00 p. m.», «mañana, 9:00 a. m.», «vie, 28 nov, 9:00 a. m.» o «sin hora programada». Según el día del dispositivo. */
export const cuandoEsElServicio = (ticket, ahora, idioma = 'es') => {
  const es = idioma === 'es';
  const programado = aMilis(ticket.Programado_Para);
  if (!programado) return es ? 'sin hora programada' : 'no scheduled time';
  const lugar = es ? 'es-CO' : 'en-US';
  const hora = new Intl.DateTimeFormat(lugar, { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(programado)).replace(NBSP, ' ');
  const dias = Math.round((inicioDeDia(programado) - inicioDeDia(ahora)) / MS_DIA);
  const palabras = es ? { 0: 'hoy', 1: 'mañana', '-1': 'ayer' } : { 0: 'today', 1: 'tomorrow', '-1': 'yesterday' };
  const dia = palabras[dias]
    ?? new Intl.DateTimeFormat(lugar, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(programado)).replace(NBSP, ' ');
  return `${dia}, ${hora}`;
};

// La frase que dice dónde verlo va con espacios que no se parten, para que el aviso no la corte a la mitad («Lo / ves en…»).
// «2:00 p. m.» ya termina en punto: la frase no lleva un segundo.
const sinCortes = (frase) => frase.replace(/ /g, '\u00a0');
const TEXTOS = {
  es: {
    uno: 'Nuevo servicio asignado', varios: 'Nuevos servicios asignados',
    mensajeUno: (cliente, cuando) => `${cliente}, ${cuando}${cuando.endsWith('.') ? '' : '.'} ${sinCortes('Lo ves en Mis tareas.')}`,
    mensajeVarios: (n) => `${n} servicios nuevos. ${sinCortes('Los ves en Mis tareas.')}`,
    ahora: 'Justo ahora',
  },
  en: {
    uno: 'New service assigned', varios: 'New services assigned',
    mensajeUno: (cliente, cuando) => `${cliente}, ${cuando}${cuando.endsWith('.') ? '' : '.'} ${sinCortes('You can see it in My tasks.')}`,
    mensajeVarios: (n) => `${n} new services. ${sinCortes('You can see them in My tasks.')}`,
    ahora: 'Just now',
  },
};

/**
 * Aviso (español e inglés, con el formato de los toasts del panel) para los servicios nuevos. Si llegan varios a la vez, un
 * solo aviso que cuenta cuántos son en lugar de apilarlos; si llegan por separado mientras el aviso sigue en pantalla,
 * el aviso flotante los suma (`agrupar`).
 */
export const avisosDeAsignacion = ({ nuevos, ahora }) => {
  if (nuevos.length === 0) return [];
  const t = TEXTOS;
  const cliente = (ticket) => String(ticket.Cliente ?? '').trim() || codigoTicket(ticket);
  const uno = nuevos.length === 1;
  return [{
    tipo: 'operacion',
    titulo: { es: uno ? t.es.uno : t.es.varios, en: uno ? t.en.uno : t.en.varios },
    mensaje: uno
      ? { es: t.es.mensajeUno(cliente(nuevos[0]), cuandoEsElServicio(nuevos[0], ahora, 'es')), en: t.en.mensajeUno(cliente(nuevos[0]), cuandoEsElServicio(nuevos[0], ahora, 'en')) }
      : { es: t.es.mensajeVarios(nuevos.length), en: t.en.mensajeVarios(nuevos.length) },
    tiempo: { es: t.es.ahora, en: t.en.ahora },
    agrupar: {
      clave: 'servicioAsignado',
      titulo: () => ({ es: t.es.varios, en: t.en.varios }),
      mensaje: (n) => ({ es: t.es.mensajeVarios(n), en: t.en.mensajeVarios(n) }),
    },
  }];
};
