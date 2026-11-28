// Puntualidad de los servicios en campo (RD-097). Un servicio agendado no tiene SLA por especialidad: se mide si el técnico
// llegó a la hora. «Llegó» es «Iniciar tarea» (`Iniciado_En`, hora del servidor, RN-401); «En camino» es solo un aviso, no
// cuenta como llegada. Funciones puras: reciben los documentos, el instante actual (`ahora`, en milisegundos) y la tolerancia de
// la empresa (`toleranciaMin`, 15, 30 o 60). Sin Firebase ni navegador.
//
// Regla (RD-085 b3): llegó a tiempo si inició hasta `toleranciaMin` minutos después de la hora programada. Llegar antes no se
// penaliza. Redondeo: «antes» se redondea hacia abajo (menos de 1 min antes se lee «a tiempo»); «tarde» hacia arriba (una
// llegada 15 min y 30 s después, con tolerancia de 15, se lee «16 min tarde», no «15 min tarde»).

import { aMilis, cerradoEn, estaAbierto, programadoPara, slaVencido } from './metricasTickets.js';
import { esServicioEnCampo } from './servicioCampo.js';
import { duracionCorta } from './formatoDuracion.js';

const MS_MIN = 60000;

export const TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN = 15;
/** Un servicio sin técnico se avisa cuando faltan menos de 24 horas para su hora programada (decisión de RD-097). */
export const HORIZONTE_SIN_TECNICO_MS = 24 * 3600000;

const toleranciaEnMs = (toleranciaMin) => (Number(toleranciaMin) > 0 ? Number(toleranciaMin) : TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) * MS_MIN;

/**
 * Cómo llegó el técnico a un servicio agendado: `{ estado: 'aTiempo' | 'antes' | 'tarde', minutos, puntual }`.
 * `minutos` es cuánto antes o cuánto tarde respecto de la hora programada (0 si llegó a tiempo). Devuelve null si el servicio no
 * tiene hora programada o todavía no se inició.
 */
export const puntualidadDeVisita = (ticket, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) => {
  const programado = programadoPara(ticket);
  const inicio = aMilis(ticket.Iniciado_En);
  if (!(programado > 0 && inicio > 0)) return null;
  const diferencia = inicio - programado;
  if (diferencia <= toleranciaEnMs(toleranciaMin)) {
    const antes = Math.floor(-diferencia / MS_MIN);
    return antes >= 1 ? { estado: 'antes', minutos: antes, puntual: true } : { estado: 'aTiempo', minutos: 0, puntual: true };
  }
  return { estado: 'tarde', minutos: Math.ceil(diferencia / MS_MIN), puntual: false };
};

const TEXTOS_PUNTUALIDAD = {
  es: {
    aTiempo: 'Llegó a tiempo',
    antes: (minutos) => `Llegó ${duracionCorta(minutos)} antes`,
    tarde: (minutos) => `Llegó ${duracionCorta(minutos)} tarde`,
  },
  en: {
    aTiempo: 'Arrived on time',
    antes: (minutos) => `Arrived ${duracionCorta(minutos)} early`,
    tarde: (minutos) => `Arrived ${duracionCorta(minutos)} late`,
  },
};

/** Texto de la llegada («Llegó a tiempo», «Llegó 12 min antes», «Llegó 20 min tarde»); cadena vacía si no hay llegada que describir. */
export const etiquetaPuntualidad = (puntualidad, idioma = 'es') => {
  if (!puntualidad) return '';
  const textos = TEXTOS_PUNTUALIDAD[idioma] ?? TEXTOS_PUNTUALIDAD.es;
  return puntualidad.estado === 'aTiempo' ? textos.aTiempo : textos[puntualidad.estado](puntualidad.minutos);
};

/** Minutos entre «En camino» y «Iniciar tarea», o null si falta alguna de las dos marcas (o si quedaron en orden inverso). */
export const tiempoDeViaje = (ticket) => {
  const salida = aMilis(ticket.En_Camino_En);
  const llegada = aMilis(ticket.Iniciado_En);
  if (!(salida > 0 && llegada >= salida)) return null;
  return (llegada - salida) / MS_MIN;
};

/** Minutos entre «Iniciar tarea» y el cierre de un servicio cerrado, o null si falta alguna de las dos marcas (RD-101). */
export const duracionDeVisita = (ticket) => {
  const inicio = aMilis(ticket.Iniciado_En);
  const cierre = cerradoEn(ticket);
  if (!(inicio > 0 && cierre >= inicio)) return null;
  return (cierre - inicio) / MS_MIN;
};

/**
 * ¿Pasó la hora programada más la tolerancia y el servicio sigue sin empezar ni haber salido? Es la «Hora vencida sin iniciar».
 * Un técnico que ya marcó «En camino» no se avisa aquí: ya avisó que viene (la llegada tarde se medirá al iniciar).
 */
export const visitaVencida = (ticket, ahora, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) => {
  const programado = programadoPara(ticket);
  return programado > 0
    && ticket.Estado === 'Abierto'
    && !ticket.En_Camino_En
    && ahora > programado + toleranciaEnMs(toleranciaMin);
};

/**
 * ¿Es un servicio abierto, sin técnico y a menos de 24 horas de su hora (o recién pasada, dentro de la tolerancia)? Pasada la
 * tolerancia ya lo cubre `visitaVencida`: así un servicio nunca aparece en las dos listas a la vez.
 */
export const servicioProximoSinTecnico = (ticket, ahora, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) => {
  const programado = programadoPara(ticket);
  return programado > 0
    && ticket.Estado === 'Abierto'
    && !ticket.ID_Tecnico
    && programado - ahora <= HORIZONTE_SIN_TECNICO_MS
    && ahora <= programado + toleranciaEnMs(toleranciaMin);
};

/**
 * ¿Pasó el plazo de este ticket abierto? Interno: venció el SLA de su especialidad. Servicio agendado: pasó su hora más la
 * tolerancia sin que el técnico haya salido ni empezado (`visitaVencida`). Un servicio sin hora no tiene plazo. Es la única
 * respuesta a «¿plazo vencido?»: la salud de Inicio, Atención, Estadísticas, el desempeño del equipo y el filtro de la Bandeja
 * la comparten, así que una cifra y la lista a la que lleva siempre coinciden.
 */
export const plazoVencido = (ticket, especialidades, ahora, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) =>
  esServicioEnCampo(ticket) ? visitaVencida(ticket, ahora, toleranciaMin) : slaVencido(ticket, especialidades, ahora);

/** ¿Es un servicio en campo con hora programada? Sin hora no hay puntualidad ni plazo que medir. */
export const esServicioAgendado = (ticket) => esServicioEnCampo(ticket) && programadoPara(ticket) > 0;

/**
 * Puntualidad de un conjunto de tickets, con el desglose: `{ total, puntuales, aTiempo, antes, tarde, sinLlegar, porcentaje }`.
 * Cuenta los servicios agendados que ya se iniciaron (según `puntualidadDeVisita`: `aTiempo`, `antes` o `tarde`) y los abiertos
 * cuya hora y tolerancia ya pasaron sin iniciar (`sinLlegar`): esos ya no pueden llegar a tiempo, y dejarlos fuera haría ver
 * mejor de lo real al técnico que no se presenta. `puntuales` es `aTiempo + antes` (llegar antes no se penaliza). `porcentaje`
 * es entero (0–100) o null si no hay servicios que medir. Un servicio cancelado sin haberse iniciado no cuenta, ni uno cuya
 * hora aún no llega.
 */
export const desglosePuntualidad = (tickets, ahora, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) => {
  const resultado = { total: 0, puntuales: 0, aTiempo: 0, antes: 0, tarde: 0, sinLlegar: 0, porcentaje: null };
  tickets.forEach((ticket) => {
    if (!esServicioAgendado(ticket)) return;
    const llegada = puntualidadDeVisita(ticket, toleranciaMin);
    if (llegada) {
      resultado.total += 1;
      resultado[llegada.estado] += 1;
      if (llegada.puntual) resultado.puntuales += 1;
    } else if (estaAbierto(ticket) && ahora > programadoPara(ticket) + toleranciaEnMs(toleranciaMin)) {
      resultado.total += 1;
      resultado.sinLlegar += 1;
    }
  });
  if (resultado.total > 0) resultado.porcentaje = Math.round((resultado.puntuales / resultado.total) * 100);
  return resultado;
};

/** Lo mismo que `desglosePuntualidad`, sin el desglose: `{ total, aTiempo, porcentaje }` (aquí `aTiempo` son los puntuales). */
export const porcentajePuntualidad = (tickets, ahora, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) => {
  const { total, puntuales, porcentaje } = desglosePuntualidad(tickets, ahora, toleranciaMin);
  return { total, aTiempo: puntuales, porcentaje };
};
