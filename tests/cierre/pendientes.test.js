// Verificación de los cierres en cola (Paso 3.3 · 1C): qué sigue por enviar, qué confirmó o rechazó el servidor y los avisos.
// Sin Firebase ni navegador: el almacén local es un doble de prueba. Se ejecuta con `npm run test:unidad`.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MS_VIGENCIA,
  avisosDeConciliacion,
  conciliarCierres,
  esCierrePendiente,
  guardarRegistrados,
  leerRegistrados,
} from '../../src/utils/cierresPendientes.js';

const AHORA = Date.UTC(2026, 10, 24, 20, 0, 0);
const UID = 'uAna';
const ticket = (extra = {}) => ({ id: 'k1', Numero: 5, Estado: 'Cerrado', Cerrado_Por: UID, _pendiente: false, ...extra });

const almacenFalso = (inicial = {}) => {
  const datos = { ...inicial };
  return { datos, getItem: (k) => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = v; }, removeItem: (k) => { delete datos[k]; } };
};

describe('Cierres en cola', () => {
  it('solo cuenta el cierre propio que el servidor aún no confirma', () => {
    assert.equal(esCierrePendiente(ticket({ _pendiente: true }), UID), true);
    assert.equal(esCierrePendiente(ticket({ _pendiente: false }), UID), false);
    assert.equal(esCierrePendiente(ticket({ _pendiente: true, Cerrado_Por: 'otro' }), UID), false);
    assert.equal(esCierrePendiente(ticket({ _pendiente: true, Estado: 'En Progreso' }), UID), false);
    assert.equal(esCierrePendiente(ticket({ _pendiente: true }), ''), false);
    assert.equal(esCierrePendiente(undefined, UID), false);
  });

  it('un cierre visto en cola se anota con su código y sigue anotado mientras esté en cola', () => {
    const a = conciliarCierres({ registrados: [], tickets: [ticket({ _pendiente: true })], uid: UID, ahora: AHORA });
    assert.deepEqual(a.registrados, [{ id: 'k1', codigo: 'TCK-005', ts: AHORA }]);
    assert.equal(a.pendientes.length, 1);
    assert.deepEqual([a.confirmados, a.rechazados], [[], []]);
    const b = conciliarCierres({ registrados: a.registrados, tickets: [ticket({ _pendiente: true })], uid: UID, ahora: AHORA + 1000 });
    assert.deepEqual(b.registrados, a.registrados);
  });

  it('el servidor lo aceptó: se confirma y se borra el registro', () => {
    const registrados = [{ id: 'k1', codigo: 'TCK-005', ts: AHORA - 5000 }];
    const r = conciliarCierres({ registrados, tickets: [ticket()], uid: UID, ahora: AHORA });
    assert.deepEqual(r.confirmados, registrados);
    assert.deepEqual([r.rechazados, r.registrados, r.pendientes], [[], [], []]);
  });

  it('el servidor lo rechazó (el ticket volvió a «En Progreso»): se avisa y se borra el registro', () => {
    const registrados = [{ id: 'k1', codigo: 'TCK-005', ts: AHORA - 5000 }];
    const r = conciliarCierres({ registrados, tickets: [ticket({ Estado: 'En Progreso', Cerrado_Por: undefined })], uid: UID, ahora: AHORA });
    assert.deepEqual(r.rechazados, registrados);
    assert.deepEqual([r.confirmados, r.registrados], [[], []]);
  });

  it('si el ticket pasó a otro estado (p. ej. cancelado) mientras tanto, también cuenta como rechazado', () => {
    const registrados = [{ id: 'k1', codigo: 'TCK-005', ts: AHORA - 5000 }];
    const r = conciliarCierres({ registrados, tickets: [ticket({ Estado: 'Cancelado' })], uid: UID, ahora: AHORA });
    assert.equal(r.rechazados.length, 1);
  });

  it('un ticket que aún no llegó a la lista no se da por rechazado ni confirmado', () => {
    const registrados = [{ id: 'k9', codigo: 'TCK-009', ts: AHORA - 5000 }];
    const r = conciliarCierres({ registrados, tickets: [], uid: UID, ahora: AHORA });
    assert.deepEqual(r.registrados, registrados);
    assert.deepEqual([r.confirmados, r.rechazados], [[], []]);
  });

  it('un registro de más de siete días se descarta sin avisar', () => {
    const registrados = [{ id: 'k1', codigo: 'TCK-005', ts: AHORA - MS_VIGENCIA - 1 }];
    const r = conciliarCierres({ registrados, tickets: [ticket()], uid: UID, ahora: AHORA });
    assert.deepEqual([r.registrados, r.confirmados, r.rechazados], [[], [], []]);
  });

  it('dos cierres a la vez se concilian por separado', () => {
    const registrados = [{ id: 'a', codigo: 'TCK-001', ts: AHORA - 9 }, { id: 'b', codigo: 'TCK-002', ts: AHORA - 9 }];
    const tickets = [ticket({ id: 'a', Numero: 1 }), ticket({ id: 'b', Numero: 2, Estado: 'En Progreso' })];
    const r = conciliarCierres({ registrados, tickets, uid: UID, ahora: AHORA });
    assert.deepEqual(r.confirmados.map((x) => x.id), ['a']);
    assert.deepEqual(r.rechazados.map((x) => x.id), ['b']);
  });
});

describe('Almacén local de los registros', () => {
  it('guarda, lee y borra por persona', () => {
    const almacen = almacenFalso();
    const lista = [{ id: 'k1', codigo: 'TCK-005', ts: AHORA }];
    guardarRegistrados(almacen, UID, lista);
    assert.deepEqual(leerRegistrados(almacen, UID), lista);
    assert.deepEqual(leerRegistrados(almacen, 'otra'), []);
    guardarRegistrados(almacen, UID, []);
    assert.deepEqual(leerRegistrados(almacen, UID), []);
    assert.deepEqual(almacen.datos, {});
  });

  it('un almacén ausente, corrupto o que falla no rompe nada', () => {
    assert.deepEqual(leerRegistrados(null, UID), []);
    assert.deepEqual(leerRegistrados(almacenFalso({ [`fixent:cierres-pendientes:${UID}`]: '{no es json' }), UID), []);
    assert.deepEqual(leerRegistrados(almacenFalso({ [`fixent:cierres-pendientes:${UID}`]: '{"a":1}' }), UID), []);
    assert.deepEqual(leerRegistrados(almacenFalso({ [`fixent:cierres-pendientes:${UID}`]: '[{"id":1},{"id":"x","ts":5}]' }), UID), [{ id: 'x', ts: 5 }]);
    const roto = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('lleno'); }, removeItem: () => { throw new Error('bloqueado'); } };
    assert.deepEqual(leerRegistrados(roto, UID), []);
    assert.doesNotThrow(() => guardarRegistrados(roto, UID, [{ id: 'k1', ts: 1 }]));
    assert.doesNotThrow(() => guardarRegistrados(roto, UID, []));
  });
});

describe('Avisos de la conciliación', () => {
  it('sin cambios no hay avisos', () => {
    assert.deepEqual(avisosDeConciliacion({ confirmados: [], rechazados: [] }), []);
  });

  it('un cierre confirmado y uno rechazado, en español e inglés', () => {
    const avisos = avisosDeConciliacion({ confirmados: [{ codigo: 'TCK-005' }], rechazados: [{ codigo: 'TCK-006' }] });
    assert.equal(avisos.length, 2);
    assert.equal(avisos[0].tipo, 'sistema');
    assert.equal(avisos[0].titulo.es, 'Cierre enviado');
    assert.equal(avisos[0].mensaje.es, 'La tarea TCK-005 quedó registrada con la hora del servidor.');
    assert.equal(avisos[0].mensaje.en, 'Task TCK-005 was recorded with the server time.');
    assert.equal(avisos[1].tipo, 'alerta');
    assert.equal(avisos[1].titulo.es, 'No se pudo enviar el cierre');
    assert.match(avisos[1].mensaje.es, /^La tarea TCK-006 no quedó cerrada\. Revisa la lista/);
    assert.match(avisos[1].mensaje.en, /^Task TCK-006 was not closed\. Check the list/);
  });

  it('varios cierres se agrupan en un solo aviso por tipo', () => {
    const avisos = avisosDeConciliacion({
      confirmados: [{ codigo: 'TCK-001' }, { codigo: 'TCK-002' }, { codigo: 'TCK-003' }],
      rechazados: [{ codigo: 'TCK-004' }, { codigo: 'TCK-005' }],
    });
    assert.equal(avisos.length, 2);
    assert.equal(avisos[0].titulo.es, 'Cierres enviados');
    assert.equal(avisos[0].mensaje.es, '3 tareas quedaron registradas con la hora del servidor.');
    assert.equal(avisos[0].mensaje.en, '3 tasks were recorded with the server time.');
    assert.equal(avisos[1].titulo.en, 'The closings could not be sent');
    assert.match(avisos[1].mensaje.es, /TCK-004, TCK-005/);
  });

  it('todo aviso trae título, mensaje y hora en los dos idiomas', () => {
    for (const aviso of avisosDeConciliacion({ confirmados: [{ codigo: 'A' }], rechazados: [{ codigo: 'B' }] })) {
      for (const campo of ['titulo', 'mensaje', 'tiempo']) {
        assert.ok(aviso[campo].es && aviso[campo].en, campo);
      }
    }
  });
});
