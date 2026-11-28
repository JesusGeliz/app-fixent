// Verificación de las columnas de servicio en campo de la exportación administrativa (RD-100): qué valor lleva cada celda, que
// los números lleguen a Excel como números y que los textos en español e inglés tengan las mismas claves. Sin Firebase ni
// navegador. Se ejecuta con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';
import { datosDeServicio, hayServiciosEnCampo } from '../../src/utils/exportacionServicios.js';
import { celdasDeFilas } from '../../src/utils/xlsx.js';

const MIN = 60000;
const HORA = 3600000;
const PROGRAMADO = Date.UTC(2026, 10, 24, 19, 0, 0); // 2:00 p. m. en Colombia
const ts = (ms) => ({ toMillis: () => ms });
const servicio = (extra = {}) => ({
  id: 's1', Tipo: TIPO_SERVICIO_CAMPO, Estado: 'Abierto', Cliente: 'Clínica Norte', Direccion: 'Calle 10 #5-20', Programado_Para: ts(PROGRAMADO), ...extra,
});
const interno = (extra = {}) => ({ id: 'i1', Estado: 'Abierto', Titulo_Autogenerado: 'Bomba', ...extra });

describe('Exportación: ¿lleva columnas de servicio?', () => {
  it('solo si la empresa tiene algún servicio en campo', () => {
    assert.equal(hayServiciosEnCampo([interno(), interno()]), false);
    assert.equal(hayServiciosEnCampo([interno(), servicio()]), true);
  });
  it('tolera una lista ausente o vacía', () => {
    assert.equal(hayServiciosEnCampo([]), false);
    assert.equal(hayServiciosEnCampo(undefined), false);
    assert.equal(hayServiciosEnCampo(null), false);
  });
});

describe('Exportación: datos de un servicio', () => {
  it('un ticket interno no es servicio', () => {
    assert.deepEqual(datosDeServicio(interno(), PROGRAMADO), { servicio: false });
  });

  it('un servicio sin iniciar trae cliente, dirección y hora, y ninguna llegada', () => {
    const d = datosDeServicio(servicio(), PROGRAMADO - HORA);
    assert.equal(d.servicio, true);
    assert.equal(d.cliente, 'Clínica Norte');
    assert.equal(d.direccion, 'Calle 10 #5-20');
    assert.equal(d.programado, PROGRAMADO);
    assert.equal(d.enCamino, null);
    assert.equal(d.viajeMin, null);
    assert.equal(d.llegada, null);
    assert.equal(d.minutos, null);
    assert.equal(d.plazoVencido, false);
  });

  it('sin hora programada no hay hora ni llegada que medir', () => {
    const d = datosDeServicio(servicio({ Programado_Para: undefined }), PROGRAMADO);
    assert.equal(d.programado, null);
    assert.equal(d.llegada, null);
    assert.equal(d.plazoVencido, false);
  });

  it('llegada a tiempo, antes y tarde con sus minutos', () => {
    const aTiempo = datosDeServicio(servicio({ Estado: 'En Progreso', Iniciado_En: ts(PROGRAMADO + 10 * MIN) }), PROGRAMADO + HORA);
    assert.equal(aTiempo.llegada, 'aTiempo');
    assert.equal(aTiempo.minutos, 0);
    const antes = datosDeServicio(servicio({ Estado: 'En Progreso', Iniciado_En: ts(PROGRAMADO - 12 * MIN) }), PROGRAMADO + HORA);
    assert.equal(antes.llegada, 'antes');
    assert.equal(antes.minutos, 12);
    const tarde = datosDeServicio(servicio({ Estado: 'Cerrado', Iniciado_En: ts(PROGRAMADO + 20 * MIN) }), PROGRAMADO + 5 * HORA);
    assert.equal(tarde.llegada, 'tarde');
    assert.equal(tarde.minutos, 20);
  });

  it('la tolerancia de la empresa cambia lo que es «tarde»', () => {
    const ticket = servicio({ Estado: 'En Progreso', Iniciado_En: ts(PROGRAMADO + 20 * MIN) });
    assert.equal(datosDeServicio(ticket, PROGRAMADO + HORA, 15).llegada, 'tarde');
    assert.equal(datosDeServicio(ticket, PROGRAMADO + HORA, 30).llegada, 'aTiempo');
  });

  it('el tiempo de viaje sale en minutos enteros y solo con las dos marcas', () => {
    const d = datosDeServicio(servicio({ En_Camino_En: ts(PROGRAMADO - 25 * MIN), Iniciado_En: ts(PROGRAMADO + 5 * MIN + 20000), Estado: 'En Progreso' }), PROGRAMADO + HORA);
    assert.equal(d.viajeMin, 30);
    assert.equal(d.enCamino, PROGRAMADO - 25 * MIN);
    const sinInicio = datosDeServicio(servicio({ En_Camino_En: ts(PROGRAMADO - 25 * MIN) }), PROGRAMADO - 20 * MIN);
    assert.equal(sinInicio.viajeMin, null);
    assert.equal(sinInicio.enCamino, PROGRAMADO - 25 * MIN);
  });

  it('el plazo vencido sigue la misma regla de Atención: hora más tolerancia, sin salir ni iniciar', () => {
    assert.equal(datosDeServicio(servicio(), PROGRAMADO + 15 * MIN).plazoVencido, false);
    assert.equal(datosDeServicio(servicio(), PROGRAMADO + 16 * MIN).plazoVencido, true);
    assert.equal(datosDeServicio(servicio({ En_Camino_En: ts(PROGRAMADO) }), PROGRAMADO + HORA).plazoVencido, false);
    assert.equal(datosDeServicio(servicio({ Estado: 'Cerrado', Iniciado_En: ts(PROGRAMADO + 40 * MIN) }), PROGRAMADO + 5 * HORA).plazoVencido, false);
  });

  it('un cliente o dirección ausentes salen como texto vacío', () => {
    const d = datosDeServicio(servicio({ Cliente: undefined, Direccion: undefined }), PROGRAMADO);
    assert.equal(d.cliente, '');
    assert.equal(d.direccion, '');
  });
});

describe('Exportación: celdas del archivo Excel', () => {
  const columnas = [
    { etiqueta: 'Texto', valor: (x) => x.a },
    { etiqueta: 'Número', valor: (x) => x.n },
  ];

  it('un número va como número y un texto como texto', () => {
    const { datos } = celdasDeFilas(columnas, [{ a: 'hola', n: 42 }]);
    assert.deepEqual(datos[0][0], { value: 'hola', type: String });
    assert.deepEqual(datos[0][1], { value: 42, type: Number });
  });

  it('el cero es un número válido, no una celda vacía', () => {
    const { datos } = celdasDeFilas(columnas, [{ a: 'x', n: 0 }]);
    assert.deepEqual(datos[0][1], { value: 0, type: Number });
  });

  it('un valor vacío, nulo o ausente deja la celda vacía', () => {
    const { datos } = celdasDeFilas(columnas, [{ a: '', n: null }, { a: undefined, n: undefined }]);
    assert.deepEqual(datos, [[null, null], [null, null]]);
  });

  it('un texto que parece fórmula sigue siendo texto', () => {
    const { datos } = celdasDeFilas(columnas, [{ a: '=1+1', n: 1 }, { a: '+cmd', n: 2 }, { a: '@SUM(A1)', n: 3 }]);
    datos.forEach((fila) => assert.equal(fila[0].type, String));
    assert.equal(datos[0][0].value, '=1+1');
  });

  it('un número escrito como texto («30») no se convierte en número', () => {
    const { datos } = celdasDeFilas(columnas, [{ a: '30', n: '30' }]);
    assert.equal(datos[0][1].type, String);
  });

  it('los textos para calcular anchos salen como cadenas', () => {
    const { textos } = celdasDeFilas(columnas, [{ a: 'hola', n: 42 }, { a: null, n: undefined }]);
    assert.deepEqual(textos, [['hola', '42'], ['', '']]);
  });
});

describe('Exportación: pantalla', () => {
  const fuente = readFileSync(new URL('../../src/components/panel/SeccionExportacion.jsx', import.meta.url), 'utf8');

  it('las columnas de servicio van al final de la tabla de tickets y solo si hay servicios', () => {
    const descripcion = fuente.indexOf("{ etiqueta: t.c.descripcion, valor: (x) => x.Descripcion }");
    const servicios = fuente.indexOf('...(conServicios ? columnasDeServicio : [])');
    assert.ok(descripcion > 0 && servicios > descripcion, 'las columnas de servicio deben ir después de «Descripción»');
    assert.match(fuente, /const conServicios = hayServiciosEnCampo\(tickets\);/);
  });

  it('un servicio deja vacía la celda «SLA vencido» en lugar de decir «No»', () => {
    assert.match(fuente, /esServicioEnCampo\(x\) \? '' : sino\(slaVencido\(x, especialidades, ahora\)\)/);
  });

  it('el Panel le pasa la tolerancia de la empresa', () => {
    const panel = readFileSync(new URL('../../src/components/Panel.jsx', import.meta.url), 'utf8');
    assert.match(panel, /<SeccionExportacion[\s\S]*?toleranciaMin=\{Number\(configuracion\.toleranciaPuntualidadMin\)\}[\s\S]*?\/>/);
  });

  it('los textos nuevos tienen las mismas claves en español e inglés', () => {
    const bloque = fuente.match(/const TEXTOS = (\{[\s\S]*?\n\});/);
    assert.ok(bloque);
    const textos = new Function(`return (${bloque[1]});`)();
    const claves = (valor, ruta = '') => (valor && typeof valor === 'object'
      ? Object.entries(valor).flatMap(([clave, hijo]) => claves(hijo, `${ruta}.${clave}`))
      : [ruta]);
    assert.deepEqual(claves(textos.es).sort(), claves(textos.en).sort());
    ['tipo', 'cliente', 'direccion', 'programado', 'enCamino', 'viaje', 'puntualidad', 'minutosDif', 'plazoVencido'].forEach((clave) => {
      assert.ok(textos.es.c[clave] && textos.en.c[clave], `falta la columna ${clave}`);
    });
    assert.deepEqual(Object.keys(textos.es.llegadas), ['aTiempo', 'antes', 'tarde']);
    assert.deepEqual(Object.keys(textos.es.tipos), ['sedes', 'campo']);
  });
});
