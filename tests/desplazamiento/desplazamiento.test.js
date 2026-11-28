// Verificación del desplazamiento suave de «Volver arriba» (RD-067): la curva, la duración y que se corte al tocar.
// Sin navegador ni Firebase: un elemento y un reloj falsos. Se ejecuta con `npm run test:unidad`.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { desplazarHasta, duracionPara, posicionEn, suavizado } from '../../src/utils/desplazamiento.js';

describe('Curva y duración', () => {
  it('suavizado empieza en 0, termina en 1 y nunca baja', () => {
    assert.equal(suavizado(0), 0);
    assert.equal(suavizado(1), 1);
    assert.equal(suavizado(0.5), 0.5);
    let previo = 0;
    for (let i = 1; i <= 100; i += 1) { const v = suavizado(i / 100); assert.ok(v >= previo); previo = v; }
    assert.equal(suavizado(-3), 0);
    assert.equal(suavizado(9), 1);
  });

  it('la duración crece con la distancia pero se queda entre 260 y 650 ms', () => {
    assert.equal(duracionPara(100), 260);
    assert.ok(duracionPara(2000) > duracionPara(500));
    assert.equal(duracionPara(100000), 650);
    assert.equal(duracionPara(-100000), 650);
  });

  it('posicionEn interpola entre el origen y el destino', () => {
    assert.equal(posicionEn(1000, 0, 0, 400), 1000);
    assert.equal(posicionEn(1000, 0, 400, 400), 0);
    assert.equal(posicionEn(1000, 0, 200, 400), 500);
    assert.equal(posicionEn(1000, 0, 10, 0), 0);
  });
});

const elementoFalso = (scrollTop) => {
  const escuchas = new Map();
  return {
    scrollTop,
    addEventListener: (evento, f) => escuchas.set(evento, f),
    removeEventListener: (evento) => escuchas.delete(evento),
    disparar: (evento) => escuchas.get(evento)?.(),
    escuchas,
  };
};

// Reloj y cuadros controlados a mano.
const banco = () => {
  let ahora = 0;
  let pendiente = null;
  return {
    ahora: () => ahora,
    pedirCuadro: (f) => { pendiente = f; return 1; },
    cancelarCuadro: () => { pendiente = null; },
    avanzar: (ms) => { ahora += ms; const f = pendiente; pendiente = null; f?.(); },
    hayPendiente: () => pendiente !== null,
  };
};

describe('desplazarHasta', () => {
  it('sin animar salta directo al destino', () => {
    const el = elementoFalso(1800);
    desplazarHasta(el, 0, { animar: false });
    assert.equal(el.scrollTop, 0);
  });

  it('animado baja de a poco, llega exactamente al destino y limpia sus escuchas', () => {
    const el = elementoFalso(2000);
    const b = banco();
    desplazarHasta(el, 0, { animar: true, ahora: b.ahora, pedirCuadro: b.pedirCuadro, cancelarCuadro: b.cancelarCuadro });
    assert.equal(el.escuchas.size, 4);
    b.avanzar(100);
    assert.ok(el.scrollTop > 0 && el.scrollTop < 2000, `posición intermedia inesperada: ${el.scrollTop}`);
    let previo = el.scrollTop;
    for (let i = 0; i < 20 && b.hayPendiente(); i += 1) { b.avanzar(50); assert.ok(el.scrollTop <= previo); previo = el.scrollTop; }
    assert.equal(el.scrollTop, 0);
    assert.equal(b.hayPendiente(), false);
    assert.equal(el.escuchas.size, 0);
  });

  it('se corta en cuanto la persona toca la rueda y no la pelea después', () => {
    const el = elementoFalso(2000);
    const b = banco();
    desplazarHasta(el, 0, { animar: true, ahora: b.ahora, pedirCuadro: b.pedirCuadro, cancelarCuadro: b.cancelarCuadro });
    b.avanzar(100);
    const enElMomento = el.scrollTop;
    el.disparar('wheel');
    assert.equal(b.hayPendiente(), false);
    assert.equal(el.scrollTop, enElMomento);
  });

  it('el botón de cancelar que devuelve detiene el movimiento', () => {
    const el = elementoFalso(900);
    const b = banco();
    const cancelar = desplazarHasta(el, 0, { animar: true, ahora: b.ahora, pedirCuadro: b.pedirCuadro, cancelarCuadro: b.cancelarCuadro });
    b.avanzar(60);
    cancelar();
    assert.equal(b.hayPendiente(), false);
    assert.equal(el.escuchas.size, 0);
  });

  it('si ya está arriba (o casi) no anima', () => {
    const el = elementoFalso(1);
    const b = banco();
    desplazarHasta(el, 0, { animar: true, ahora: b.ahora, pedirCuadro: b.pedirCuadro, cancelarCuadro: b.cancelarCuadro });
    assert.equal(el.scrollTop, 0);
    assert.equal(b.hayPendiente(), false);
  });

  it('sin elemento no falla', () => {
    assert.doesNotThrow(() => desplazarHasta(null, 0, { animar: true })());
  });
});
