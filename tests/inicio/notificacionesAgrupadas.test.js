// Verificación de la campana (RD-067): orden de más reciente a más antiguo, avisos del mismo tipo juntos y conteo.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { agruparNotificaciones, contarSinLeer, marcaDeAviso, ordenarRecientesPrimero } from '../../src/utils/notificacionesAgrupadas.js';

const sinTecnico = (n, timestamp, extra = {}) => ({ id: `cuenta_sinTecnico_t${n}`, tipo: 'alerta', titulo: { es: 'Ticket sin técnico disponible' }, mensaje: { es: `TCK-${n}` }, leido: false, snoozed: false, timestamp, ...extra });
const otro = (id, timestamp, extra = {}) => ({ id, tipo: 'sistema', titulo: { es: id }, mensaje: { es: id }, leido: false, snoozed: false, timestamp, ...extra });

describe('Orden de la campana', () => {
  it('siempre de la más reciente a la más antigua, entienda la marca como número o como Timestamp', () => {
    const lista = [otro('a', 100), otro('b', { toMillis: () => 300 }), otro('c', 200), otro('d', undefined)];
    assert.deepEqual(ordenarRecientesPrimero(lista).map((x) => x.id), ['b', 'c', 'a', 'd']);
    assert.equal(marcaDeAviso(lista[1]), 300);
    assert.equal(marcaDeAviso(lista[3]), 0);
  });

  it('con la misma marca el orden es estable (por identificador)', () => {
    const lista = [otro('x1', 5), otro('x3', 5), otro('x2', 5)];
    assert.deepEqual(ordenarRecientesPrimero(lista).map((x) => x.id), ['x3', 'x2', 'x1']);
    assert.deepEqual(ordenarRecientesPrimero([...lista].reverse()).map((x) => x.id), ['x3', 'x2', 'x1']);
  });

  it('no modifica la lista original', () => {
    const lista = [otro('a', 1), otro('b', 2)];
    ordenarRecientesPrimero(lista);
    assert.deepEqual(lista.map((x) => x.id), ['a', 'b']);
  });
});

describe('Avisos del mismo tipo en uno solo', () => {
  it('dos o más «sin técnico» se juntan en un aviso que dice cuántos son y ocupa el lugar del más reciente', () => {
    const lista = [otro('antes', 50), sinTecnico(1, 100), sinTecnico(2, 300), otro('medio', 200), sinTecnico(3, 150)];
    const vista = agruparNotificaciones(lista);
    assert.deepEqual(vista.map((x) => x.id), ['grupo:sinTecnico', 'medio', 'antes']);
    const grupo = vista[0];
    assert.equal(grupo.grupo, true);
    assert.equal(grupo.titulo.es, '3 tickets sin técnico disponible');
    assert.deepEqual(grupo.miembros.map((m) => m.id), ['cuenta_sinTecnico_t2', 'cuenta_sinTecnico_t3', 'cuenta_sinTecnico_t1']);
    assert.equal(grupo.timestamp, 300);
    assert.equal(grupo.destino.estado, 'sinTecnico');
  });

  it('un solo aviso no se agrupa, y los de otro tipo nunca', () => {
    const vista = agruparNotificaciones([sinTecnico(1, 100), otro('a', 90), otro('b', 80)]);
    assert.deepEqual(vista.map((x) => x.id), ['cuenta_sinTecnico_t1', 'a', 'b']);
    assert.equal(vista[0].grupo, undefined);
  });

  it('el grupo está leído solo si todos sus avisos lo están', () => {
    const algunos = agruparNotificaciones([sinTecnico(1, 100, { leido: true }), sinTecnico(2, 200)]);
    assert.equal(algunos[0].leido, false);
    const todos = agruparNotificaciones([sinTecnico(1, 100, { leido: true }), sinTecnico(2, 200, { leido: true })]);
    assert.equal(todos[0].leido, true);
  });

  it('lleva la cuenta en inglés y no pierde ningún aviso', () => {
    const lista = Array.from({ length: 10 }, (_, i) => sinTecnico(i, 1000 + i));
    const [grupo] = agruparNotificaciones(lista);
    assert.equal(grupo.titulo.en, '10 tickets with no technician available');
    assert.equal(grupo.miembros.length, 10);
  });
});

describe('Cuántos hay sin leer', () => {
  it('un grupo cuenta como un solo aviso y los pospuestos no cuentan', () => {
    const vista = agruparNotificaciones([sinTecnico(1, 1), sinTecnico(2, 2), sinTecnico(3, 3), otro('a', 4), otro('b', 5, { leido: true }), otro('c', 6, { snoozed: true })]);
    assert.equal(contarSinLeer(vista), 2);
  });
});
