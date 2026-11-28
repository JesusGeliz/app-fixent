// Verificación del desempeño del equipo (RD-065, RD-067): el resumen del periodo es una lista con una alerta por fila, las más
// importantes primero y cada una con su cifra y sus técnicos; cada técnico lleva su código, y las alertas por técnico cuadran con
// un conteo independiente.
// Datos construidos a mano con marcas de tiempo numéricas. No usan Firebase. Se ejecutan con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { desempenoEquipo } from '../../src/utils/desempenoEquipo.js';

const HORA = 3600000;
// 24-nov-2026, 15:00 en Colombia (20:00 UTC).
const AHORA = Date.UTC(2026, 10, 24, 20, 0, 0);
const ESPECIALIDADES = [{ id: 'm1', nombre: 'Eléctrico', estado: 'Activa', sla_base: 4 }];

const tecnico = (id, extra = {}) => ({ id, nombre: `Técnico ${id}`, rol: 'tecnico', estado: 'Activo', uidAuth: `u-${id}`, ID_Especialidad: 'm1', ...extra });
let contador = 0;
const ticket = (extra = {}) => ({
  id: `k${++contador}`, Estado: 'Abierto', Creado_En: AHORA - 2 * HORA, ID_Categoria_Falla: 'm1', ID_Tecnico: 't1', ...extra,
});
const calcular = (tickets, personal) => desempenoEquipo({ tickets, personal, especialidades: ESPECIALIDADES, dias: 7, ahora: AHORA });

describe('Resumen del periodo del equipo', () => {
  // t1 concentra la carga, t3 no tiene nada; hay SLA vencido, un bloqueo y un ticket sin técnico: cinco notas posibles.
  const personal = [tecnico('t1'), tecnico('t2'), tecnico('t3')];
  const tickets = [
    ...Array.from({ length: 5 }, () => ticket()),
    ticket({ ID_Tecnico: 't2', Creado_En: AHORA - 10 * HORA }), // SLA vencido (4 h)
    ticket({ ID_Tecnico: 't2', Suspension_Tipo: 'BLOQUEO' }),
    ticket({ ID_Tecnico: null }),
  ];
  const { lectura } = calcular(tickets, personal);

  it('muestra una fila por cada alerta que existe, con lo que pide una acción primero', () => {
    assert.deepEqual(lectura.map((n) => n.clave), ['vencidos', 'bloqueados', 'sinTecnico', 'concentracion', 'sinCarga']);
    assert.equal(new Set(lectura.map((n) => n.clave)).size, lectura.length, 'como máximo una fila por tipo');
  });

  it('cada fila lleva su cifra y los técnicos implicados con la suya', () => {
    const de = (clave) => lectura.find((n) => n.clave === clave);
    assert.equal(de('vencidos').cantidad, 1);
    assert.deepEqual(de('vencidos').tecnicos, [{ id: 't2', nombre: 'Técnico t2', cantidad: 1 }]);
    assert.equal(de('bloqueados').cantidad, 1);
    assert.deepEqual(de('bloqueados').tecnicos, [{ id: 't2', nombre: 'Técnico t2', cantidad: 1 }]);
    assert.equal(de('sinTecnico').cantidad, 1);
    assert.deepEqual(de('sinTecnico').tecnicos, []);
    assert.equal(de('concentracion').porcentaje, 71); // 5 de 7 tickets asignados
    assert.deepEqual(de('concentracion').tecnicos, [{ id: 't1', nombre: 'Técnico t1', cantidad: 5 }]);
    assert.equal(de('sinCarga').cantidad, 1);
    assert.deepEqual(de('sinCarga').tecnicos, [{ id: 't3', nombre: 'Técnico t3' }]);
  });

  it('con varios técnicos en una alerta, la cifra de la fila es la suma de las suyas', () => {
    const dos = [
      ticket({ ID_Tecnico: 't1', Creado_En: AHORA - 10 * HORA }), ticket({ ID_Tecnico: 't1', Creado_En: AHORA - 11 * HORA }),
      ticket({ ID_Tecnico: 't2', Creado_En: AHORA - 12 * HORA }), ticket({ ID_Tecnico: 't3' }), ticket({ ID_Tecnico: 't3' }),
    ];
    const vencidos = calcular(dos, personal).lectura.find((n) => n.clave === 'vencidos');
    assert.equal(vencidos.cantidad, 3);
    assert.equal(vencidos.tecnicos.reduce((suma, x) => suma + x.cantidad, 0), vencidos.cantidad);
    assert.deepEqual(vencidos.tecnicos.map((x) => x.id), ['t1', 't2']);
  });

  it('con pocos datos, esa advertencia va primero', () => {
    const { lectura: poca } = calcular([ticket(), ticket({ Creado_En: AHORA - 10 * HORA })], personal);
    assert.equal(poca[0].clave, 'pocosDatos');
  });

  it('sin alertas ni desequilibrio dice solo que está equilibrado', () => {
    const repartidos = [1, 2, 3].flatMap((n) => Array.from({ length: 2 }, () => ticket({ ID_Tecnico: `t${n}`, Estado: 'Cerrado', Cerrado_En: AHORA - HORA })));
    assert.deepEqual(calcular(repartidos, personal).lectura.map((n) => n.clave), ['equilibrado']);
  });
});

describe('Filas por técnico', () => {
  const personal = [tecnico('t1', { Numero: 3 }), tecnico('t2'), tecnico('t3', { rol: undefined })];
  const tickets = [
    ticket({ ID_Tecnico: 't1', Creado_En: AHORA - 9 * HORA }), // vencido
    ticket({ ID_Tecnico: 't1', Suspension_Tipo: 'BLOQUEO' }),
    ticket({ ID_Tecnico: 't1', Suspension_Tipo: 'PAUSA' }), // una pausa no es alerta
    ticket({ ID_Tecnico: 't1', Estado: 'Cerrado', Cerrado_En: AHORA - HORA }),
    ticket({ ID_Tecnico: 't2' }),
  ];
  const { filas } = calcular(tickets, personal);
  const de = (id) => filas.find((f) => f.id === id);

  it('cada técnico lleva su código TEC-001: con número consecutivo o, si aún no lo tiene, la referencia corta', () => {
    assert.equal(de('t1').codigo, 'TEC-003');
    assert.match(de('t2').codigo, /^TEC-[A-Z0-9]{1,6}$/);
    assert.match(de('t3').codigo, /^TEC-/);
  });

  it('las alertas (SLA vencido y bloqueos) cuadran con el conteo a mano', () => {
    assert.equal(de('t1').slaVencidos, 1);
    assert.equal(de('t1').bloqueados, 1);
    assert.equal(de('t2').slaVencidos + de('t2').bloqueados, 0);
    // El bloqueado y el pausado siguen abiertos; el cerrado no.
    assert.equal(de('t1').abiertos, 3);
  });
});
