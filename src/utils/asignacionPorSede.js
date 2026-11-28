// Asignación automática por sede base y límite de carga (RD-104). Funciones puras: sin Firebase ni navegador.
//
// RN-201 asigna cada ticket al técnico activo que cubre su especialidad. Cuando hay varios, esta función decide cuál:
//   1. Solo cuentan los técnicos que no llegaron al límite de tareas abiertas que fijó la empresa.
//   2. Primero el que tiene como sede base la del ticket; después el que no declaró sede base (cuenta como de todas las
//      sedes) y al final el de otra sede. La sede base dice dónde trabaja la persona, no dónde está en este momento: sin
//      GPS es una aproximación, y por eso el texto de la interfaz habla de «quien trabaja en la misma sede».
//   3. Dentro de cada grupo, el de menos tareas abiertas y, a igualdad, el orden alfabético del nombre.
// Si el ticket no tiene sede conocida (etiqueta borrada, ticket sin ubicación) nada se filtra por sede: se reparte solo por
// carga. Sin sede base en nadie ocurre lo mismo, porque todos quedan en el mismo grupo.
// La especialidad sigue siendo obligatoria: la sede y la carga solo ordenan a quienes ya la cubren.

import { LIMITES_UBICACION } from './ubicacionQR.js';
import { estaAbierto } from './metricasTickets.js';
import { PASO_SEDE_BASE } from './configuracionCuenta.js';

/** Largo máximo de la sede base de un técnico: el mismo de la sede de una etiqueta (lo valida también firestore.rules). */
export const SEDE_BASE_MAX = LIMITES_UBICACION.Sede;

/** Por qué se eligió a un técnico (o por qué no se eligió a nadie). */
export const MOTIVO_ASIGNACION = {
  /** Misma sede base que el ticket. */
  MISMA_SEDE: 'misma-sede',
  /** No declaró sede base: cuenta como de todas las sedes. */
  SIN_SEDE_BASE: 'sin-sede-base',
  /** Su sede base es otra: se amplía porque nadie más estaba disponible. */
  OTRA_SEDE: 'otra-sede',
  /** El ticket no tiene sede conocida: se reparte solo por carga. */
  SOLO_CARGA: 'solo-carga',
  /** Ningún técnico activo cubre la especialidad. */
  SIN_CANDIDATOS: 'sin-candidatos',
  /** Todos los que la cubren ya están en el límite de tareas abiertas. */
  LIMITE_ALCANZADO: 'limite-alcanzado',
};

/** Texto comparable de una sede: sin tildes, sin mayúsculas y con los espacios normalizados. */
export const normalizarSede = (texto) =>
  String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** ¿Son la misma sede? Dos textos vacíos no lo son: «sin sede» no coincide con nada. */
export const mismaSede = (a, b) => {
  const buscada = normalizarSede(a);
  return buscada !== '' && buscada === normalizarSede(b);
};

/** Sede base declarada por el técnico, o '' si no tiene (las fichas anteriores no traen el campo). */
export const sedeBaseDe = (persona) => (typeof persona?.sedeBase === 'string' ? persona.sedeBase.trim() : '');

/**
 * Sedes de la empresa, sin repetir y en orden alfabético. Salen de las etiquetas QR, que es donde la administración las
 * registra: elegir una sede base de esta lista evita que una errata deje a un técnico fuera de su sede. Cuando varias
 * etiquetas la escriben distinto («Sede norte» y «Sede Norte») se conserva la primera escritura.
 */
export const sedesDeLaEmpresa = (ubicaciones = []) => {
  const vistas = new Map();
  ubicaciones.forEach((ubicacion) => {
    const nombre = typeof ubicacion?.Sede === 'string' ? ubicacion.Sede.trim() : '';
    const clave = normalizarSede(nombre);
    if (clave && !vistas.has(clave)) vistas.set(clave, nombre);
  });
  return [...vistas.values()].sort((a, b) => a.localeCompare(b, 'es'));
};

/** ¿Tiene la empresa más de una sede? Solo entonces la asignación por sede tiene algo que decidir. */
export const tieneVariasSedes = (ubicaciones = []) => sedesDeLaEmpresa(ubicaciones).length > 1;

/** Técnicos activos: los únicos que reciben tickets. */
export const tecnicosActivos = (personal = []) =>
  personal.filter((p) => (p.rol || 'tecnico') === 'tecnico' && p.estado === 'Activo');

/**
 * Cuántos técnicos activos tienen sede base (para el paso de «Puesta en marcha»).
 * `estado`: 'ninguno' (la asignación por sede no está activa), 'algunos', 'uno' (solo uno la tiene) o 'todos'.
 * Sin técnicos activos no hay nada que contar y el estado es 'ninguno'.
 */
export const resumenDeSedeBase = (personal = []) => {
  const activos = tecnicosActivos(personal);
  const conSede = activos.filter((p) => sedeBaseDe(p) !== '').length;
  let estado = 'algunos';
  if (conSede === 0) estado = 'ninguno';
  else if (conSede === activos.length) estado = 'todos';
  else if (conSede === 1) estado = 'uno';
  return { total: activos.length, conSede, estado };
};

/**
 * Estado del paso opcional de «Puesta en marcha» para la sede base (RD-106). Solo aplica con más de una sede, porque con una sola no
 * hay nada que decidir; la administración lo puede descartar (`omitidos` es la lista de pasos descartados de la cuenta).
 * Devuelve el resumen de `resumenDeSedeBase` más `aplica`, `omitido`, `visible` (aplica y no se descartó) y `listo` (al menos un
 * técnico activo tiene sede base: ya hay algo que la asignación pueda usar).
 */
export const estadoPasoSedeBase = ({ ubicaciones = [], personal = [], omitidos = [] }) => {
  const aplica = tieneVariasSedes(ubicaciones);
  const omitido = omitidos.includes(PASO_SEDE_BASE);
  const resumen = resumenDeSedeBase(personal);
  return { ...resumen, aplica, omitido, visible: aplica && !omitido, listo: resumen.conSede > 0 };
};

/**
 * Tareas abiertas por técnico (ID → cantidad): los tickets abiertos o en progreso que tiene a su cargo. Es la misma cifra
 * que muestra Equipo; así el límite de carga y lo que ve la administración no se contradicen.
 */
export const cargasDeTecnicos = (tickets = []) => {
  const cargas = new Map();
  tickets.forEach((ticket) => {
    if (ticket.ID_Tecnico && estaAbierto(ticket)) cargas.set(ticket.ID_Tecnico, (cargas.get(ticket.ID_Tecnico) ?? 0) + 1);
  });
  return cargas;
};

const grupoDeSede = (tecnico, sedeTicket) => {
  const base = sedeBaseDe(tecnico);
  if (mismaSede(base, sedeTicket)) return 0;
  return base === '' ? 1 : 2;
};

/**
 * Elige al técnico para un ticket.
 * - `candidatos`: técnicos activos que cubren la especialidad del ticket.
 * - `sedeTicket`: sede del ticket ('' si no se conoce).
 * - `cargas`: Map ID de técnico → tareas abiertas (`cargasDeTecnicos`).
 * - `limite`: máximo de tareas abiertas por técnico; un técnico con esa cantidad ya no recibe más.
 * Devuelve `{ tecnico, motivo }`; `tecnico` es null cuando nadie puede recibirlo (ver `MOTIVO_ASIGNACION`).
 */
export const elegirTecnico = ({ candidatos = [], sedeTicket = '', cargas = new Map(), limite = Infinity }) => {
  if (candidatos.length === 0) return { tecnico: null, motivo: MOTIVO_ASIGNACION.SIN_CANDIDATOS };

  const cargaDe = (tecnico) => cargas.get(tecnico.id) ?? 0;
  const disponibles = candidatos.filter((tecnico) => cargaDe(tecnico) < limite);
  if (disponibles.length === 0) return { tecnico: null, motivo: MOTIVO_ASIGNACION.LIMITE_ALCANZADO };

  const conSedeConocida = normalizarSede(sedeTicket) !== '';
  const grupo = (tecnico) => (conSedeConocida ? grupoDeSede(tecnico, sedeTicket) : 0);
  const [tecnico] = [...disponibles].sort((a, b) =>
    grupo(a) - grupo(b)
    || cargaDe(a) - cargaDe(b)
    || String(a.nombre ?? '').localeCompare(String(b.nombre ?? ''), 'es'));

  const motivos = [MOTIVO_ASIGNACION.MISMA_SEDE, MOTIVO_ASIGNACION.SIN_SEDE_BASE, MOTIVO_ASIGNACION.OTRA_SEDE];
  return { tecnico, motivo: conSedeConocida ? motivos[grupo(tecnico)] : MOTIVO_ASIGNACION.SOLO_CARGA };
};
