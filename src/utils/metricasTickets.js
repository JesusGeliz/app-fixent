// Métricas de tickets calculadas siempre sobre datos reales de la empresa (nunca simuladas).
// Funciones puras: reciben los documentos y el instante actual (`ahora`, en milisegundos).

import { esServicioEnCampo } from './servicioCampo.js';
import { detieneElSla } from './suspension.js';

export const ESTADOS_ABIERTOS = ['Abierto', 'En Progreso'];
export const IMPACTOS = ['Crítico', 'Alto', 'Medio', 'Bajo'];
const MS_HORA = 3600000;
const MS_DIA = 86400000;

export const aMilis = (valor) => {
  if (!valor) return 0;
  if (typeof valor === 'number') return valor;
  return typeof valor.toMillis === 'function' ? valor.toMillis() : 0;
};

export const estaAbierto = (ticket) => ESTADOS_ABIERTOS.includes(ticket.Estado);

/** Hora programada de un servicio en campo (ms), o 0 si el ticket no es un servicio o no se agendó. */
export const programadoPara = (ticket) => (esServicioEnCampo(ticket) ? aMilis(ticket.Programado_Para) : 0);

/**
 * ¿El ticket no tiene hora programada? Es todo ticket interno y el servicio en campo sin hora. Un servicio con hora se agenda
 * con días de anticipación: lo que pasa entre que se crea (o se asigna) y que le toca no es atención, así que **no** entra en
 * los promedios que se miden desde la creación o la asignación (hasta asignar, hasta iniciar, resolución). Su medida es la
 * puntualidad (`puntualidad.js`), el tiempo de viaje y la duración de la visita (RD-101).
 */
export const sinHoraProgramada = (ticket) => programadoPara(ticket) === 0;

/**
 * Desde cuándo espera un ticket abierto (ms), o 0 si no se sabe: un ticket interno, desde que se creó; un servicio agendado,
 * desde su hora programada (antes de esa hora no está atrasado: todavía no le toca). Es la única función que responde esto:
 * Requieren atención, Mis tareas y los avisos de «sin técnico» la comparten.
 */
export const desdeCuandoEspera = (ticket) => programadoPara(ticket) || aMilis(ticket.Creado_En);

/**
 * Paradas ya terminadas del reloj del SLA: cada reanudación de un bloqueo de un tercero deja `SLA_Paradas.p{n} = { Desde, Hasta }`
 * con horas del servidor (RD-110). Se ignoran las que no tienen sentido (sin una de las horas o con el fin antes del inicio).
 */
export const paradasDeSla = (ticket) => {
  const paradas = ticket?.SLA_Paradas;
  if (!paradas || typeof paradas !== 'object') return [];
  return Object.values(paradas)
    .map((parada) => ({ desde: aMilis(parada?.Desde), hasta: aMilis(parada?.Hasta) }))
    .filter((parada) => parada.desde > 0 && parada.hasta > parada.desde);
};

/**
 * Cuánto tiempo (ms) lleva detenido el reloj del SLA de un ticket: las paradas terminadas más, si hay un bloqueo de tercero
 * vigente y se pasa `ahora`, lo que lleva de esa parada. Sin `ahora` cuenta solo las terminadas. Un ticket anterior a esta regla no
 * tiene paradas y cuenta cero (RD-069 punto 6).
 */
export const tiempoDetenidoMs = (ticket, ahora) => {
  const terminado = paradasDeSla(ticket).reduce((suma, parada) => suma + (parada.hasta - parada.desde), 0);
  if (!ahora || !detieneElSla(ticket)) return terminado;
  const desde = aMilis(ticket.Suspension_Desde);
  return desde > 0 && ahora > desde ? terminado + (ahora - desde) : terminado;
};

/**
 * Instante en que vence el SLA de un ticket con una meta de `horas`, o null si no hay meta o fecha de creación: la creación más la
 * meta más el tiempo que el reloj estuvo detenido (RD-110). Con un bloqueo de tercero vigente el vencimiento se corre junto con
 * `ahora`: lo que faltaba al bloquear sigue faltando, y un plazo ya vencido sigue vencido.
 */
export const vencimientoPorHoras = (ticket, horas, ahora) => {
  const creado = aMilis(ticket.Creado_En);
  return creado && horas > 0 ? creado + horas * MS_HORA + tiempoDetenidoMs(ticket, ahora) : null;
};

/**
 * Instante en que vence el SLA de un ticket (según su especialidad), o null si no aplica. Un servicio en campo no tiene SLA
 * por especialidad: su plazo es la hora programada más la tolerancia de puntualidad (ver `puntualidad.js`). Con `ahora` descuenta
 * también la parada en curso; sin él, solo las terminadas.
 */
export const vencimientoSla = (ticket, especialidades, ahora) => {
  if (esServicioEnCampo(ticket)) return null;
  const especialidad = especialidades.find((e) => e.id === ticket.ID_Categoria_Falla);
  return vencimientoPorHoras(ticket, Number(especialidad?.sla_base), ahora);
};

export const slaVencido = (ticket, especialidades, ahora) => {
  if (!estaAbierto(ticket)) return false;
  const vence = vencimientoSla(ticket, especialidades, ahora);
  return vence !== null && vence < ahora;
};

/** Abierto o en progreso, sin técnico y con al menos `minutos` esperando: la misma regla del saludo, los chips y la Bandeja. */
export const sinTecnicoEnEspera = (ticket, ahora, minutos) => {
  if (!estaAbierto(ticket) || ticket.ID_Tecnico) return false;
  const desde = desdeCuandoEspera(ticket);
  return desde > 0 && ahora - desde >= minutos * 60000;
};

/** Ticket abierto detenido por un bloqueo (una pausa no cuenta). */
export const estaBloqueado = (ticket) => estaAbierto(ticket) && ticket.Suspension_Tipo === 'BLOQUEO';

/** Medianas y promedios en minutos; null si no hay datos suficientes. */
const promedio = (valores) => (valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null);

export const resumenOperativo = (tickets, especialidades, ahora) => {
  const abiertos = tickets.filter(estaAbierto);
  return {
    abiertos: abiertos.length,
    sinAsignar: abiertos.filter((t) => !t.ID_Tecnico).length,
    vencidos: abiertos.filter((t) => slaVencido(t, especialidades, ahora)).length,
    criticos: abiertos.filter((t) => t.Impacto === 'Crítico').length,
  };
};

/** Tickets que requieren atención ya: sin técnico, bloqueados o con SLA vencido; los más antiguos primero. */
export const requierenAtencion = (tickets, especialidades, ahora) =>
  tickets
    .filter((t) => estaAbierto(t) && (!t.ID_Tecnico || t.Suspension_Tipo === 'BLOQUEO' || slaVencido(t, especialidades, ahora)))
    .sort((a, b) => desdeCuandoEspera(a) - desdeCuandoEspera(b));

/** Tickets a cargo de cada técnico activo (incluso con 0) durante el día elegido; por defecto, ahora mismo. */
export const cargaPorTecnico = (tickets, personal, dia = 'hoy', ahora = Date.now()) => {
  const conteo = new Map();
  tickets.filter((t) => enCursoDeTecnicoEnDia(t, dia, ahora)).forEach((t) => conteo.set(t.ID_Tecnico, (conteo.get(t.ID_Tecnico) ?? 0) + 1));
  return personal
    .filter((p) => (p.rol || 'tecnico') === 'tecnico' && p.estado === 'Activo')
    .map((p) => ({ id: p.id, nombre: p.nombre, abiertos: conteo.get(p.id) ?? 0 }))
    .sort((a, b) => b.abiertos - a.abiertos || a.nombre.localeCompare(b.nombre));
};

export const inicioDeDia = (ms) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/**
 * Tickets recibidos en el periodo de `dias` días que termina el día de `ancla` (hoy, o ayer si se pasa `ahora - 1 día`).
 * El tope superior es el final de ese día: así «Ayer» no arrastra lo recibido hoy.
 */
export const delPeriodo = (tickets, dias, ancla) => {
  const desde = inicioDeDia(ancla) - (dias - 1) * MS_DIA;
  const hasta = inicioDeDia(ancla) + MS_DIA;
  return tickets.filter((t) => {
    const creado = aMilis(t.Creado_En);
    return creado >= desde && creado < hasta;
  });
};

/** Tickets recibidos en el periodo inmediatamente anterior (misma duración), para comparar. */
export const delPeriodoAnterior = (tickets, dias, ancla) => {
  const hasta = inicioDeDia(ancla) - (dias - 1) * MS_DIA;
  const desde = hasta - dias * MS_DIA;
  return tickets.filter((t) => {
    const creado = aMilis(t.Creado_En);
    return creado >= desde && creado < hasta;
  });
};

/** Serie diaria de tickets recibidos: [{ clave, dia (ms), total }] de más antiguo a más reciente. */
export const serieDiaria = (tickets, dias, ahora) => {
  const hoy = inicioDeDia(ahora);
  const serie = Array.from({ length: dias }, (_, i) => ({ dia: hoy - (dias - 1 - i) * MS_DIA, total: 0 }));
  const primero = serie[0].dia;
  tickets.forEach((t) => {
    const creado = aMilis(t.Creado_En);
    if (creado < primero) return;
    const indice = Math.min(dias - 1, Math.floor((inicioDeDia(creado) - primero) / MS_DIA));
    if (indice >= 0) serie[indice].total += 1;
  });
  return serie;
};

/** Serie por hora del día de `ancla`: [{ dia (ms de inicio de la hora), total }] de las 00:00 a las 23:00. */
export const serieHoraria = (tickets, ancla) => {
  const desde = inicioDeDia(ancla);
  const serie = Array.from({ length: 24 }, (_, i) => ({ dia: desde + i * MS_HORA, total: 0 }));
  tickets.forEach((t) => {
    const creado = aMilis(t.Creado_En);
    if (creado >= desde && creado < desde + MS_DIA) serie[Math.min(23, Math.floor((creado - desde) / MS_HORA))].total += 1;
  });
  return serie;
};

/** Conteo por campo (impacto, estado, categoría…) ordenado de mayor a menor. */
export const contarPor = (tickets, obtener) => {
  const mapa = new Map();
  tickets.forEach((t) => {
    const clave = obtener(t);
    mapa.set(clave, (mapa.get(clave) ?? 0) + 1);
  });
  return [...mapa.entries()].map(([clave, total]) => ({ clave, total })).sort((a, b) => b.total - a.total);
};

/** Minutos entre la recepción y la asignación de un técnico, ticket por ticket (solo los ya asignados y sin hora programada). */
export const minutosHastaAsignar = (tickets) =>
  tickets
    .filter(sinHoraProgramada)
    .map((t) => [aMilis(t.Creado_En), aMilis(t.Asignado_En)])
    .filter(([creado, asignado]) => creado && asignado && asignado >= creado)
    .map(([creado, asignado]) => (asignado - creado) / 60000);

/** Tiempo medio (minutos) entre la recepción y la asignación de un técnico. */
export const minutosMediosHastaAsignar = (tickets) => promedio(minutosHastaAsignar(tickets));

/** Formatea minutos como «45 min», «3 h 20 min» o «2 d 4 h». */
export const formatearMinutos = (minutos) => {
  if (minutos === null || minutos === undefined) return '—';
  const total = Math.round(minutos);
  if (total < 60) return `${total} min`;
  const horas = Math.floor(total / 60);
  if (horas < 24) return `${horas} h ${total % 60} min`;
  return `${Math.floor(horas / 24)} d ${horas % 24} h`;
};

// ---- Cierre de tickets ---------------------------------------------------------------------------
// La hora de cierre es `Cerrado_En` (sello del servidor, RN-401). Mientras el cierre con evidencia no
// la escriba, estas métricas devuelven 0 / null: nunca se inventa una hora de cierre.

/** Instante de cierre de un ticket cerrado, o 0 si no se conoce. */
export const cerradoEn = (ticket) => (ticket.Estado === 'Cerrado' ? aMilis(ticket.Cerrado_En) : 0);

/** Minutos entre la recepción y el cierre de cada ticket cerrado con hora de cierre conocida (sin los servicios con hora programada). */
export const minutosDeResolucion = (tickets) =>
  tickets
    .filter(sinHoraProgramada)
    .map((t) => [aMilis(t.Creado_En), cerradoEn(t)])
    .filter(([creado, cerrado]) => creado && cerrado && cerrado >= creado)
    .map(([creado, cerrado]) => (cerrado - creado) / 60000);

/** Tiempo medio (minutos) entre la recepción y el cierre, o null si ningún cierre tiene hora conocida. */
export const minutosMediosDeResolucion = (tickets) => promedio(minutosDeResolucion(tickets));

// ---- Día elegido en Inicio («hoy» o «ayer») --------------------------------------------------------
// Cada cifra de Inicio obedece al selector del día. «Hoy» es la fotografía del momento (lo que hay ahora, de
// cualquier antigüedad, y lo terminado desde las 00:00); «ayer» es un día ya cerrado y cuenta lo que ocurrió
// durante ese día, reconstruido solo con las marcas de tiempo reales del ticket (nunca estimado).

export const DIAS_INICIO = ['hoy', 'ayer'];

/** Rango [desde, hasta) en milisegundos del día elegido. */
export const rangoDeDia = (dia, ahora) => {
  const hoy = inicioDeDia(ahora);
  return dia === 'ayer' ? { desde: inicioDeDia(hoy - 1), hasta: hoy } : { desde: hoy, hasta: hoy + MS_DIA };
};

/** Instante en que un ticket dejó de esperar atención (empezó, se canceló o se cerró); Infinity si sigue «Abierto», 0 si no se sabe. */
const dejoDeEsperarEn = (ticket) => {
  if (ticket.Estado === 'Abierto') return Infinity;
  const marcas = [aMilis(ticket.Iniciado_En), aMilis(ticket.Cancelado_En), aMilis(ticket.Cerrado_En)].filter((m) => m > 0);
  return marcas.length ? Math.min(...marcas) : 0;
};

/** Instante en que un ticket dejó de trabajarse (se cerró); Infinity si sigue «En Progreso», 0 si no se sabe. */
const dejoDeTrabajarseEn = (ticket) => {
  if (ticket.Estado === 'En Progreso') return Infinity;
  return ticket.Estado === 'Cerrado' ? aMilis(ticket.Cerrado_En) : 0;
};

/** «Abiertos»: esperando atención (estado Abierto). Hoy, ahora mismo; ayer, en algún momento de ese día. */
export const abiertoEnDia = (ticket, dia, ahora) => {
  if (dia === 'hoy') return ticket.Estado === 'Abierto';
  const { desde, hasta } = rangoDeDia(dia, ahora);
  const creado = aMilis(ticket.Creado_En);
  return creado > 0 && creado < hasta && dejoDeEsperarEn(ticket) > desde;
};

/** «En progreso»: con un técnico trabajando. Hoy, ahora mismo; ayer, en algún momento de ese día. */
export const enProgresoEnDia = (ticket, dia, ahora) => {
  if (dia === 'hoy') return ticket.Estado === 'En Progreso';
  const { desde, hasta } = rangoDeDia(dia, ahora);
  const iniciado = aMilis(ticket.Iniciado_En);
  return iniciado > 0 && iniciado < hasta && dejoDeTrabajarseEn(ticket) > desde;
};

/** «Cerrados»: terminados durante el día elegido. */
export const cerradoEnDia = (ticket, dia, ahora) => {
  const cerrado = cerradoEn(ticket);
  const { desde, hasta } = rangoDeDia(dia, ahora);
  return cerrado >= desde && cerrado > 0 && cerrado < hasta;
};

/**
 * Tickets a cargo de un técnico durante el día: asignados a él y sin terminar. Usa el técnico actual del ticket
 * (si se reasignó después, el día anterior no lo refleja: la reasignación vive en la bitácora de auditoría).
 */
export const enCursoDeTecnicoEnDia = (ticket, dia, ahora) => {
  if (!ticket.ID_Tecnico) return false;
  if (dia === 'hoy') return estaAbierto(ticket);
  const { desde, hasta } = rangoDeDia(dia, ahora);
  const asignado = aMilis(ticket.Asignado_En);
  if (!(asignado > 0 && asignado < hasta)) return false;
  if (estaAbierto(ticket)) return true;
  const termino = aMilis(ticket.Cerrado_En) || aMilis(ticket.Cancelado_En);
  return termino > desde;
};

/** Cifras de la franja superior de Inicio para el día elegido. La resolución media es la de los cerrados de ese día. */
export const resumenDelDia = (tickets, dia, ahora) => {
  const cerrados = tickets.filter((t) => cerradoEnDia(t, dia, ahora));
  return {
    abiertos: tickets.filter((t) => abiertoEnDia(t, dia, ahora)).length,
    enProgreso: tickets.filter((t) => enProgresoEnDia(t, dia, ahora)).length,
    cerrados: cerrados.length,
    minutosResolucion: promedio(minutosDeResolucion(cerrados)),
  };
};
