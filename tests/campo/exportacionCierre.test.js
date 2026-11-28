// Columnas «Cerrado» y «Causa de la falla» de la exportación administrativa (Auditoría Final, RD-111): qué lleva cada celda, que
// nunca se invente una hora o una causa, y que los textos en español e inglés tengan las mismas claves. `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { datosDeCierre } from '../../src/utils/exportacionCierre.js';
import { CAUSAS_FALLA, ETIQUETAS_CAUSA } from '../../src/utils/cierreTarea.js';
import { fechaHoraLocal } from '../../src/utils/csv.js';

const CIERRE = Date.UTC(2026, 10, 24, 19, 30, 0); // 2:30 p. m. en Colombia
const ts = (ms) => ({ toMillis: () => ms });
const cerrado = (extra = {}) => ({ id: 't1', Estado: 'Cerrado', Cerrado_En: ts(CIERRE), ...extra });
const fuente = readFileSync(new URL('../../src/components/panel/SeccionExportacion.jsx', import.meta.url), 'utf8');

describe('Exportación: columnas de cierre', () => {
  it('un ticket cerrado trae su hora de cierre y la causa en el idioma pedido', () => {
    const d = datosDeCierre(cerrado({ Causa_Falla: 'DESGASTE_NORMAL' }), 'es');
    assert.equal(d.cerradoMs, CIERRE);
    assert.equal(d.causa, 'Desgaste normal');
    assert.equal(fechaHoraLocal(d.cerradoMs), '2026-11-24 14:30');
    assert.equal(datosDeCierre(cerrado({ Causa_Falla: 'DESGASTE_NORMAL' }), 'en').causa, 'Normal wear');
  });

  it('cada causa válida tiene su texto en las dos lenguas, y ninguna sale como código', () => {
    for (const causa of CAUSAS_FALLA) {
      assert.ok(ETIQUETAS_CAUSA.es[causa] && ETIQUETAS_CAUSA.en[causa], causa);
      assert.equal(datosDeCierre(cerrado({ Causa_Falla: causa }), 'es').causa, ETIQUETAS_CAUSA.es[causa]);
      assert.equal(datosDeCierre(cerrado({ Causa_Falla: causa }), 'en').causa, ETIQUETAS_CAUSA.en[causa]);
    }
  });

  it('un cierre sin causa dice «Sin indicar», igual que la Bandeja', () => {
    assert.equal(datosDeCierre(cerrado(), 'es').causa, 'Sin indicar');
    assert.equal(datosDeCierre(cerrado(), 'en').causa, 'Not specified');
    assert.equal(datosDeCierre(cerrado({ Causa_Falla: '' }), 'es').causa, 'Sin indicar');
  });

  it('un cierre anterior al cierre con evidencia no tiene hora: la celda queda vacía, no se inventa una', () => {
    const d = datosDeCierre({ id: 'viejo', Estado: 'Cerrado' }, 'es');
    assert.equal(d.cerradoMs, 0);
    assert.equal(fechaHoraLocal(d.cerradoMs), '');
    assert.equal(d.causa, 'Sin indicar');
  });

  it('un ticket que no está cerrado no lleva hora ni causa, aunque tenga datos sueltos', () => {
    for (const Estado of ['Abierto', 'En Progreso', 'Cancelado']) {
      assert.deepEqual(datosDeCierre({ id: 'x', Estado, Cerrado_En: ts(CIERRE), Causa_Falla: 'OTRA' }, 'es'), { cerradoMs: 0, causa: '' }, Estado);
    }
  });

  it('tolera un ticket ausente', () => {
    assert.deepEqual(datosDeCierre(undefined, 'es'), { cerradoMs: 0, causa: '' });
    assert.deepEqual(datosDeCierre(null, 'en'), { cerradoMs: 0, causa: '' });
  });

  it('un código desconocido se muestra tal cual y no rompe la fila', () => {
    assert.equal(datosDeCierre(cerrado({ Causa_Falla: 'CODIGO_NUEVO' }), 'es').causa, 'CODIGO_NUEVO');
  });
});

describe('Exportación: conexión de las columnas de cierre', () => {
  it('son las dos últimas columnas de los tickets, después de las de servicio en campo', () => {
    const iServicio = fuente.indexOf('...(conServicios ? columnasDeServicio : [])');
    const iCerrado = fuente.indexOf('etiqueta: t.c.cerrado');
    const iCausa = fuente.indexOf('etiqueta: t.c.causaFalla');
    const iFin = fuente.indexOf("archivo: 'tickets'");
    assert.ok(iServicio > 0 && iCerrado > iServicio && iCausa > iCerrado && iFin > iCausa);
  });

  it('las dos columnas usan el cálculo común', () => {
    assert.match(fuente, /fechaHoraLocal\(datosDeCierre\(x, idioma\)\.cerradoMs\)/);
    assert.match(fuente, /datosDeCierre\(x, idioma\)\.causa/);
  });

  it('los encabezados existen en español y en inglés', () => {
    const es = fuente.slice(fuente.indexOf('es: {'), fuente.indexOf('en: {'));
    const en = fuente.slice(fuente.indexOf('en: {'));
    assert.match(es, /cerrado: 'Cerrado', causaFalla: 'Causa de la falla'/);
    assert.match(en, /cerrado: 'Closed', causaFalla: 'Cause of the failure'/);
  });
});
