// El aviso de reincidencia en «Requieren atención ahora» (RD-107): el motivo «reincidencia» de un ticket abierto cuyo activo
// lleva 3 fallas o más en 90 días, sus textos en español e inglés y su conexión con la pantalla. `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { asuntosDeAtencion } from '../../src/utils/atencionInicio.js';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';

const MIN = 60000;
const HORA = 3600000;
const DIA = 24 * HORA;
const AHORA = Date.UTC(2026, 10, 24, 19, 0, 0);
const ts = (ms) => ({ toMillis: () => ms });
const ESPECIALIDADES = [{ id: 'esp1', nombre: 'Eléctrico', estado: 'Activa', sla_base: 24 }];
const tecnico = { id: 't1', nombre: 'Técnico 1', rol: 'tecnico', estado: 'Activo', uidAuth: 'u-t1', ID_Especialidad: 'esp1' };

let n = 0;
const falla = (extra = {}) => {
  n += 1;
  return { id: `k${n}`, Estado: 'Abierto', ID_QR: 'q1', Impacto: 'Medio', Creado_En: ts(AHORA - HORA), ID_Categoria_Falla: 'esp1', ID_Tecnico: 't1', ...extra };
};
const cerrada = (dias, extra = {}) => falla({ Estado: 'Cerrado', Creado_En: ts(AHORA - dias * DIA), Cerrado_En: ts(AHORA - dias * DIA + 2 * HORA), ...extra });
const asuntos = (tickets, ahora = AHORA) => asuntosDeAtencion({
  tickets, especialidades: ESPECIALIDADES, personal: [tecnico], jornadaPorTecnico: new Map(), ahora, umbrales: { sinAsignarMin: 60, toleranciaMin: 15 },
});
const delTicket = (lista, ticket) => lista.find((a) => a.clave === `ticket:${ticket.id}`);

describe('Atención: reincidencia del activo', () => {
  it('el tercer ticket abierto del mismo activo en 90 días es un asunto aunque no tenga ningún otro problema', () => {
    const actual = falla();
    const asunto = delTicket(asuntos([cerrada(60), cerrada(30), actual]), actual);
    assert.deepEqual(asunto.motivos, ['reincidencia']);
    assert.equal(asunto.repeticiones, 3);
    assert.equal(asunto.esperaMs, HORA, 'la espera es lo que lleva el ticket abierto');
  });

  it('con 2 fallas no es un asunto', () => {
    const actual = falla();
    assert.equal(delTicket(asuntos([cerrada(30), actual]), actual), undefined);
  });

  it('el aviso se apaga solo al cerrar el ticket: no queda por 90 días', () => {
    const cerradaAhora = falla({ Estado: 'Cerrado', Cerrado_En: ts(AHORA - 10 * MIN) });
    const lista = asuntos([cerrada(60), cerrada(30), cerradaAhora]);
    assert.equal(lista.length, 0);
  });

  it('una falla fuera de los 90 días no cuenta para el aviso', () => {
    const actual = falla();
    assert.equal(delTicket(asuntos([cerrada(100), cerrada(30), actual]), actual), undefined);
  });

  it('se suma a los otros motivos y dice cuántas fallas son', () => {
    const actual = falla({ ID_Tecnico: null, Creado_En: ts(AHORA - 3 * HORA) });
    const asunto = delTicket(asuntos([cerrada(80), cerrada(40), cerrada(10), actual]), actual);
    assert.deepEqual(asunto.motivos, ['sinTecnico', 'reincidencia']);
    assert.equal(asunto.repeticiones, 4);
    assert.equal(asunto.esperaMs, 3 * HORA);
  });

  it('un ticket que ya era un asunto por su SLA sigue siendo uno solo, con los dos motivos', () => {
    const actual = falla({ Creado_En: ts(AHORA - 30 * HORA) }); // SLA de 24 h vencido
    const lista = asuntos([cerrada(60), cerrada(30), actual]);
    assert.equal(lista.filter((a) => a.clave === `ticket:${actual.id}`).length, 1);
    assert.deepEqual(delTicket(lista, actual).motivos, ['sla', 'reincidencia']);
  });

  it('un ticket sin repetición no lleva el campo «repeticiones»', () => {
    const lento = falla({ ID_Tecnico: null, Creado_En: ts(AHORA - 3 * HORA) });
    const asunto = delTicket(asuntos([lento]), lento);
    assert.deepEqual(asunto.motivos, ['sinTecnico']);
    assert.ok(!('repeticiones' in asunto));
  });

  it('un ticket sin etiqueta, un servicio en campo y un ticket cancelado no suman al activo', () => {
    const actual = falla();
    const manual = falla({ ID_QR: null, Creado_En: ts(AHORA - 5 * DIA), Ubicacion_Manual: { Sede: 'Norte', Piso: '1', Zona: 'A' } });
    const servicio = falla({ ID_QR: null, Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica', Direccion: 'Calle 1', Creado_En: ts(AHORA - 6 * DIA) });
    const cancelado = falla({ Estado: 'Cancelado', Creado_En: ts(AHORA - 7 * DIA) });
    assert.equal(delTicket(asuntos([cerrada(30), manual, servicio, cancelado, actual]), actual), undefined);
  });

  it('dos activos distintos no se mezclan', () => {
    const otro = falla({ ID_QR: 'q2' });
    assert.equal(delTicket(asuntos([cerrada(60), cerrada(30), otro]), otro), undefined);
  });

  it('la lista sigue ordenada por espera: el reincidente recién creado va al final', () => {
    const reincidente = falla({ Creado_En: ts(AHORA - 10 * MIN) });
    const sinTecnico = falla({ ID_QR: 'q9', ID_Tecnico: null, Creado_En: ts(AHORA - 5 * HORA) });
    const lista = asuntos([cerrada(60), cerrada(30), reincidente, sinTecnico]);
    assert.deepEqual(lista.map((a) => a.clave), [`ticket:${sinTecnico.id}`, `ticket:${reincidente.id}`]);
  });
});

describe('Atención: reincidencia, textos y pantalla', () => {
  const tarjeta = readFileSync(new URL('../../src/components/panel/inicio/TarjetaAsunto.jsx', import.meta.url), 'utf8');
  const atencion = readFileSync(new URL('../../src/utils/atencionInicio.js', import.meta.url), 'utf8');

  it('la tarjeta dice «N tickets del mismo activo en 90 días» en español e inglés, con el número real', () => {
    assert.match(tarjeta, /reincidencia: \(n\) => `\$\{n\} tickets del mismo activo en 90 días`/);
    assert.match(tarjeta, /reincidencia: \(n\) => `\$\{n\} tickets for the same asset in 90 days`/);
    assert.match(tarjeta, /t\.reincidencia\(asunto\.repeticiones\)/);
  });

  it('tiene icono propio y no cuenta como grave: no pinta la tarjeta de rojo', () => {
    assert.match(tarjeta, /reincidencia: Repeat\b/);
    assert.match(tarjeta, /const grave = motivos\.includes\('sla'\) \|\| motivos\.includes\('horaVencida'\) \|\| motivos\.includes\('bloqueo'\);/);
  });

  it('la lista usa la misma función que Estadísticas para decidir qué es reincidencia', () => {
    assert.match(atencion, /import \{ reincidenciasAbiertas \} from '\.\/reincidencia';/);
    assert.match(atencion, /reincidenciasAbiertas\(tickets, ahora\)/);
  });

  it('los textos no llevan exclamaciones ni comillas del español en inglés', () => {
    const lineas = tarjeta.split('\n').filter((l) => l.includes('reincidencia: (n)'));
    assert.equal(lineas.length, 2);
    lineas.forEach((l) => { assert.ok(!l.includes('!')); });
    assert.ok(!lineas[1].includes('«'));
  });
});
