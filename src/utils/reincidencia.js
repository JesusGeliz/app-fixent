// Reincidencia: activos con fallas repetidas (RD-107). Funciones puras: sin Firebase ni navegador.
//
// Un «activo» es la pieza física que identifica una etiqueta QR: todo ticket con `ID_QR` habla de un activo. Un ticket sin
// etiqueta (ubicación declarada a mano) no tiene un activo fiable, porque su ubicación es texto libre que cada persona escribe
// distinto, y un servicio en campo ocurre en las instalaciones de un cliente: ninguno entra a este análisis.
//
// Una «falla» es un ticket de un activo que no se canceló. Un ticket cancelado no habla de una falla real (se cancela
// con justificación, por ejemplo un reporte repetido o equivocado), así que no cuenta.
//
// Se usa en dos lugares con la misma definición de falla:
//   · el aviso «3 tickets del mismo activo en 90 días» de «Requieren atención» (`reincidenciasAbiertas`), que mira los
//     últimos 90 días hasta ahora y solo marca los tickets que siguen abiertos;
//   · el bloque «Activos con fallas repetidas» de Estadísticas (`analizarReincidencia`), que analiza los tickets del
//     periodo elegido.
//
// MTTR y MTBF por activo se calculan solo con horas reales: `Cerrado_En` es el sello del servidor del cierre (RN-401). Un
// ticket cerrado sin esa hora (anterior al cierre con evidencia) no aporta a ninguna de las dos: nunca se inventa una hora.

import { aMilis, cerradoEn, estaAbierto } from './metricasTickets.js';
import { esServicioEnCampo } from './servicioCampo.js';
import { ubicacionDeTicket } from './ubicacionTicket.js';

const MS_DIA = 86400000;
const MS_MIN = 60000;

/** Días hacia atrás que mira el aviso de «Requieren atención». 90 es la ventana habitual de las guías de fallas repetidas. */
export const VENTANA_REINCIDENCIA_DIAS = 90;
/** Fallas del mismo activo, dentro de la ventana, a partir de las cuales se avisa en «Requieren atención». */
export const UMBRAL_AVISO_REINCIDENCIA = 3;
/** Fallas del mismo activo en el periodo a partir de las cuales Estadísticas lo lista: una repetición ya es una repetición. */
export const MINIMO_FALLAS_REPETIDAS = 2;
/** Activos que muestra el bloque de Estadísticas (los de más fallas). */
export const ACTIVOS_EN_BLOQUE = 5;

/** ¿El ticket cuenta como una falla de un activo? Con etiqueta QR, no es un servicio en campo, no está cancelado y tiene fecha. */
export const esFallaDeActivo = (ticket) =>
  Boolean(ticket?.ID_QR) && !esServicioEnCampo(ticket) && ticket.Estado !== 'Cancelado' && aMilis(ticket.Creado_En) > 0;

/** Agrupa las fallas por activo: Map ID de etiqueta → fallas de la más antigua a la más reciente (a igual hora, por ID). */
export const fallasPorActivo = (tickets = []) => {
  const grupos = new Map();
  tickets.filter(esFallaDeActivo).forEach((ticket) => {
    const lista = grupos.get(ticket.ID_QR);
    if (lista) lista.push(ticket);
    else grupos.set(ticket.ID_QR, [ticket]);
  });
  grupos.forEach((lista) => lista.sort((a, b) => aMilis(a.Creado_En) - aMilis(b.Creado_En) || String(a.id).localeCompare(String(b.id))));
  return grupos;
};

/**
 * Tickets abiertos que son la falla número `umbral` o más de su activo en los últimos `ventanaDias` días.
 * Devuelve un Map ID de ticket → cuántas fallas tiene el activo en esa ventana (incluida la del propio ticket).
 * Solo marca lo que sigue abierto: el aviso es para quien está atendiendo ahora, y se apaga solo al cerrar el ticket; el
 * historial completo vive en Estadísticas.
 */
export const reincidenciasAbiertas = (tickets, ahora, { ventanaDias = VENTANA_REINCIDENCIA_DIAS, umbral = UMBRAL_AVISO_REINCIDENCIA } = {}) => {
  const desde = ahora - ventanaDias * MS_DIA;
  const marcados = new Map();
  fallasPorActivo(tickets).forEach((fallas) => {
    const enVentana = fallas.filter((falla) => aMilis(falla.Creado_En) >= desde);
    if (enVentana.length < umbral) return;
    enVentana.filter(estaAbierto).forEach((falla) => marcados.set(falla.id, enVentana.length));
  });
  return marcados;
};

const promedio = (valores) => (valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null);

/**
 * Resumen de un activo a partir de sus fallas, ya ordenadas de la más antigua a la más reciente.
 * - MTTR (tiempo medio de reparación): promedio de cierre − creación en las fallas cerradas con hora de cierre. Es la misma
 *   medida de la «Resolución media» de Estadísticas, calculada por activo.
 * - MTBF (tiempo medio entre fallas): promedio del tiempo en que el activo estuvo sin fallar, desde el cierre de una falla
 *   hasta la creación de la siguiente. Una falla cerrada sin hora de cierre no deja medir su intervalo y se salta.
 */
export const resumenDeActivo = (fallas) => {
  const reparaciones = fallas
    .map((falla) => [aMilis(falla.Creado_En), cerradoEn(falla)])
    .filter(([creado, cerrado]) => cerrado > 0 && cerrado >= creado)
    .map(([creado, cerrado]) => (cerrado - creado) / MS_MIN);
  const intervalos = [];
  for (let i = 1; i < fallas.length; i += 1) {
    const cierreAnterior = cerradoEn(fallas[i - 1]);
    const creada = aMilis(fallas[i].Creado_En);
    if (cierreAnterior > 0 && creada >= cierreAnterior) intervalos.push((creada - cierreAnterior) / MS_MIN);
  }
  return {
    total: fallas.length,
    repetidas: Math.max(0, fallas.length - 1),
    abiertas: fallas.filter(estaAbierto).length,
    ultimaMs: aMilis(fallas[fallas.length - 1]?.Creado_En),
    mttrMin: promedio(reparaciones),
    reparaciones: reparaciones.length,
    mtbfMin: promedio(intervalos),
    intervalos: intervalos.length,
  };
};

/**
 * Analiza los tickets recibidos en un periodo (ya filtrados por periodo y por tipo).
 * Devuelve:
 * - `activos`: los activos con `MINIMO_FALLAS_REPETIDAS` fallas o más, del que más tiene al que menos (a igual número, el que
 *   falló más recientemente), cada uno con su etiqueta (`ubicacion`, null si se borró), MTTR y MTBF;
 * - `porEspecialidad`: por especialidad, cuántos de sus tickets de activos son una repetición (el segundo o posterior del
 *   mismo activo en el periodo) y el porcentaje; solo las que tienen alguna;
 * - `resumen`: fallas analizadas, repeticiones, activos con repeticiones y el porcentaje de fallas que son repetición.
 * Un periodo corto casi no encuentra repeticiones: la primera falla de un activo no se compara con lo anterior al periodo.
 */
export const analizarReincidencia = (tickets, { ubicaciones = [], sinEspecialidad = '' } = {}) => {
  const grupos = fallasPorActivo(tickets);
  const activos = [];
  const especialidades = new Map();
  let fallas = 0;
  let repeticiones = 0;
  grupos.forEach((lista, idQR) => {
    fallas += lista.length;
    repeticiones += lista.length - 1;
    lista.forEach((ticket, indice) => {
      const clave = ticket.Categoria_Nombre || sinEspecialidad;
      const fila = especialidades.get(clave) ?? { clave, total: 0, repetidas: 0 };
      fila.total += 1;
      if (indice > 0) fila.repetidas += 1;
      especialidades.set(clave, fila);
    });
    if (lista.length < MINIMO_FALLAS_REPETIDAS) return;
    activos.push({ idQR, ubicacion: ubicacionDeTicket(lista[0], ubicaciones), ...resumenDeActivo(lista) });
  });
  activos.sort((a, b) => b.total - a.total || b.ultimaMs - a.ultimaMs || String(a.idQR).localeCompare(String(b.idQR)));
  const porEspecialidad = [...especialidades.values()]
    .filter((fila) => fila.repetidas > 0)
    .map((fila) => ({ ...fila, porcentaje: Math.round((fila.repetidas / fila.total) * 100) }))
    .sort((a, b) => b.repetidas - a.repetidas || b.total - a.total || a.clave.localeCompare(b.clave));
  return {
    activos,
    porEspecialidad,
    resumen: { fallas, repeticiones, activos: activos.length, porcentaje: fallas > 0 ? Math.round((repeticiones / fallas) * 100) : null },
  };
};
