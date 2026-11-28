// Desempeño del equipo técnico para Estadísticas. Todo sale de los tickets reales de la
// empresa; una métrica sin datos suficientes se devuelve como null (la pantalla muestra «—»),
// nunca como un cero inventado. Función pura: recibe los documentos y el instante actual.

import { aMilis, delPeriodo, estaAbierto, minutosDeResolucion, sinHoraProgramada } from './metricasTickets';
import { desglosePuntualidad, plazoVencido } from './puntualidad';
import { visitasDelPeriodo } from './estadisticasServicio';
import { esServicioEnCampo } from './servicioCampo';
import { nombresDeEspecialidad } from './especialidadesTecnico';
import { idCortoPersonal } from './idCorto';

const MINIMO_PARA_COMPARAR = 5; // con menos tickets asignados, comparar técnicos es solo orientativo
const CONCENTRACION_ALTA = 0.5; // un técnico con más de la mitad de la carga, habiendo dos o más activos

// El resumen del periodo es una lista de alertas, una fila por alerta (RD-067), las más importantes primero: la calidad del dato,
// lo que pide una acción de la administración y, al final, el reparto de la carga. Ya no hay tope de tres: cada alerta que existe
// se muestra, y hay como máximo una por tipo.
const PRIORIDAD_NOTA = { pocosDatos: 0, vencidos: 1, bloqueados: 2, sinTecnico: 3, concentracion: 4, sinCarga: 5, equilibrado: 6 };

const promedio = (valores) => (valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null);

/**
 * Minutos entre que el ticket se asignó y el técnico empezó a trabajarlo (solo los ya iniciados y sin hora programada: un
 * servicio con hora se asigna con días de anticipación y su medida es la puntualidad, RD-101).
 */
export const minutosHastaIniciar = (tickets) =>
  tickets
    .filter(sinHoraProgramada)
    .map((t) => [aMilis(t.Asignado_En), aMilis(t.Iniciado_En)])
    .filter(([asignado, iniciado]) => asignado && iniciado && iniciado >= asignado)
    .map(([asignado, iniciado]) => (iniciado - asignado) / 60000);

/**
 * @returns {{ filas: object[], equipo: object, lectura: Array<{ clave: string, [dato: string]: unknown }> }}
 */
export const desempenoEquipo = ({ tickets, personal, especialidades, dias, ahora, ancla = ahora, toleranciaMin }) => {
  // El periodo termina el día de `ancla` (hoy, o ayer); lo «abierto ahora» y el SLA vencido siempre miran el presente.
  const delRango = delPeriodo(tickets, dias, ancla);
  const asignadosPeriodo = delRango.filter((t) => t.ID_Tecnico);
  const abiertosConTecnico = tickets.filter((t) => estaAbierto(t) && t.ID_Tecnico);

  // Un técnico dado de baja sigue apareciendo mientras tenga trabajo en el periodo o abierto.
  const conActividad = new Set([...asignadosPeriodo, ...abiertosConTecnico].map((t) => t.ID_Tecnico));
  const tecnicos = personal.filter((p) => (p.rol || 'tecnico') === 'tecnico' && (p.estado === 'Activo' || conActividad.has(p.id)));

  // Las visitas (servicios en campo) se asignan al periodo por su hora programada, no por cuándo se crearon (RD-101).
  const visitas = visitasDelPeriodo(tickets, dias, ancla);

  const total = asignadosPeriodo.length;
  const filas = tecnicos
    .map((p) => {
      const propios = asignadosPeriodo.filter((t) => t.ID_Tecnico === p.id);
      const abiertos = abiertosConTecnico.filter((t) => t.ID_Tecnico === p.id);
      const minutos = minutosHastaIniciar(propios);
      return {
        id: p.id,
        codigo: idCortoPersonal(p),
        nombre: p.nombre,
        especialidad: nombresDeEspecialidad(p),
        activo: p.estado === 'Activo',
        asignados: propios.length,
        participacion: total ? propios.length / total : 0,
        abiertos: abiertos.length,
        enCurso: abiertos.filter((t) => t.Estado === 'En Progreso').length,
        cerrados: propios.filter((t) => t.Estado === 'Cerrado').length,
        minutosHastaIniciar: promedio(minutos),
        // Resolución media: solo con tickets cerrados cuya hora de cierre se conoce (null si aún no hay ninguno).
        minutosResolucion: promedio(minutosDeResolucion(propios)),
        muestrasIniciar: minutos.length,
        slaVencidos: abiertos.filter((t) => plazoVencido(t, especialidades, ahora, toleranciaMin)).length,
        bloqueados: abiertos.filter((t) => t.Suspension_Tipo === 'BLOQUEO').length,
        puntualidad: desglosePuntualidad(visitas.filter((t) => t.ID_Tecnico === p.id), ahora, toleranciaMin),
      };
    })
    .sort((a, b) => b.asignados - a.asignados || String(a.nombre).localeCompare(String(b.nombre)));

  const sinTecnicoAbiertos = tickets.filter((t) => estaAbierto(t) && !t.ID_Tecnico).length;
  const equipo = {
    activos: filas.filter((f) => f.activo).length,
    asignados: total,
    abiertos: filas.reduce((suma, f) => suma + f.abiertos, 0),
    cerrados: filas.reduce((suma, f) => suma + f.cerrados, 0),
    slaVencidos: filas.reduce((suma, f) => suma + f.slaVencidos, 0),
    minutosHastaIniciar: promedio(minutosHastaIniciar(asignadosPeriodo)),
    sinTecnicoAbiertos,
    // Con las visitas sin técnico: una visita pasada de hora a la que no fue nadie también es una visita que no fue puntual.
    puntualidad: desglosePuntualidad(visitas, ahora, toleranciaMin),
    conServicios: tickets.some(esServicioEnCampo),
  };

  // «Resumen del periodo»: una lista de alertas para quien administra (nunca un ranking ni un juicio). Cada alerta lleva su cifra
  // y, cuando corresponde, los técnicos implicados con su propia cifra (`tecnicos: [{ id, nombre, cantidad? }]`).
  const lectura = [];
  const activos = filas.filter((f) => f.activo);
  if (total < MINIMO_PARA_COMPARAR) {
    lectura.push({ clave: 'pocosDatos', total });
  } else {
    const mayor = filas[0];
    if (activos.length >= 2 && mayor.participacion > CONCENTRACION_ALTA) {
      lectura.push({ clave: 'concentracion', porcentaje: Math.round(mayor.participacion * 100), tecnicos: [{ id: mayor.id, nombre: mayor.nombre, cantidad: mayor.asignados }] });
    }
    const sinCarga = activos.filter((f) => f.asignados === 0);
    if (sinCarga.length) lectura.push({ clave: 'sinCarga', cantidad: sinCarga.length, tecnicos: sinCarga.map((f) => ({ id: f.id, nombre: f.nombre })) });
  }
  const conVencidos = filas.filter((f) => f.slaVencidos > 0);
  if (conVencidos.length) lectura.push({ clave: 'vencidos', cantidad: equipo.slaVencidos, tecnicos: conVencidos.map((f) => ({ id: f.id, nombre: f.nombre, cantidad: f.slaVencidos })) });
  const conBloqueos = filas.filter((f) => f.bloqueados > 0);
  if (conBloqueos.length) lectura.push({ clave: 'bloqueados', cantidad: conBloqueos.reduce((suma, f) => suma + f.bloqueados, 0), tecnicos: conBloqueos.map((f) => ({ id: f.id, nombre: f.nombre, cantidad: f.bloqueados })) });
  if (sinTecnicoAbiertos > 0) lectura.push({ clave: 'sinTecnico', cantidad: sinTecnicoAbiertos, tecnicos: [] });
  if (!lectura.length) lectura.push({ clave: 'equilibrado' });
  lectura.sort((a, b) => PRIORIDAD_NOTA[a.clave] - PRIORIDAD_NOTA[b.clave]);

  return { filas, equipo, lectura };
};
