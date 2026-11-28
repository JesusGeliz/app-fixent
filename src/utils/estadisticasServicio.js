// Estadísticas de los servicios en campo (RD-101). Funciones puras, sin Firebase ni navegador: reciben los documentos, el
// instante actual y la tolerancia de puntualidad de la empresa.
//
// Un servicio agendado se mide por sus visitas, no por cuánto tardó la administración en crearlo: la puntualidad, el tiempo de
// viaje y la duración. Una visita pertenece al periodo por su hora programada (o por el día en que se creó, si no tiene hora):
// es la misma fecha de referencia de «desde cuándo espera» (`desdeCuandoEspera`).

import { desdeCuandoEspera, inicioDeDia } from './metricasTickets.js';
import { duracionDeVisita, desglosePuntualidad, tiempoDeViaje, TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN } from './puntualidad.js';
import { esServicioEnCampo } from './servicioCampo.js';

const MS_DIA = 86400000;

/** Tipos que Estadísticas deja elegir. «todos» es el valor por defecto y el único cuando la empresa no tiene servicios. */
export const TIPOS_ESTADISTICAS = ['todos', 'sedes', 'campo'];

/** Los tickets del tipo elegido: «sedes» (internos), «campo» (servicios) o todos. Cualquier otro valor se trata como «todos». */
export const filtrarPorTipo = (tickets, tipo) => {
  if (tipo === 'campo') return tickets.filter(esServicioEnCampo);
  if (tipo === 'sedes') return tickets.filter((ticket) => !esServicioEnCampo(ticket));
  return tickets;
};

/**
 * Los servicios cuya fecha de referencia cae en el periodo de `dias` días que termina el día de `ancla` (el mismo recorte que
 * `delPeriodo`: del inicio del primer día al final del último). Un servicio con hora cuenta en el día de su hora, aunque se
 * haya creado semanas antes; uno sin hora, en el día en que se creó.
 */
export const visitasDelPeriodo = (tickets, dias, ancla) => {
  const desde = inicioDeDia(ancla) - (dias - 1) * MS_DIA;
  const hasta = inicioDeDia(ancla) + MS_DIA;
  return tickets.filter((ticket) => {
    if (!esServicioEnCampo(ticket)) return false;
    const referencia = desdeCuandoEspera(ticket);
    return referencia >= desde && referencia < hasta;
  });
};

const promedio = (valores) => (valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null);

/**
 * Cifras de un conjunto de visitas: la puntualidad con su desglose, el tiempo de viaje medio (visitas con «En camino» e inicio;
 * la marca es opcional) y la duración media (visitas cerradas con inicio). Lo que no se puede medir es null, nunca 0.
 */
export const resumenDeVisitas = (visitas, ahora, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) => {
  const viajes = visitas.map(tiempoDeViaje).filter((minutos) => minutos !== null);
  const duraciones = visitas.map(duracionDeVisita).filter((minutos) => minutos !== null);
  return {
    total: visitas.length,
    puntualidad: desglosePuntualidad(visitas, ahora, toleranciaMin),
    viajeMin: promedio(viajes),
    muestrasViaje: viajes.length,
    duracionMin: promedio(duraciones),
    muestrasDuracion: duraciones.length,
  };
};
