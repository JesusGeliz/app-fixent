import { idsDeEspecialidad } from './especialidadesTecnico';
import { esServicioEnCampo } from './servicioCampo';
import { inicioDeDia } from './metricasTickets';
import { aMilisegundos } from './presentacionTicket';

// Reglas de la ejecución técnica que la interfaz necesita para guiar al técnico.
// El blindaje real vive en firestore.rules (inicioTecnicoValido); esto solo evita enviar
// una operación que el servidor va a rechazar.

/** Registro de `tecnicos` vinculado a la sesión (por el UID de Auth), o null. */
export const tecnicoDeSesion = (personal, uid) =>
  personal.find((p) => p.uidAuth === uid && (p.rol ?? 'tecnico') === 'tecnico') ?? null;

/**
 * RN-302: la tarea es de su especialidad solo si la categoría de la falla coincide exactamente
 * con una de las especialidades del técnico (por ID, igual que las reglas de Firestore).
 * Sin categoría no se puede afirmar, así que exige la firma.
 */
export const esDeSuEspecialidad = (ticket, tecnico) =>
  Boolean(ticket.ID_Categoria_Falla) && idsDeEspecialidad(tecnico).includes(ticket.ID_Categoria_Falla);

const PESO_IMPACTO = { 'Crítico': 0, Alto: 1, Medio: 2, Bajo: 3 };

/** Más urgente primero: en progreso, mayor impacto y más antiguo. */
export const porUrgencia = (a, b) => {
  const enCurso = (b.Estado === 'En Progreso') - (a.Estado === 'En Progreso');
  if (enCurso !== 0) return enCurso;
  const impacto = (PESO_IMPACTO[a.Impacto] ?? 2) - (PESO_IMPACTO[b.Impacto] ?? 2);
  if (impacto !== 0) return impacto;
  const ms = (t) => (t.Creado_En && typeof t.Creado_En.toMillis === 'function' ? t.Creado_En.toMillis() : Infinity);
  return ms(a) - ms(b);
};

/**
 * ¿Es una visita que toca hoy o que ya se pasó? Un servicio en campo con hora programada a más tardar al final de hoy
 * (según el día del dispositivo). Las visitas de otros días y las que no tienen hora siguen el orden de los demás tickets.
 */
export const esVisitaDeHoy = (ticket, ahoraMs) => {
  if (!esServicioEnCampo(ticket)) return false;
  const programado = aMilisegundos(ticket.Programado_Para);
  return programado !== null && programado < inicioDeDia(ahoraMs) + 86400000;
};

/**
 * Orden de «Mis tareas» (RD-084): primero las visitas de hoy o vencidas, por hora (la más temprana arriba, así lo vencido queda
 * a la vista) y después todo lo demás por urgencia. Devuelve una lista nueva.
 */
export const ordenarMisTareas = (tickets, ahoraMs) => {
  const porHora = (a, b) => aMilisegundos(a.Programado_Para) - aMilisegundos(b.Programado_Para);
  const visitas = tickets.filter((t) => esVisitaDeHoy(t, ahoraMs)).sort((a, b) => porHora(a, b) || porUrgencia(a, b));
  const resto = tickets.filter((t) => !esVisitaDeHoy(t, ahoraMs)).sort(porUrgencia);
  return [...visitas, ...resto];
};

/** Antigüedad legible en listas: «3 h 20 min», o «4 d» cuando supera las 48 horas. */
export const antiguedad = (milisegundos, idioma = 'es') => {
  const minutos = Math.max(0, Math.floor(milisegundos / 60000));
  if (minutos >= 2880) return `${Math.floor(minutos / 1440)} d`;
  if (minutos < 1) return idioma === 'es' ? 'menos de 1 min' : 'under 1 min';
  const h = Math.floor(minutos / 60); const m = minutos % 60;
  return h === 0 ? `${m} min` : (m === 0 ? `${h} h` : `${h} h ${m} min`);
};
