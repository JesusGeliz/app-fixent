// Verificación de la regla de los esqueletos de carga (RD-066): aparecen solo si la carga pasa de 200 ms y, una vez
// visibles, se quedan al menos 0,5 s. Se prueba con un reloj y un programador simulados: no depende del tiempo real
// ni de React. Se ejecuta con `npm run test:unidad`.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MINIMO_ESQUELETO_MS, RETARDO_ESQUELETO_MS, crearControlEsqueleto, faseDeCarga } from '../../src/utils/esqueletoCarga.js';

// Reloj simulado: `avanzar(ms)` mueve el tiempo y dispara, en orden, los temporizadores que vencen.
function relojSimulado() {
  let tiempo = 0;
  let siguienteId = 1;
  const pendientes = new Map();
  return {
    ahora: () => tiempo,
    programar: (fn, ms) => { const id = siguienteId++; pendientes.set(id, { fn, vence: tiempo + ms }); return id; },
    cancelar: (id) => { pendientes.delete(id); },
    pendientes: () => pendientes.size,
    avanzar(ms) {
      const meta = tiempo + ms;
      for (;;) {
        const proximo = [...pendientes.entries()].filter(([, t]) => t.vence <= meta).sort((a, b) => a[1].vence - b[1].vence)[0];
        if (!proximo) break;
        const [id, { fn, vence }] = proximo;
        pendientes.delete(id);
        tiempo = vence;
        fn();
      }
      tiempo = meta;
    },
  };
}

function nuevoControl() {
  const reloj = relojSimulado();
  const cambios = [];
  const control = crearControlEsqueleto({ alCambiar: (visible) => cambios.push([reloj.ahora(), visible]), ...reloj });
  return { reloj, cambios, control };
}

describe('Constantes de la regla', () => {
  it('el esqueleto espera 200 ms y dura al menos 0,5 s', () => {
    assert.equal(RETARDO_ESQUELETO_MS, 200);
    assert.equal(MINIMO_ESQUELETO_MS, 500);
  });
});

describe('Fase de una carga', () => {
  it('sin datos pendientes y sin esqueleto: contenido listo', () => assert.equal(faseDeCarga(false, false), 'listo'));
  it('cargando y sin esqueleto todavía: espera, sin mostrar nada', () => assert.equal(faseDeCarga(true, false), 'espera'));
  it('con el esqueleto visible: esqueleto, haya terminado la carga o no', () => {
    assert.equal(faseDeCarga(true, true), 'esqueleto');
    assert.equal(faseDeCarga(false, true), 'esqueleto');
  });
});

describe('Carga rápida (menos de 200 ms)', () => {
  it('no muestra nunca el esqueleto', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    reloj.avanzar(150);
    control.actualizar(false);
    reloj.avanzar(2000);
    assert.deepEqual(cambios, []);
    assert.equal(control.visible(), false);
    assert.equal(reloj.pendientes(), 0, 'no queda ningún temporizador vivo');
  });

  it('termina justo antes del límite: 199 ms tampoco lo muestra', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    reloj.avanzar(199);
    control.actualizar(false);
    reloj.avanzar(1000);
    assert.deepEqual(cambios, []);
  });
});

describe('Carga lenta (más de 200 ms)', () => {
  it('aparece a los 200 ms', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    reloj.avanzar(199);
    assert.equal(control.visible(), false);
    reloj.avanzar(1);
    assert.deepEqual(cambios, [[200, true]]);
  });

  it('si los datos llegan a los 300 ms, el esqueleto ya está y se queda hasta completar 0,5 s (a los 700 ms)', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    reloj.avanzar(300);
    control.actualizar(false);
    reloj.avanzar(399);
    assert.equal(control.visible(), true, 'a los 699 ms sigue a la vista');
    reloj.avanzar(1);
    assert.deepEqual(cambios, [[200, true], [700, false]]);
  });

  it('si los datos tardan más de 0,5 s tras aparecer, se quita sin esperar más (en el siguiente instante)', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    reloj.avanzar(1500);
    control.actualizar(false);
    reloj.avanzar(0);
    assert.deepEqual(cambios, [[200, true], [1500, false]]);
  });

  it('si los datos llegan exactamente a los 700 ms, ya cumplió su mínimo y se quita de inmediato', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    reloj.avanzar(700);
    control.actualizar(false);
    reloj.avanzar(0);
    assert.deepEqual(cambios, [[200, true], [700, false]]);
  });
});

describe('Cargas repetidas', () => {
  it('si vuelve a cargar mientras el esqueleto espera su mínimo, sigue visible y no se reinicia', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    reloj.avanzar(300);
    control.actualizar(false); // pendiente quitarlo a los 700 ms
    reloj.avanzar(100);
    control.actualizar(true); // vuelve a cargar a los 400 ms
    reloj.avanzar(2000);
    assert.deepEqual(cambios, [[200, true]], 'sigue visible: nunca se quitó ni se volvió a poner');
    control.actualizar(false);
    reloj.avanzar(0);
    assert.deepEqual(cambios, [[200, true], [2400, false]]);
  });

  it('una segunda carga rápida después de una lenta no vuelve a mostrar el esqueleto', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    reloj.avanzar(300);
    control.actualizar(false);
    reloj.avanzar(1000);
    control.actualizar(true);
    reloj.avanzar(50);
    control.actualizar(false);
    reloj.avanzar(1000);
    assert.deepEqual(cambios, [[200, true], [700, false]]);
  });

  it('detener cancela el temporizador pendiente (desmontar la pantalla no deja nada vivo)', () => {
    const { reloj, cambios, control } = nuevoControl();
    control.actualizar(true);
    control.detener();
    reloj.avanzar(5000);
    assert.deepEqual(cambios, []);
    assert.equal(reloj.pendientes(), 0);
  });
});
