// Salud de la empresa: una lectura rápida (cuatro estados) calculada solo con datos reales de
// tickets. Función pura: recibe los documentos, el instante actual y los umbrales de la empresa.
//
// Cuatro señales, todas del presente (la comparación con la semana anterior vive solo en Estadísticas):
//   1. Plazo vencido: tickets abiertos fuera de su plazo (el SLA de su especialidad o, en un servicio, la hora más la tolerancia).
//   2. Sin asignar: tickets abiertos sin técnico tras el tiempo configurado.
//   3. Bloqueadas: tickets abiertos detenidos por un bloqueo (no por una pausa).
//   4. Servicios próximos sin técnico: servicios en campo a menos de 24 horas, o recién pasados de hora, sin técnico (RD-102).
//      Un servicio agendado no cuenta como «sin asignar» hasta que llega su hora, así que sin esta señal Inicio podía decir
//      «todo en orden» con un servicio para dentro de dos horas sin nadie asignado.
// Cada señal pesa 0 (bien), 1 (atender) o 2 (grave); la suma decide el estado.

import { desdeCuandoEspera, estaAbierto, estaBloqueado, sinTecnicoEnEspera } from './metricasTickets';
import { plazoVencido, servicioProximoSinTecnico } from './puntualidad';
import { duracionCorta } from './formatoDuracion';

const MS_MIN = 60000;

export const ESTADOS_SALUD = ['orden', 'atencion', 'riesgo', 'critico'];

const gravedadPorConteo = (cantidad) => (cantidad >= 3 ? 2 : cantidad >= 1 ? 1 : 0);

/**
 * @param {{ tickets: object[], especialidades: object[], ahora: number, umbrales: { sinAsignarMin: number } }} entrada
 */
export const evaluarSalud = ({ tickets, especialidades, ahora, umbrales }) => {
  const abiertos = tickets.filter(estaAbierto);

  const vencidos = abiertos.filter((t) => plazoVencido(t, especialidades, ahora, umbrales.toleranciaMin));
  const vencidosCriticos = vencidos.filter((t) => t.Impacto === 'Crítico');

  const sinAsignar = abiertos.filter((t) => sinTecnicoEnEspera(t, ahora, umbrales.sinAsignarMin));
  const masAntiguoSinAsignarMin = sinAsignar.length
    ? Math.max(...sinAsignar.map((t) => (ahora - desdeCuandoEspera(t)) / MS_MIN))
    : 0;

  const bloqueadas = abiertos.filter(estaBloqueado);

  const proximosSinTecnico = abiertos.filter((t) => servicioProximoSinTecnico(t, ahora, umbrales.toleranciaMin));

  const senales = {
    sla: { cantidad: vencidos.length, criticos: vencidosCriticos.length, gravedad: gravedadPorConteo(vencidos.length) },
    sinAsignar: { cantidad: sinAsignar.length, masAntiguoMin: masAntiguoSinAsignarMin, gravedad: gravedadPorConteo(sinAsignar.length) },
    bloqueadas: { cantidad: bloqueadas.length, gravedad: gravedadPorConteo(bloqueadas.length) },
    proximosSinTecnico: { cantidad: proximosSinTecnico.length, gravedad: gravedadPorConteo(proximosSinTecnico.length) },
  };

  const puntaje = Object.values(senales).reduce((suma, senal) => suma + senal.gravedad, 0);
  let estado = 'orden';
  if (vencidosCriticos.length > 0 || puntaje >= 5) estado = 'critico';
  else if (puntaje >= 3) estado = 'riesgo';
  else if (puntaje >= 1) estado = 'atencion';

  return { estado, puntaje, senales, sinActividad: tickets.length === 0 };
};

// Frase bajo el saludo (RD-032): siempre con sujeto —«Tu operación…»— y una por estado, para que la
// lectura sea la misma todos los días y no «parpadee» mientras se trabaja.
const FRASES = {
  es: {
    orden: 'Tu operación va en orden',
    atencion: 'Tu operación necesita atención',
    riesgo: 'Tu operación está en riesgo',
    critico: 'Tu operación está en estado crítico',
    sinActividad: 'Tu operación está en calma: aún no hay tickets',
  },
  en: {
    orden: 'Your operation is on track',
    atencion: 'Your operation needs attention',
    riesgo: 'Your operation is at risk',
    critico: 'Your operation is in critical condition',
    sinActividad: 'Your operation is calm: no tickets yet',
  },
};

export const frasePara = (evaluacion, idioma = 'es') => {
  const textos = FRASES[idioma] ?? FRASES.es;
  return textos[evaluacion.sinActividad ? 'sinActividad' : evaluacion.estado];
};

const DETALLES = {
  es: {
    sla: (n) => `${n} ${n === 1 ? 'ticket tiene' : 'tickets tienen'} el plazo vencido`,
    sinAsignar: (n, minutos) => `${n} ${n === 1 ? 'ticket lleva' : 'tickets llevan'} más de ${duracionCorta(minutos)} sin técnico asignado`,
    bloqueadas: (n) => `${n} ${n === 1 ? 'ticket está bloqueado' : 'tickets están bloqueados'}`,
    proximosSinTecnico: (n) => `${n} ${n === 1 ? 'servicio próximo no tiene' : 'servicios próximos no tienen'} técnico asignado`,
    todoBien: 'Sin plazos vencidos, sin tickets esperando técnico ni bloqueos',
    sinActividad: 'Los indicadores aparecerán con el primer ticket',
  },
  en: {
    sla: (n) => `${n} ${n === 1 ? 'ticket is' : 'tickets are'} past ${n === 1 ? 'its' : 'their'} deadline`,
    sinAsignar: (n, minutos) => `${n} ${n === 1 ? 'ticket has' : 'tickets have'} waited over ${duracionCorta(minutos)} without an assigned technician`,
    bloqueadas: (n) => `${n} ${n === 1 ? 'ticket is' : 'tickets are'} blocked`,
    proximosSinTecnico: (n) => `${n} upcoming ${n === 1 ? 'service has' : 'services have'} no assigned technician`,
    todoBien: 'Nothing overdue, no tickets waiting for a technician, no blocks',
    sinActividad: 'Indicators will appear with the first ticket',
  },
};

export { duracionCorta };

/** Línea de detalle bajo el saludo: [{ clave, texto, gravedad }] en el orden en que se muestran. */
export const detallePara = (evaluacion, idioma = 'es', umbrales) => {
  const textos = DETALLES[idioma] ?? DETALLES.es;
  if (evaluacion.sinActividad) return [{ clave: 'sinActividad', texto: textos.sinActividad, gravedad: 0 }];
  const { sla, sinAsignar, bloqueadas, proximosSinTecnico } = evaluacion.senales;
  const partes = [];
  if (sla.cantidad > 0) partes.push({ clave: 'sla', texto: textos.sla(sla.cantidad), gravedad: sla.gravedad });
  if (sinAsignar.cantidad > 0) partes.push({ clave: 'sinAsignar', texto: textos.sinAsignar(sinAsignar.cantidad, umbrales.sinAsignarMin), gravedad: sinAsignar.gravedad });
  if (bloqueadas.cantidad > 0) partes.push({ clave: 'bloqueadas', texto: textos.bloqueadas(bloqueadas.cantidad), gravedad: bloqueadas.gravedad });
  if (proximosSinTecnico.cantidad > 0) partes.push({ clave: 'proximosSinTecnico', texto: textos.proximosSinTecnico(proximosSinTecnico.cantidad), gravedad: proximosSinTecnico.gravedad });
  if (partes.length === 0) partes.push({ clave: 'todoBien', texto: textos.todoBien, gravedad: 0 });
  return partes;
};
