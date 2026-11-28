// Tendencia de Inicio (RD-037, RD-049): tickets recibidos y cerrados por hora del día elegido en Inicio
// (hoy o ayer) y una lectura de una frase construida solo con esas cifras reales. Funciones puras.
// Los periodos largos (7, 30, 90 días) viven en Estadísticas.

import { aMilis, cerradoEn, estaAbierto, rangoDeDia } from './metricasTickets';

const MS_HORA = 3600000;
export const MINIMO_HORAS_VISIBLES = 8;

/**
 * Cuenta por hora (24 barras) lo recibido y lo cerrado en el día elegido: «hoy» (de 00:00 a 24:00) o «ayer».
 * Un ticket se cuenta en el día en que se creó (hora local), y un cierre en el día en que se cerró.
 * @returns {{ puntos: Array<{ inicio: number, recibidos: number, cerrados: number }>, horasVisibles: number,
 *   recibidos: number, cerrados: number, abiertosDeLosQueEntraron: number }}
 */
export const tendencia = (tickets, dia, ahora) => {
  const { desde, hasta } = rangoDeDia(dia, ahora);
  const puntos = Array.from({ length: 24 }, (_, i) => ({ inicio: desde + i * MS_HORA, recibidos: 0, cerrados: 0 }));
  const indiceDe = (ms) => Math.min(23, Math.floor((ms - desde) / MS_HORA));

  const entraron = [];
  tickets.forEach((ticket) => {
    const creado = aMilis(ticket.Creado_En);
    if (creado >= desde && creado < hasta) {
      puntos[indiceDe(creado)].recibidos += 1;
      entraron.push(ticket);
    }
    const cerrado = cerradoEn(ticket);
    if (cerrado >= desde && cerrado < hasta) puntos[indiceDe(cerrado)].cerrados += 1;
  });

  // «Hoy» solo se dibuja hasta la hora actual (las horas que faltan no pueden tener datos), con un mínimo de ocho para que
  // de madrugada las pocas barras no queden gigantes; «ayer» es un día completo.
  const horasVisibles = dia === 'hoy' ? Math.min(24, Math.max(MINIMO_HORAS_VISIBLES, Math.floor((ahora - desde) / MS_HORA) + 1)) : 24;

  return {
    puntos,
    horasVisibles,
    recibidos: puntos.reduce((suma, p) => suma + p.recibidos, 0),
    cerrados: puntos.reduce((suma, p) => suma + p.cerrados, 0),
    abiertosDeLosQueEntraron: entraron.filter(estaAbierto).length,
  };
};

const VACIOS = {
  es: { hoy: 'Aún no hay tickets hoy', ayer: 'Ayer no hubo tickets' },
  en: { hoy: 'No tickets yet today', ayer: 'No tickets yesterday' },
};

/**
 * Una línea de alcance hecha solo con las cifras reales (RD-067): de los tickets recibidos, cuántos aún no se cierran.
 * «Aún no se cierran» es todo lo que no se ha cerrado ni cancelado (Abierto y En progreso); la palabra «abiertos» queda
 * para la tarjeta de cifras, que cuenta otra cosa (RD-067). El día lo dice el título del bloque.
 */
export const lecturaTendencia = (datos, periodo, idioma) => {
  const es = idioma === 'es';
  const { recibidos, cerrados, abiertosDeLosQueEntraron: pendientes } = datos;
  if (recibidos === 0 && cerrados === 0) return VACIOS[es ? 'es' : 'en'][periodo];
  if (recibidos === 0) {
    if (es) return periodo === 'hoy' ? 'No han entrado tickets nuevos' : 'No entraron tickets nuevos';
    return 'No new tickets came in';
  }
  if (recibidos === 1) {
    if (es) return pendientes === 1 ? 'El único ticket recibido en este periodo aún no se cierra' : 'El único ticket recibido en este periodo ya se cerró';
    return pendientes === 1 ? 'The only ticket received in this period is not closed yet' : 'The only ticket received in this period has been closed';
  }
  if (pendientes === recibidos) return es ? `Los ${recibidos} tickets recibidos en este periodo aún no se cierran` : `None of the ${recibidos} tickets received in this period has been closed yet`;
  if (pendientes === 0) return es ? `Los ${recibidos} tickets recibidos en este periodo ya se cerraron` : `All ${recibidos} tickets received in this period have been closed`;
  if (es) return `De los ${recibidos} tickets recibidos en este periodo, ${pendientes} ${pendientes === 1 ? 'aún no se cierra' : 'aún no se cierran'}`;
  return `Of the ${recibidos} tickets received in this period, ${pendientes} ${pendientes === 1 ? 'is' : 'are'} not closed yet`;
};
