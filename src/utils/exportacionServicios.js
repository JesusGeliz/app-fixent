// Datos de un servicio en campo para la exportación administrativa (RD-100). Funciones puras, sin Firebase ni navegador: la
// pantalla pone las etiquetas en español o inglés y arma el archivo; aquí solo se decide qué valor lleva cada celda.
//
// Las columnas de servicio van AL FINAL de la tabla de tickets y solo existen cuando la empresa tiene algún servicio: quien ya
// usa el archivo en Excel (tablas dinámicas, fórmulas por posición) no ve moverse ninguna columna, y quien no usa servicios en
// campo no ve columnas vacías.

import { aMilis, programadoPara } from './metricasTickets.js';
import { esServicioEnCampo } from './servicioCampo.js';
import { puntualidadDeVisita, tiempoDeViaje, visitaVencida, TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN } from './puntualidad.js';

/** ¿La empresa tiene algún servicio en campo? Decide si el archivo lleva las columnas de servicio (se mira todo, sin filtros). */
export const hayServiciosEnCampo = (tickets) => Array.isArray(tickets) && tickets.some(esServicioEnCampo);

/**
 * Valores de la fila de un ticket para las columnas de servicio. Un ticket interno devuelve `{ servicio: false }` (celdas vacías
 * salvo «Tipo»). Un servicio devuelve:
 *  · `cliente`, `direccion`: texto tal como se escribió.
 *  · `programado`, `enCamino`: milisegundos o null.
 *  · `viajeMin`: minutos enteros entre «En camino» e «Iniciar tarea», o null.
 *  · `llegada`: 'aTiempo' | 'antes' | 'tarde' | null (null si todavía no se inició o no tiene hora); `minutos`: cuánto antes o tarde.
 *  · `plazoVencido`: hora más tolerancia pasadas, sin «En camino» ni inicio (la misma regla de Atención y de la Bandeja).
 */
export const datosDeServicio = (ticket, ahora, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) => {
  if (!esServicioEnCampo(ticket)) return { servicio: false };
  const llegada = puntualidadDeVisita(ticket, toleranciaMin);
  const viaje = tiempoDeViaje(ticket);
  return {
    servicio: true,
    cliente: ticket.Cliente ?? '',
    direccion: ticket.Direccion ?? '',
    programado: programadoPara(ticket) || null,
    enCamino: aMilis(ticket.En_Camino_En) || null,
    viajeMin: viaje === null ? null : Math.round(viaje),
    llegada: llegada ? llegada.estado : null,
    minutos: llegada ? llegada.minutos : null,
    plazoVencido: visitaVencida(ticket, ahora, toleranciaMin),
  };
};
