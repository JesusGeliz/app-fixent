// Verificación de la pantalla de «En camino» (RD-095, RD-096): orden de «Mis tareas» con visitas primero, estado «En camino»
// y el evento «Ticket en camino» en Seguimiento, Actividad y Novedades. Sin Firebase ni navegador: las marcas de tiempo son
// dobles de prueba. Se ejecuta con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { esVisitaDeHoy, ordenarMisTareas } from '../../src/utils/ejecucionTecnica.js';
import { TIPO_SERVICIO_CAMPO, estaEnCamino } from '../../src/utils/servicioCampo.js';
import { eventosDeTicket, novedadesEnVentana } from '../../src/utils/novedadesInicio.js';
import { enriquecerEventoDeTicket, lineaDeTiempo, nombreDePersonal } from '../../src/utils/actividadInicio.js';
import { seguimientoDeTicket } from '../../src/utils/seguimientoTicket.js';
import { ICONO_EVENTO, quienDeEvento, textoDeEvento } from '../../src/components/panel/inicio/eventos.js';

const HORA = 3600000;
const DIA = 24 * HORA;
// 3:00 p. m. del 24 de noviembre de 2026 en Colombia. El día de Colombia empieza a las 05:00 UTC.
const AHORA = Date.UTC(2026, 10, 24, 20, 0, 0);
const INICIO_DIA = Date.UTC(2026, 10, 24, 5, 0, 0);
const ts = (ms) => ({ toMillis: () => ms });

const interno = (id, extra = {}) => ({ id, Estado: 'Abierto', Impacto: 'Medio', Creado_En: ts(AHORA - 5 * HORA), ID_Tecnico: 't1', ...extra });
const visita = (id, programadoMs, extra = {}) => ({
  id, Estado: 'Abierto', Impacto: 'Medio', Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 10', Creado_En: ts(AHORA - 6 * HORA), ID_Tecnico: 't1',
  ...(programadoMs === null ? {} : { Programado_Para: ts(programadoMs) }), ...extra,
});

describe('«Mis tareas»: las visitas de hoy primero, por hora', () => {
  it('una visita es «de hoy» si su hora cae hoy o ya pasó; las de otros días y las sin hora, no', () => {
    assert.equal(esVisitaDeHoy(visita('a', INICIO_DIA + 1 * HORA), AHORA), true);
    assert.equal(esVisitaDeHoy(visita('b', INICIO_DIA + 24 * HORA - 60000), AHORA), true, 'último minuto de hoy');
    assert.equal(esVisitaDeHoy(visita('c', INICIO_DIA + 24 * HORA), AHORA), false, 'medianoche de mañana');
    assert.equal(esVisitaDeHoy(visita('d', INICIO_DIA - 2 * DIA), AHORA), true, 'vencida de hace días');
    assert.equal(esVisitaDeHoy(visita('e', null), AHORA), false);
    assert.equal(esVisitaDeHoy(interno('f', { Programado_Para: ts(INICIO_DIA + HORA) }), AHORA), false, 'un ticket interno nunca es visita');
  });

  it('primero lo vencido y lo de hoy por hora; después todo lo demás por urgencia', () => {
    const lista = [
      interno('critico', { Impacto: 'Crítico' }),
      visita('tarde', INICIO_DIA + 12 * HORA),
      visita('manana', INICIO_DIA + DIA + 3 * HORA),
      interno('enCurso', { Estado: 'En Progreso', Impacto: 'Bajo' }),
      visita('vencida', INICIO_DIA - 3 * HORA),
      visita('sinHora', null, { Impacto: 'Alto' }),
      visita('temprano', INICIO_DIA + 4 * HORA),
    ];
    const orden = ordenarMisTareas(lista, AHORA).map((t) => t.id);
    assert.deepEqual(orden.slice(0, 3), ['vencida', 'temprano', 'tarde']);
    assert.deepEqual(orden.slice(3), ['enCurso', 'critico', 'sinHora', 'manana']);
  });

  it('no cambia la lista original y sin visitas queda como antes', () => {
    const lista = [interno('b', { Impacto: 'Bajo' }), interno('a', { Impacto: 'Crítico' })];
    const copia = [...lista];
    assert.deepEqual(ordenarMisTareas(lista, AHORA).map((t) => t.id), ['a', 'b']);
    assert.deepEqual(lista, copia);
  });
});

describe('Estado «En camino»', () => {
  it('solo un servicio abierto con la marca; no es un estado del ticket', () => {
    assert.equal(estaEnCamino(visita('a', null, { En_Camino_En: ts(AHORA) })), true);
    assert.equal(estaEnCamino(visita('b', null)), false);
    assert.equal(estaEnCamino(visita('c', null, { En_Camino_En: ts(AHORA), Estado: 'En Progreso' })), false, 'ya llegó');
    assert.equal(estaEnCamino(visita('d', null, { En_Camino_En: ts(AHORA), Estado: 'Cancelado' })), false);
    assert.equal(estaEnCamino(interno('e', { En_Camino_En: ts(AHORA) })), false);
    assert.equal(estaEnCamino(null), false);
  });
});

describe('Evento «Ticket en camino»', () => {
  const PERSONAL = [{ uidAuth: 'uAna', nombre: 'Ana Torres' }, { uidAuth: 'uAdmin', nombre: 'Admin' }];
  const servicio = (extra = {}) => ({
    id: 's1', Tipo: TIPO_SERVICIO_CAMPO, Estado: 'Abierto', Creado_En: AHORA - 6 * HORA, ID_Tecnico: 't1', Tecnico_Nombre: 'Ana Torres',
    Asignado_En: AHORA - 5 * HORA, Asignado_Por: 'uAdmin', Origen_Asignacion: 'MANUAL', En_Camino_En: AHORA - 2 * HORA, Num_Eventos: 1, ...extra,
  });
  const registro = { id: 's1_e1', ID_Ticket: 's1', Tipo: 'EN_CAMINO', Motivo_Codigo: 'EN_CAMINO', Actor_Nombre: 'Ana Torres', Creado_En: AHORA - 2 * HORA };

  it('sale de la marca del ticket, con la persona en el título, en los dos idiomas', () => {
    const evento = enriquecerEventoDeTicket(eventosDeTicket(servicio()).find((e) => e.tipo === 'EN_CAMINO'), nombreDePersonal(PERSONAL));
    assert.equal(textoDeEvento(evento, 'es'), 'Ticket en camino: Ana Torres');
    assert.equal(textoDeEvento(evento, 'en'), 'Ticket on the way: Ana Torres');
    assert.equal(quienDeEvento(evento, 'es'), null, 'el título ya dice quién');
    assert.ok(ICONO_EVENTO.EN_CAMINO);
  });

  it('sin la marca no hay evento; un ticket interno tampoco lo genera', () => {
    assert.equal(eventosDeTicket(servicio({ En_Camino_En: undefined })).some((e) => e.tipo === 'EN_CAMINO'), false);
    assert.equal(eventosDeTicket({ id: 'i', Estado: 'Abierto', Creado_En: AHORA }).some((e) => e.tipo === 'EN_CAMINO'), false);
  });

  it('el seguimiento lo pone entre la asignación y el inicio', () => {
    const lista = seguimientoDeTicket({ ticket: servicio({ Estado: 'En Progreso', Iniciado_En: AHORA - HORA, Iniciado_Por: 'uAna' }), auditoria: null, personal: PERSONAL });
    assert.deepEqual(lista.map((e) => e.tipo), ['INICIADO', 'EN_CAMINO', 'ASIGNADO', 'NUEVO']);
  });

  it('con la bitácora, el evento sale una sola vez y con el nombre que ella guardó', () => {
    const lista = seguimientoDeTicket({ ticket: servicio(), auditoria: [registro], personal: PERSONAL });
    const enCamino = lista.filter((e) => e.tipo === 'EN_CAMINO');
    assert.equal(enCamino.length, 1);
    assert.equal(enCamino[0].clave, 'auditoria:s1_e1');
    assert.equal(textoDeEvento(enCamino[0], 'es'), 'Ticket en camino: Ana Torres');
  });

  it('en Actividad sale una vez con o sin bitácora', () => {
    const entrada = { tickets: [servicio()], desde: AHORA - DIA, hasta: AHORA, personal: PERSONAL };
    assert.equal(lineaDeTiempo({ ...entrada, auditoria: null }).filter((e) => e.tipo === 'EN_CAMINO').length, 1);
    assert.equal(lineaDeTiempo({ ...entrada, auditoria: [registro] }).filter((e) => e.tipo === 'EN_CAMINO').length, 1);
  });

  it('en Novedades es la novedad más reciente del servicio cuando salió después de la asignación', () => {
    const { items } = novedadesEnVentana([servicio()], { desde: AHORA - DIA, hasta: AHORA });
    assert.equal(items.length, 1);
    assert.equal(items[0].tipo, 'EN_CAMINO');
  });
});

describe('Reasignar un servicio que ya salió: la marca se borra (coherencia con reglas y Bandeja)', () => {
  const reglas = readFileSync('firestore.rules', 'utf8');
  const inicio = reglas.indexOf('function gestionAdminValida()');
  const cuerpo = reglas.slice(inicio, reglas.indexOf('\n      }\n', inicio));

  it('las reglas dejan a la administración solo borrar la marca, y solo al reasignar', () => {
    assert.match(cuerpo, /'Cancelado_Por', 'En_Camino_En'\]/);
    assert.match(cuerpo, /resource\.data\.get\('En_Camino_En', null\) == null\n\s+\? !\('En_Camino_En' in d\)\n\s+: reasigna\(cambios\) == !\('En_Camino_En' in d\)/);
  });

  it('la Bandeja borra la marca en la misma operación que reasigna', () => {
    const bandeja = readFileSync('src/components/BandejaTickets.jsx', 'utf8');
    assert.match(bandeja, /esReasignacion && seleccionado\.En_Camino_En \? \{ En_Camino_En: deleteField\(\) \} : \{\}/);
  });
});
