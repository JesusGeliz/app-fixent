// Agenda de servicios en campo (RD-099): qué visitas tiene cada técnico en un día o en una semana. Funciones puras: reciben los
// tickets, el personal y el instante actual y devuelven lo que la pantalla dibuja. Sin Firebase ni navegador.
//
// Convenciones:
//  · Los días y las semanas se cuentan en la hora local del dispositivo, igual que el formulario que agenda el servicio
//    (`leerProgramado`), de modo que una visita puesta «el jueves a las 8:00 p. m.» cae en el jueves que la persona ve.
//  · La semana empieza el lunes (decisión de RD-099; ver `PRIMER_DIA_SEMANA`).
//  · Solo entran los servicios en campo con hora programada. Un servicio cancelado no ocupa al técnico y queda fuera; uno
//    cerrado sí entra: la agenda también muestra cómo fue el día.
//  · Con una especialidad elegida se muestran los técnicos que la trabajan (y quienes tienen una visita de ella), con TODAS sus
//    visitas: ocultar las de otra especialidad haría ver libre a un técnico que está ocupado a esa hora.

import { aMilis, programadoPara } from './metricasTickets.js';
import { esServicioEnCampo, estaEnCamino } from './servicioCampo.js';
import { cubreEspecialidad } from './especialidadesTecnico.js';
import { puntualidadDeVisita, visitaVencida, TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN } from './puntualidad.js';

export const MODOS_AGENDA = ['dia', 'semana'];
export const DIAS_SEMANA = 7;
/**
 * Primer día de la semana de la Agenda: 1 = lunes, 0 = domingo. Es una decisión, no una norma: el estándar de configuración
 * regional (CLDR) fija el domingo para Colombia y ISO 8601 el lunes; se eligió el lunes para que los días de trabajo queden
 * seguidos y el fin de semana al final (RD-099). Cambiarlo es cambiar este número y las fechas de `tests/campo/agenda.test.js`.
 */
export const PRIMER_DIA_SEMANA = 1;
/** Identificador de la fila de servicios que todavía no tienen técnico. */
export const FILA_SIN_TECNICO = '__sin_tecnico__';

/** Medianoche local del día al que pertenece `milis`. */
export const inicioDeDiaLocal = (milis) => {
  const fecha = new Date(milis);
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()).getTime();
};

/** Medianoche local `dias` días después (o antes, si es negativo) del día de `milis`. Se mueve por calendario, no por 24 h. */
const sumarDias = (milis, dias) => {
  const fecha = new Date(milis);
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias).getTime();
};

/** Primer día (medianoche local) de la semana a la que pertenece `milis`: el lunes, según `PRIMER_DIA_SEMANA`. */
export const inicioDeSemanaLocal = (milis) => {
  const dia = new Date(milis).getDay(); // 0 = domingo
  return sumarDias(milis, -((dia - PRIMER_DIA_SEMANA + DIAS_SEMANA) % DIAS_SEMANA));
};

/**
 * Periodo que muestra la agenda: `{ modo, desde, hasta, dias }`. `desde` incluido y `hasta` excluido; `dias` es la lista de
 * días (`{ desde, hasta }`) en que se divide: uno en modo «dia», siete (del primer día de la semana en adelante) en «semana».
 */
export const rangoDeAgenda = (modo, ancla) => {
  const semanal = modo === 'semana';
  const desde = semanal ? inicioDeSemanaLocal(ancla) : inicioDeDiaLocal(ancla);
  const cantidad = semanal ? DIAS_SEMANA : 1;
  const dias = Array.from({ length: cantidad }, (_, indice) => ({ desde: sumarDias(desde, indice), hasta: sumarDias(desde, indice + 1) }));
  return { modo: semanal ? 'semana' : 'dia', desde, hasta: sumarDias(desde, cantidad), dias };
};

/** Mueve la agenda `pasos` días o semanas (según el modo) y devuelve el nuevo punto de partida, a medianoche local. */
export const desplazarAncla = (modo, ancla, pasos) => sumarDias(ancla, (modo === 'semana' ? DIAS_SEMANA : 1) * pasos);

/**
 * Situación de una visita para dibujarla:
 *  · `cerrada`: el servicio terminó.
 *  · `enCurso`: el técnico ya la inició.
 *  · `enCamino`: el técnico avisó que va hacia allá.
 *  · `vencida`: pasó la hora y la tolerancia y no salió ni empezó (misma regla que el plazo vencido, RD-098).
 *  · `programada`: todavía le toca.
 */
export const situacionDeVisita = (ticket, ahora, toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN) => {
  if (ticket.Estado === 'Cerrado') return 'cerrada';
  if (ticket.Estado === 'En Progreso') return 'enCurso';
  if (estaEnCamino(ticket)) return 'enCamino';
  if (visitaVencida(ticket, ahora, toleranciaMin)) return 'vencida';
  return 'programada';
};

const porHoraYNumero = (a, b) => (a.inicio - b.inicio) || String(a.id).localeCompare(String(b.id));
const porNombre = (a, b) => String(a.nombre ?? '').localeCompare(String(b.nombre ?? ''));

/** Visita lista para dibujar: el ticket, su hora, su situación y, si ya se inició, cómo llegó el técnico. */
const armarVisita = (ticket, ahora, toleranciaMin) => ({
  id: ticket.id ?? ticket.ID_Ticket,
  ticket,
  inicio: programadoPara(ticket),
  situacion: situacionDeVisita(ticket, ahora, toleranciaMin),
  puntualidad: puntualidadDeVisita(ticket, toleranciaMin),
});

const armarFila = (id, tecnico, nombre, visitas, rango) => ({
  id,
  tecnico,
  nombre,
  sinTecnico: id === FILA_SIN_TECNICO,
  inactivo: id !== FILA_SIN_TECNICO && (!tecnico || tecnico.estado !== 'Activo'),
  visitas,
  dias: rango.dias.map((dia) => visitas.filter((v) => v.inicio >= dia.desde && v.inicio < dia.hasta)),
  vencidas: visitas.filter((v) => v.situacion === 'vencida').length,
});

/**
 * Arma la agenda de un periodo.
 *  · `tickets`: todos los de la empresa (se filtran aquí).
 *  · `personal`: el personal de la empresa; se muestran los técnicos activos aunque no tengan visitas, para ver quién está libre.
 *  · `modo` y `ancla`: periodo (`rangoDeAgenda`).
 *  · `especialidad`: `{ id, nombre }` o null (ver las convenciones del encabezado).
 *
 * Devuelve `{ rango, filas, total, vencidas, sinTecnico, sinHora }`:
 *  · `filas`: primero «Sin técnico» (solo si tiene visitas), luego un técnico por fila en orden de nombre. Un técnico dado de
 *    baja o que ya no está en el personal aparece solo si tiene visitas en el periodo, con el nombre que quedó en el ticket.
 *  · `total`, `vencidas`, `sinTecnico`: visitas del periodo que se muestran, cuántas están vencidas y cuántas no tienen técnico.
 *  · `sinHora`: servicios abiertos que no tienen hora programada (no caben en una agenda; se atienden desde la Bandeja). No
 *    depende del periodo ni de la especialidad.
 */
export const armarAgenda = ({
  tickets, personal, modo = 'dia', ancla, especialidad = null, ahora = Date.now(), toleranciaMin = TOLERANCIA_PUNTUALIDAD_DEFECTO_MIN,
}) => {
  const rango = rangoDeAgenda(modo, ancla ?? ahora);
  const lista = Array.isArray(tickets) ? tickets : [];
  const gente = Array.isArray(personal) ? personal : [];

  const sinHora = lista.filter((t) => esServicioEnCampo(t) && ['Abierto', 'En Progreso'].includes(t.Estado) && !(aMilis(t.Programado_Para) > 0)).length;

  const visitas = lista
    .filter((t) => esServicioEnCampo(t) && t.Estado !== 'Cancelado')
    .filter((t) => {
      const inicio = programadoPara(t);
      return inicio >= rango.desde && inicio < rango.hasta;
    })
    .map((t) => armarVisita(t, ahora, toleranciaMin))
    .sort(porHoraYNumero);

  const visitasPorTecnico = new Map();
  const visitasSinTecnico = [];
  visitas.forEach((visita) => {
    const id = visita.ticket.ID_Tecnico;
    if (!id) { visitasSinTecnico.push(visita); return; }
    if (!visitasPorTecnico.has(id)) visitasPorTecnico.set(id, []);
    visitasPorTecnico.get(id).push(visita);
  });

  const personaPorId = new Map(gente.map((p) => [p.id, p]));
  const tecnicosActivos = gente.filter((p) => (p.rol || 'tecnico') === 'tecnico' && p.estado === 'Activo');
  const idsConFila = new Set([...tecnicosActivos.map((p) => p.id), ...visitasPorTecnico.keys()]);

  const tieneVisitaDeLaEspecialidad = (id) => Boolean(especialidad) && (visitasPorTecnico.get(id) ?? []).some((v) => v.ticket.ID_Categoria_Falla === especialidad.id);

  const filasTecnicos = [...idsConFila]
    .map((id) => {
      const persona = personaPorId.get(id) ?? null;
      const propias = visitasPorTecnico.get(id) ?? [];
      const nombre = persona?.nombre ?? propias.find((v) => v.ticket.Tecnico_Nombre)?.ticket.Tecnico_Nombre ?? '—';
      return { id, persona, nombre, propias };
    })
    .filter(({ id, persona }) => !especialidad || (persona && cubreEspecialidad(persona, especialidad)) || tieneVisitaDeLaEspecialidad(id))
    .sort(porNombre)
    .map(({ id, persona, nombre, propias }) => armarFila(id, persona, nombre, propias, rango));

  const visitasSinTecnicoVisibles = especialidad ? visitasSinTecnico.filter((v) => v.ticket.ID_Categoria_Falla === especialidad.id) : visitasSinTecnico;
  const filas = [
    ...(visitasSinTecnicoVisibles.length ? [armarFila(FILA_SIN_TECNICO, null, '', visitasSinTecnicoVisibles, rango)] : []),
    ...filasTecnicos,
  ];

  const mostradas = filas.flatMap((fila) => fila.visitas);
  return {
    rango,
    filas,
    total: mostradas.length,
    vencidas: mostradas.filter((v) => v.situacion === 'vencida').length,
    sinTecnico: visitasSinTecnicoVisibles.length,
    sinHora,
  };
};
