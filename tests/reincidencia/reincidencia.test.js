// Verificación de la reincidencia (RD-107): qué es una falla de un activo, el aviso «3 tickets del mismo activo en 90 días»
// y el análisis de Estadísticas (activos con fallas repetidas, repetición por especialidad, MTTR y MTBF).
// `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVOS_EN_BLOQUE,
  MINIMO_FALLAS_REPETIDAS,
  UMBRAL_AVISO_REINCIDENCIA,
  VENTANA_REINCIDENCIA_DIAS,
  analizarReincidencia,
  esFallaDeActivo,
  fallasPorActivo,
  reincidenciasAbiertas,
  resumenDeActivo,
} from '../../src/utils/reincidencia.js';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';

const HORA = 3600000;
const DIA = 24 * HORA;
const T0 = Date.UTC(2026, 7, 1, 15, 0, 0); // referencia: 1-ago-2026
const AHORA = T0 + 120 * DIA;
const ts = (ms) => ({ toMillis: () => ms });

let n = 0;
const ticket = (extra = {}) => {
  n += 1;
  return { id: `k${n}`, Estado: 'Abierto', ID_QR: 'q1', Creado_En: ts(T0 + n * 1000), Categoria_Nombre: 'Eléctrico', ...extra };
};
/** Un ticket creado `dias` días antes de AHORA. */
const haceDias = (dias, extra = {}) => ticket({ Creado_En: ts(AHORA - dias * DIA), ...extra });
const cerrado = (creado, cierre, extra = {}) => ticket({ Estado: 'Cerrado', Creado_En: ts(creado), Cerrado_En: ts(cierre), ...extra });

describe('Qué es una falla de un activo', () => {
  it('es un ticket con etiqueta QR, con fecha y que no se canceló', () => {
    assert.ok(esFallaDeActivo(ticket()));
    assert.ok(esFallaDeActivo(ticket({ Estado: 'En Progreso' })));
    assert.ok(esFallaDeActivo(ticket({ Estado: 'Cerrado' })));
  });

  it('no lo es un ticket sin etiqueta, uno cancelado, un servicio en campo ni uno sin fecha', () => {
    assert.ok(!esFallaDeActivo(ticket({ ID_QR: null })));
    assert.ok(!esFallaDeActivo(ticket({ ID_QR: undefined, Ubicacion_Manual: { Sede: 'Norte', Piso: '1', Zona: 'A' } })));
    assert.ok(!esFallaDeActivo(ticket({ Estado: 'Cancelado' })));
    assert.ok(!esFallaDeActivo(ticket({ Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 1' })));
    assert.ok(!esFallaDeActivo(ticket({ Creado_En: null })), 'un ticket con la escritura pendiente aún no tiene hora del servidor');
    assert.ok(!esFallaDeActivo(null));
  });

  it('las constantes son las del RD: 3 fallas en 90 días para avisar, 2 para listar', () => {
    assert.equal(UMBRAL_AVISO_REINCIDENCIA, 3);
    assert.equal(VENTANA_REINCIDENCIA_DIAS, 90);
    assert.equal(MINIMO_FALLAS_REPETIDAS, 2);
    assert.equal(ACTIVOS_EN_BLOQUE, 5);
  });
});

describe('Agrupar las fallas por activo', () => {
  it('separa por etiqueta y ordena de la más antigua a la más reciente', () => {
    const a3 = haceDias(1);
    const a1 = haceDias(30);
    const a2 = haceDias(10);
    const b1 = haceDias(5, { ID_QR: 'q2' });
    const grupos = fallasPorActivo([a3, b1, a1, a2, ticket({ ID_QR: null }), ticket({ Estado: 'Cancelado' })]);
    assert.deepEqual([...grupos.keys()].sort(), ['q1', 'q2']);
    assert.deepEqual(grupos.get('q1').map((t) => t.id), [a1.id, a2.id, a3.id]);
    assert.deepEqual(grupos.get('q2').map((t) => t.id), [b1.id]);
  });

  it('a igual hora, el orden es por ID: el resultado no depende del orden de la lista', () => {
    const mismaHora = ts(AHORA - DIA);
    const x = ticket({ id: 'b', Creado_En: mismaHora });
    const y = ticket({ id: 'a', Creado_En: mismaHora });
    assert.deepEqual(fallasPorActivo([x, y]).get('q1').map((t) => t.id), ['a', 'b']);
    assert.deepEqual(fallasPorActivo([y, x]).get('q1').map((t) => t.id), ['a', 'b']);
  });

  it('una lista vacía o sin definir no da grupos', () => {
    assert.equal(fallasPorActivo([]).size, 0);
    assert.equal(fallasPorActivo().size, 0);
  });
});

describe('Aviso: 3 tickets del mismo activo en 90 días', () => {
  it('marca el ticket abierto cuando el activo suma 3 fallas en la ventana, con cuántas son', () => {
    const viejo1 = cerrado(AHORA - 60 * DIA, AHORA - 59 * DIA);
    const viejo2 = cerrado(AHORA - 30 * DIA, AHORA - 29 * DIA);
    const actual = haceDias(1);
    const marcados = reincidenciasAbiertas([viejo1, viejo2, actual], AHORA);
    assert.deepEqual([...marcados.entries()], [[actual.id, 3]]);
  });

  it('con 2 fallas no marca nada', () => {
    const viejo = cerrado(AHORA - 30 * DIA, AHORA - 29 * DIA);
    assert.equal(reincidenciasAbiertas([viejo, haceDias(1)], AHORA).size, 0);
  });

  it('una falla fuera de la ventana de 90 días no cuenta', () => {
    const fuera = cerrado(AHORA - 100 * DIA, AHORA - 99 * DIA);
    const a = cerrado(AHORA - 30 * DIA, AHORA - 29 * DIA);
    const actual = haceDias(1);
    assert.equal(reincidenciasAbiertas([fuera, a, actual], AHORA).size, 0);
    const dentro = cerrado(AHORA - 89 * DIA, AHORA - 88 * DIA);
    assert.equal(reincidenciasAbiertas([dentro, a, actual], AHORA).get(actual.id), 3);
  });

  it('cuenta fallas de 4 y 5 y lo dice con el número real', () => {
    const cerrados = [80, 60, 40].map((d) => cerrado(AHORA - d * DIA, AHORA - (d - 1) * DIA));
    const actual = haceDias(1);
    assert.equal(reincidenciasAbiertas([...cerrados, actual], AHORA).get(actual.id), 4);
    const mas = cerrado(AHORA - 20 * DIA, AHORA - 19 * DIA);
    assert.equal(reincidenciasAbiertas([...cerrados, mas, actual], AHORA).get(actual.id), 5);
  });

  it('solo marca lo que sigue abierto: un ticket cerrado cuenta, pero no recibe el aviso', () => {
    const tickets = [60, 30, 5].map((d) => cerrado(AHORA - d * DIA, AHORA - (d - 1) * DIA));
    assert.equal(reincidenciasAbiertas(tickets, AHORA).size, 0);
  });

  it('un ticket en progreso también se marca', () => {
    const viejos = [60, 30].map((d) => cerrado(AHORA - d * DIA, AHORA - (d - 1) * DIA));
    const enProgreso = haceDias(2, { Estado: 'En Progreso' });
    assert.equal(reincidenciasAbiertas([...viejos, enProgreso], AHORA).get(enProgreso.id), 3);
  });

  it('un ticket cancelado no cuenta como falla', () => {
    const viejo = cerrado(AHORA - 30 * DIA, AHORA - 29 * DIA);
    const cancelado = haceDias(10, { Estado: 'Cancelado' });
    assert.equal(reincidenciasAbiertas([viejo, cancelado, haceDias(1)], AHORA).size, 0);
  });

  it('no mezcla activos distintos', () => {
    const q1 = [60, 30].map((d) => cerrado(AHORA - d * DIA, AHORA - (d - 1) * DIA));
    const otro = haceDias(1, { ID_QR: 'q2' });
    assert.equal(reincidenciasAbiertas([...q1, otro], AHORA).size, 0);
  });

  it('ni un ticket sin etiqueta ni un servicio en campo suman al activo', () => {
    // Dos fallas del activo (una cerrada y la actual) más dos tickets que no son del activo: siguen siendo 2, no 4.
    const viejo = cerrado(AHORA - 30 * DIA, AHORA - 29 * DIA);
    const sinEtiqueta = haceDias(5, { ID_QR: null, Ubicacion_Manual: { Sede: 'Norte', Piso: '1', Zona: 'A' } });
    const servicio = haceDias(4, { ID_QR: null, Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 1' });
    assert.equal(reincidenciasAbiertas([viejo, sinEtiqueta, servicio, haceDias(1)], AHORA).size, 0);
  });

  it('un ticket abierto más antiguo que la ventana no se marca', () => {
    const viejoAbierto = haceDias(95);
    const recientes = [20, 10].map((d) => cerrado(AHORA - d * DIA, AHORA - (d - 1) * DIA));
    const otroAbierto = haceDias(1);
    const marcados = reincidenciasAbiertas([viejoAbierto, ...recientes, otroAbierto], AHORA);
    assert.ok(!marcados.has(viejoAbierto.id));
    assert.equal(marcados.get(otroAbierto.id), 3);
  });

  it('el umbral y la ventana se pueden cambiar', () => {
    const viejo = cerrado(AHORA - 30 * DIA, AHORA - 29 * DIA);
    const actual = haceDias(1);
    assert.equal(reincidenciasAbiertas([viejo, actual], AHORA, { umbral: 2 }).get(actual.id), 2);
    assert.equal(reincidenciasAbiertas([viejo, actual], AHORA, { umbral: 2, ventanaDias: 20 }).size, 0);
  });

  it('una falla creada un instante después de «ahora» (reloj atrasado) cuenta', () => {
    const viejos = [60, 30].map((d) => cerrado(AHORA - d * DIA, AHORA - (d - 1) * DIA));
    const futura = ticket({ Creado_En: ts(AHORA + 2000) });
    assert.equal(reincidenciasAbiertas([...viejos, futura], AHORA).get(futura.id), 3);
  });
});

describe('MTTR y MTBF de un activo', () => {
  // Activo con tres fallas: cierre en 4 h, cierre en 2 h y una abierta.
  const f1 = cerrado(T0, T0 + 4 * HORA);
  const f2 = cerrado(T0 + 10 * DIA, T0 + 10 * DIA + 2 * HORA);
  const f3 = ticket({ Creado_En: ts(T0 + 25 * DIA) });
  const resumen = resumenDeActivo([f1, f2, f3]);

  it('el MTTR es el promedio de cierre menos creación en las fallas cerradas', () => {
    assert.equal(resumen.mttrMin, 180); // (240 + 120) / 2
    assert.equal(resumen.reparaciones, 2);
  });

  it('el MTBF es el promedio del tiempo sin fallar, del cierre de una falla a la siguiente', () => {
    // 10 días − 4 h = 236 h = 14.160 min; 15 días − 2 h = 358 h = 21.480 min.
    assert.equal(resumen.mtbfMin, (14160 + 21480) / 2);
    assert.equal(resumen.intervalos, 2);
  });

  it('cuenta fallas, repeticiones, abiertas y la fecha de la última', () => {
    assert.equal(resumen.total, 3);
    assert.equal(resumen.repetidas, 2);
    assert.equal(resumen.abiertas, 1);
    assert.equal(resumen.ultimaMs, T0 + 25 * DIA);
  });

  it('un ticket cerrado sin hora de cierre (anterior al cierre con evidencia) no entra a ninguna de las dos', () => {
    const sinHora = ticket({ Estado: 'Cerrado', Creado_En: ts(T0), Cerrado_En: null });
    const siguiente = cerrado(T0 + 5 * DIA, T0 + 5 * DIA + HORA);
    const r = resumenDeActivo([sinHora, siguiente]);
    assert.equal(r.mttrMin, 60, 'solo la que tiene hora de cierre');
    assert.equal(r.mtbfMin, null, 'sin cierre de la primera no se puede medir el intervalo');
    assert.equal(r.intervalos, 0);
  });

  it('sin cierres no hay MTTR ni MTBF, nunca un cero inventado', () => {
    const r = resumenDeActivo([ticket({ Creado_En: ts(T0) }), ticket({ Creado_En: ts(T0 + DIA) })]);
    assert.equal(r.mttrMin, null);
    assert.equal(r.mtbfMin, null);
  });

  it('una sola falla no tiene MTBF', () => {
    const r = resumenDeActivo([cerrado(T0, T0 + HORA)]);
    assert.equal(r.mtbfMin, null);
    assert.equal(r.mttrMin, 60);
    assert.equal(r.repetidas, 0);
  });

  it('un cierre anterior a la creación (dato inconsistente) se ignora', () => {
    const raro = ticket({ Estado: 'Cerrado', Creado_En: ts(T0 + DIA), Cerrado_En: ts(T0) });
    assert.equal(resumenDeActivo([raro]).mttrMin, null);
  });

  it('una falla creada antes del cierre de la anterior (no debería pasar) no da un intervalo negativo', () => {
    const a = cerrado(T0, T0 + 5 * DIA);
    const b = ticket({ Creado_En: ts(T0 + 2 * DIA) });
    assert.equal(resumenDeActivo([a, b]).mtbfMin, null);
  });
});

describe('Estadísticas: activos con fallas repetidas', () => {
  const ubicaciones = [
    { id: 'q1', Sede: 'Sede Norte', Piso: '2', Zona: 'Cuarto técnico', Equipo: 'Bomba 1' },
    { id: 'q2', Sede: 'Sede Sur', Piso: '1', Zona: 'Lobby' },
    { id: 'q3', Sede: 'Sede Sur', Piso: '3', Zona: 'Terraza', Equipo: 'Planta' },
  ];
  const conjunto = () => [
    // q1: 3 fallas (la última, la más reciente del conjunto)
    cerrado(T0, T0 + 4 * HORA, { ID_QR: 'q1', Categoria_Nombre: 'Eléctrico' }),
    cerrado(T0 + 10 * DIA, T0 + 10 * DIA + 2 * HORA, { ID_QR: 'q1', Categoria_Nombre: 'Eléctrico' }),
    ticket({ ID_QR: 'q1', Creado_En: ts(T0 + 25 * DIA), Categoria_Nombre: 'Plomería' }),
    // q2: 2 fallas
    cerrado(T0 + 2 * DIA, T0 + 2 * DIA + HORA, { ID_QR: 'q2', Categoria_Nombre: 'Plomería' }),
    cerrado(T0 + 30 * DIA, T0 + 30 * DIA + HORA, { ID_QR: 'q2', Categoria_Nombre: 'Plomería' }),
    // q3: 1 falla (no es una repetición)
    cerrado(T0 + 3 * DIA, T0 + 3 * DIA + HORA, { ID_QR: 'q3', Categoria_Nombre: 'Eléctrico' }),
    // fuera del análisis
    ticket({ ID_QR: 'q1', Estado: 'Cancelado', Creado_En: ts(T0 + 40 * DIA) }),
    ticket({ ID_QR: null, Creado_En: ts(T0 + 41 * DIA), Ubicacion_Manual: { Sede: 'Norte', Piso: '1', Zona: 'A' } }),
    ticket({ ID_QR: null, Creado_En: ts(T0 + 42 * DIA), Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 1' }),
  ];

  it('lista solo los activos con 2 o más fallas, del que más tiene al que menos', () => {
    const { activos } = analizarReincidencia(conjunto(), { ubicaciones });
    assert.deepEqual(activos.map((a) => [a.idQR, a.total]), [['q1', 3], ['q2', 2]]);
  });

  it('cada activo trae su etiqueta, sus repeticiones, su última falla, MTTR y MTBF', () => {
    const [q1, q2] = analizarReincidencia(conjunto(), { ubicaciones }).activos;
    assert.equal(q1.ubicacion.Equipo, 'Bomba 1');
    assert.equal(q1.repetidas, 2);
    assert.equal(q1.abiertas, 1);
    assert.equal(q1.ultimaMs, T0 + 25 * DIA);
    assert.equal(q1.mttrMin, 180);
    assert.equal(q1.mtbfMin, (14160 + 21480) / 2);
    assert.equal(q2.mttrMin, 60);
    assert.equal(q2.mtbfMin, 28 * 24 * 60 - 60); // 30 d − 2 d − 1 h de la falla anterior cerrada a la siguiente
  });

  it('con el mismo número de fallas, va primero el que falló más recientemente', () => {
    const tickets = [
      cerrado(T0, T0 + HORA, { ID_QR: 'q1' }), cerrado(T0 + 5 * DIA, T0 + 5 * DIA + HORA, { ID_QR: 'q1' }),
      cerrado(T0 + 1 * DIA, T0 + 1 * DIA + HORA, { ID_QR: 'q2' }), cerrado(T0 + 9 * DIA, T0 + 9 * DIA + HORA, { ID_QR: 'q2' }),
    ];
    assert.deepEqual(analizarReincidencia(tickets, { ubicaciones }).activos.map((a) => a.idQR), ['q2', 'q1']);
  });

  it('una etiqueta borrada no rompe el análisis: el activo sale sin ubicación', () => {
    const tickets = [cerrado(T0, T0 + HORA, { ID_QR: 'borrada' }), cerrado(T0 + DIA, T0 + DIA + HORA, { ID_QR: 'borrada' })];
    const [activo] = analizarReincidencia(tickets, { ubicaciones }).activos;
    assert.equal(activo.ubicacion, null);
    assert.equal(activo.total, 2);
  });

  it('el resumen cuenta las fallas analizadas, las repeticiones y el porcentaje', () => {
    const { resumen } = analizarReincidencia(conjunto(), { ubicaciones });
    // Fallas: q1 ×3, q2 ×2, q3 ×1 = 6. Repeticiones: 2 + 1 + 0 = 3 (50 %). Dos activos con repeticiones.
    assert.deepEqual(resumen, { fallas: 6, repeticiones: 3, activos: 2, porcentaje: 50 });
  });

  it('por especialidad, cuenta el segundo ticket o posterior de cada activo', () => {
    const { porEspecialidad } = analizarReincidencia(conjunto(), { ubicaciones });
    // q1: Eléctrico (1.ª), Eléctrico (repite), Plomería (repite). q2: Plomería (1.ª), Plomería (repite). q3: Eléctrico (1.ª).
    // Eléctrico: 3 tickets, 1 repetido (33 %). Plomería: 3 tickets, 2 repetidos (67 %).
    assert.deepEqual(porEspecialidad, [
      { clave: 'Plomería', total: 3, repetidas: 2, porcentaje: 67 },
      { clave: 'Eléctrico', total: 3, repetidas: 1, porcentaje: 33 },
    ]);
  });

  it('una especialidad sin repeticiones no aparece, y la falta de especialidad usa el texto que se le pase', () => {
    const tickets = [
      cerrado(T0, T0 + HORA, { ID_QR: 'q1', Categoria_Nombre: null }), cerrado(T0 + DIA, T0 + DIA + HORA, { ID_QR: 'q1', Categoria_Nombre: null }),
      cerrado(T0, T0 + HORA, { ID_QR: 'q2', Categoria_Nombre: 'Aire' }),
    ];
    const { porEspecialidad } = analizarReincidencia(tickets, { ubicaciones, sinEspecialidad: 'Sin especialidad' });
    assert.deepEqual(porEspecialidad.map((f) => f.clave), ['Sin especialidad']);
  });

  it('sin tickets o sin repeticiones el resultado es vacío y el porcentaje nulo', () => {
    assert.deepEqual(analizarReincidencia([]), { activos: [], porEspecialidad: [], resumen: { fallas: 0, repeticiones: 0, activos: 0, porcentaje: null } });
    const uno = analizarReincidencia([cerrado(T0, T0 + HORA)]);
    assert.equal(uno.activos.length, 0);
    assert.equal(uno.resumen.fallas, 1);
    assert.equal(uno.resumen.porcentaje, 0);
  });

  it('un ticket cancelado no cuenta ni como falla ni como repetición', () => {
    const tickets = [cerrado(T0, T0 + HORA, { ID_QR: 'q1' }), ticket({ ID_QR: 'q1', Estado: 'Cancelado', Creado_En: ts(T0 + DIA) })];
    const r = analizarReincidencia(tickets, { ubicaciones });
    assert.equal(r.activos.length, 0);
    assert.equal(r.resumen.fallas, 1);
  });

  it('el resultado no depende del orden en que lleguen los tickets', () => {
    const lista = conjunto();
    const inversa = [...lista].reverse();
    assert.deepEqual(analizarReincidencia(inversa, { ubicaciones }), analizarReincidencia(lista, { ubicaciones }));
  });
});
