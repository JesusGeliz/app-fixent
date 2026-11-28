// Continuidad de la pantalla de arranque (RD-070): la animación de React retoma la fase de la de `index.html`.
// Sin navegador: un documento falso con la misma forma que usa el código. Se ejecuta con `npm run test:unidad`.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { faseDeArranque, retrasoDeFase } from '../../src/utils/arranque.js';

const documentoConAnimacion = (currentTime, duration, delay = 0) => ({
  querySelector: (selector) => (selector === '.fx-arranque-brillo > i'
    ? { getAnimations: () => [{ currentTime, effect: { getComputedTiming: () => ({ duration, delay }) } }] }
    : null),
});

describe('retrasoDeFase', () => {
  it('devuelve la fase del ciclo en negativo', () => {
    assert.equal(retrasoDeFase(500, 1800), -500);
    assert.equal(retrasoDeFase(1800 + 250, 1800), -250);
    assert.equal(retrasoDeFase(5400, 1800), -0);
  });

  it('con datos que no sirven no retrasa nada', () => {
    for (const [tiempo, duracion] of [[undefined, 1800], [null, 1800], [NaN, 1800], [-5, 1800], [500, 0], [500, undefined], [500, 'x']]) {
      assert.equal(retrasoDeFase(tiempo, duracion), 0, `${tiempo} / ${duracion}`);
    }
  });
});

describe('faseDeArranque', () => {
  it('lee el tiempo y la duración de la animación del documento', () => {
    assert.equal(faseDeArranque(documentoConAnimacion(2300, 1800)), -500);
  });

  it('descuenta el retraso de la animación que ya estaba en pantalla', () => {
    // Una pantalla de arranque de React arrancó con retraso -1300 ms y lleva 200 ms: va en la fase 1500, no en la 200.
    assert.equal(faseDeArranque(documentoConAnimacion(200, 1800, -1300)), -1500);
    // Pasado un ciclo completo vuelve a empezar.
    assert.equal(faseDeArranque(documentoConAnimacion(700, 1800, -1300)), -200);
  });

  it('sin la pantalla de index.html (o sin soporte) devuelve 0', () => {
    assert.equal(faseDeArranque({ querySelector: () => null }), 0);
    assert.equal(faseDeArranque({ querySelector: () => ({}) }), 0);
    assert.equal(faseDeArranque({ querySelector: () => ({ getAnimations: () => [] }) }), 0);
    assert.equal(faseDeArranque(undefined), 0);
  });
});
