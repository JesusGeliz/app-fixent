// Verificación del periodo «Personalizado» (RD-067): orden, límites, calendario del mes y textos del rango. Funciones puras con
// fechas fijas en hora de Colombia. No usan Firebase. Se ejecutan con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAXIMO_DIAS_ESTADISTICAS, celdasDelMes, diasDelRango, etiquetaRango, inicioDeDia, limitarRango, nombresDeDias, ordenarRango, sumarDias, sumarMeses, tituloDeMes, ventanaRango,
} from '../../src/utils/rangoPersonalizado.js';

const dia = (anio, mes, d) => new Date(anio, mes - 1, d).getTime(); // inicio local del día
const AHORA = new Date(2026, 10, 24, 15, 0, 0).getTime(); // 24-nov-2026, 15:00

describe('Rango de días', () => {
  it('cuenta los días incluyendo los dos extremos, y un solo día vale 1', () => {
    assert.equal(diasDelRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 3) }), 1);
    assert.equal(diasDelRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 17) }), 15);
    assert.equal(diasDelRango({ desde: dia(2026, 2, 27), hasta: dia(2026, 3, 2) }), 4); // cruza el fin de febrero
  });

  it('ordena las dos fechas tocadas sin importar cuál fue primero y las lleva a inicio de día', () => {
    const tarde = new Date(2026, 10, 17, 18, 30).getTime();
    const temprano = new Date(2026, 10, 3, 9, 0).getTime();
    assert.deepEqual(ordenarRango(tarde, temprano), { desde: dia(2026, 11, 3), hasta: dia(2026, 11, 17) });
    assert.deepEqual(ordenarRango(temprano, tarde), { desde: dia(2026, 11, 3), hasta: dia(2026, 11, 17) });
  });

  it('nunca pasa de hoy y respeta el tope de días conservando el día final elegido', () => {
    assert.deepEqual(limitarRango({ desde: dia(2026, 11, 20), hasta: dia(2026, 12, 5) }, { maximo: AHORA }), { desde: dia(2026, 11, 20), hasta: dia(2026, 11, 24) });
    assert.deepEqual(limitarRango({ desde: dia(2026, 12, 1), hasta: dia(2026, 12, 5) }, { maximo: AHORA }), { desde: dia(2026, 11, 24), hasta: dia(2026, 11, 24) });
    const largo = limitarRango({ desde: dia(2025, 1, 1), hasta: dia(2026, 11, 20) }, { maximo: AHORA, maximoDias: MAXIMO_DIAS_ESTADISTICAS });
    assert.equal(largo.hasta, dia(2026, 11, 20));
    assert.equal(diasDelRango(largo), MAXIMO_DIAS_ESTADISTICAS);
  });

  it('sumar días y meses cruza fines de mes y de año', () => {
    assert.equal(sumarDias(dia(2026, 12, 31), 1), dia(2027, 1, 1));
    assert.equal(sumarDias(dia(2026, 3, 1), -1), dia(2026, 2, 28));
    assert.equal(sumarMeses(dia(2026, 11, 24), 1), dia(2026, 12, 1));
    assert.equal(sumarMeses(dia(2026, 1, 15), -1), dia(2025, 12, 1));
    assert.equal(inicioDeDia(new Date(2026, 10, 24, 23, 59).getTime()), dia(2026, 11, 24));
  });
});

describe('Calendario del mes', () => {
  it('tiene 42 celdas con la semana empezando en lunes (noviembre de 2026 empieza en domingo)', () => {
    const celdas = celdasDelMes(dia(2026, 11, 1));
    assert.equal(celdas.length, 42);
    // El 1 de noviembre de 2026 es domingo: la primera semana lleva seis días de octubre antes.
    assert.equal(celdas[6].ms, dia(2026, 11, 1));
    assert.equal(celdas[0].ms, dia(2026, 10, 26));
    assert.equal(celdas.filter((c) => c.delMes).length, 30);
    assert.ok(celdas.slice(0, 6).every((c) => !c.delMes));
  });

  it('un mes que empieza en lunes no lleva días del mes anterior y febrero bisiesto tiene 29', () => {
    const junio = celdasDelMes(dia(2026, 6, 1)); // el 1 de junio de 2026 es lunes
    assert.equal(junio[0].ms, dia(2026, 6, 1));
    assert.equal(celdasDelMes(dia(2028, 2, 1)).filter((c) => c.delMes).length, 29);
  });

  it('las celdas son días consecutivos, también cuando el mes cruza un cambio de hora', () => {
    const celdas = celdasDelMes(dia(2026, 3, 1));
    celdas.slice(1).forEach((c, i) => assert.equal(c.ms, sumarDias(celdas[i].ms, 1)));
  });

  it('los nombres de los días van de lunes a domingo', () => {
    assert.deepEqual(nombresDeDias('es'), ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do']);
    assert.deepEqual(nombresDeDias('en'), ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
  });

  it('el título del mes lleva mayúscula y año', () => {
    assert.equal(tituloDeMes(dia(2026, 11, 1), 'es'), 'Noviembre 2026');
    assert.equal(tituloDeMes(dia(2026, 11, 1), 'en'), 'November 2026');
  });
});

describe('Textos del rango', () => {
  it('sin año si es del año actual; con año si algún extremo es de otro', () => {
    assert.equal(etiquetaRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 17) }, 'es', AHORA), '3 nov – 17 nov');
    assert.equal(etiquetaRango({ desde: dia(2025, 12, 28), hasta: dia(2026, 1, 3) }, 'es', AHORA), '28 dic 2025 – 3 ene 2026');
    assert.equal(etiquetaRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 17) }, 'en', AHORA), 'Nov 3 – Nov 17');
  });

  it('un solo día se escribe una vez', () => {
    assert.equal(etiquetaRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 3) }, 'es', AHORA), '3 nov');
  });

  it('la ventana de la frase dice «entre el … y el …» o «el …»', () => {
    assert.equal(ventanaRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 17) }, 'es', AHORA), 'entre el 3 nov y el 17 nov');
    assert.equal(ventanaRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 3) }, 'es', AHORA), 'el 3 nov');
    assert.equal(ventanaRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 17) }, 'en', AHORA), 'between Nov 3 and Nov 17');
    assert.equal(ventanaRango({ desde: dia(2026, 11, 3), hasta: dia(2026, 11, 3) }, 'en', AHORA), 'on Nov 3');
  });
});
