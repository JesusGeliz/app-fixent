// El reloj del SLA se detiene mientras haya un bloqueo justificado de un tercero (RD-110, RD-069): qué bloqueos lo detienen, cómo
// se calcula el vencimiento con las paradas y que reglas, escritura y pantallas hablen de lo mismo. `npm run test:unidad`.
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MOTIVOS_POR_TIPO, MOTIVOS_QUE_DETIENEN_SLA, detieneElSla, paradaDeSlaAlReanudar } from '../../src/utils/suspension.js';
import { paradasDeSla, slaVencido, tiempoDetenidoMs, vencimientoPorHoras, vencimientoSla } from '../../src/utils/metricasTickets.js';

const H = 3600000;
const T0 = Date.UTC(2026, 10, 20, 14, 0, 0);
const ESPECIALIDADES = [{ id: 'elec', sla_base: '4' }, { id: 'sin', sla_base: '' }];
const ticket = (extra = {}) => ({ id: 'T1', Estado: 'En Progreso', ID_Categoria_Falla: 'elec', Creado_En: T0, ...extra });
const bloqueo = (motivo, desde) => ({ Suspension_Tipo: 'BLOQUEO', Suspension_Motivo: motivo, Suspension_Desde: desde });
const parada = (desdeH, hastaH) => ({ Desde: T0 + desdeH * H, Hasta: T0 + hastaH * H });
const leer = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');

describe('SLA detenido: qué bloqueos detienen el reloj', () => {
  it('son los cuatro bloqueos que dependen de alguien ajeno al equipo técnico', () => {
    assert.deepEqual([...MOTIVOS_QUE_DETIENEN_SLA].sort(), ['ACCESO_RESTRINGIDO', 'ESPERA_APROBACION', 'ESPERA_TERCERO', 'FALTA_REPUESTO']);
    for (const motivo of MOTIVOS_QUE_DETIENEN_SLA) assert.ok(MOTIVOS_POR_TIPO.BLOQUEO.includes(motivo), `${motivo} es un motivo de bloqueo`);
  });

  it('la condición insegura, «Otro» y cualquier pausa no lo detienen', () => {
    assert.equal(detieneElSla(ticket(bloqueo('CONDICION_INSEGURA', T0))), false);
    assert.equal(detieneElSla(ticket(bloqueo('OTRO', T0))), false);
    for (const motivo of MOTIVOS_POR_TIPO.PAUSA) assert.equal(detieneElSla(ticket({ Suspension_Tipo: 'PAUSA', Suspension_Motivo: motivo })), false);
    assert.equal(detieneElSla(ticket()), false);
    assert.equal(detieneElSla(null), false);
  });

  it('cada bloqueo de tercero lo detiene', () => {
    for (const motivo of MOTIVOS_QUE_DETIENEN_SLA) assert.equal(detieneElSla(ticket(bloqueo(motivo, T0))), true);
  });
});

describe('SLA detenido: paradas y tiempo detenido', () => {
  it('un ticket sin paradas cuenta cero, también los anteriores a esta regla', () => {
    assert.deepEqual(paradasDeSla(ticket()), []);
    assert.equal(tiempoDetenidoMs(ticket(), T0 + 10 * H), 0);
    assert.equal(tiempoDetenidoMs(null, T0), 0);
  });

  it('suma las paradas terminadas', () => {
    const t = ticket({ SLA_Paradas: { p2: parada(1, 3), p4: parada(5, 5.5) } });
    assert.equal(tiempoDetenidoMs(t), 2.5 * H);
    assert.equal(tiempoDetenidoMs(t, T0 + 20 * H), 2.5 * H);
  });

  it('ignora las paradas sin sentido: sin una hora, con el fin antes del inicio o de otro tipo', () => {
    const t = ticket({ SLA_Paradas: { p2: { Desde: T0 }, p4: parada(3, 1), p6: null, p8: parada(1, 2) } });
    assert.equal(paradasDeSla(t).length, 1);
    assert.equal(tiempoDetenidoMs(t), H);
    assert.deepEqual(paradasDeSla(ticket({ SLA_Paradas: 'x' })), []);
  });

  it('suma lo que lleva la parada en curso solo si se pasa «ahora» y el bloqueo es de tercero', () => {
    const t = ticket({ SLA_Paradas: { p2: parada(1, 2) }, ...bloqueo('ESPERA_TERCERO', T0 + 3 * H) });
    assert.equal(tiempoDetenidoMs(t, T0 + 5 * H), 3 * H);
    assert.equal(tiempoDetenidoMs(t), H);
    const inseguro = ticket({ ...bloqueo('CONDICION_INSEGURA', T0 + 3 * H) });
    assert.equal(tiempoDetenidoMs(inseguro, T0 + 5 * H), 0);
  });

  it('una parada en curso con un inicio sin hora o en el futuro no resta ni inventa tiempo', () => {
    assert.equal(tiempoDetenidoMs(ticket(bloqueo('ESPERA_TERCERO', null)), T0 + 5 * H), 0);
    assert.equal(tiempoDetenidoMs(ticket(bloqueo('ESPERA_TERCERO', T0 + 9 * H)), T0 + 5 * H), 0);
  });

  it('lee las horas de Firestore (Timestamp) igual que milisegundos', () => {
    const marca = (ms) => ({ toMillis: () => ms });
    const t = ticket({ SLA_Paradas: { p2: { Desde: marca(T0 + H), Hasta: marca(T0 + 3 * H) } } });
    assert.equal(tiempoDetenidoMs(t), 2 * H);
  });
});

describe('SLA detenido: vencimiento', () => {
  it('sin paradas es la creación más la meta, como antes', () => {
    assert.equal(vencimientoSla(ticket(), ESPECIALIDADES, T0 + H), T0 + 4 * H);
    assert.equal(vencimientoSla(ticket(), ESPECIALIDADES), T0 + 4 * H);
  });

  it('las paradas terminadas lo corren por lo que duraron', () => {
    const t = ticket({ SLA_Paradas: { p2: parada(1, 4) } });
    assert.equal(vencimientoSla(t, ESPECIALIDADES, T0 + 5 * H), T0 + 7 * H);
  });

  it('con un bloqueo de tercero vigente el vencimiento se corre junto con «ahora»: lo que faltaba sigue faltando', () => {
    const t = ticket(bloqueo('FALTA_REPUESTO', T0 + 3 * H));
    const faltaA = (ahora) => vencimientoSla(t, ESPECIALIDADES, ahora) - ahora;
    assert.equal(faltaA(T0 + 3 * H), H);
    assert.equal(faltaA(T0 + 5 * H), H);
    assert.equal(faltaA(T0 + 30 * H), H);
  });

  it('un plazo que no estaba vencido al bloquear no vence durante el bloqueo, y vence si se reanuda y sigue', () => {
    const bloqueado = ticket(bloqueo('ESPERA_TERCERO', T0 + 3 * H));
    assert.equal(slaVencido(bloqueado, ESPECIALIDADES, T0 + 50 * H), false);
    const reanudado = ticket({ SLA_Paradas: { p2: parada(3, 8) } });
    assert.equal(slaVencido(reanudado, ESPECIALIDADES, T0 + 8.5 * H), false);
    assert.equal(slaVencido(reanudado, ESPECIALIDADES, T0 + 9.1 * H), true);
  });

  it('un plazo que ya estaba vencido al bloquear sigue vencido durante el bloqueo', () => {
    const t = ticket(bloqueo('ESPERA_TERCERO', T0 + 6 * H));
    assert.equal(slaVencido(t, ESPECIALIDADES, T0 + 6 * H), true);
    assert.equal(slaVencido(t, ESPECIALIDADES, T0 + 20 * H), true);
  });

  it('una pausa y la condición insegura no mueven el vencimiento', () => {
    assert.equal(vencimientoSla(ticket({ Suspension_Tipo: 'PAUSA', Suspension_Motivo: 'DESCANSO', Suspension_Desde: T0 + H }), ESPECIALIDADES, T0 + 9 * H), T0 + 4 * H);
    assert.equal(vencimientoSla(ticket(bloqueo('CONDICION_INSEGURA', T0 + H)), ESPECIALIDADES, T0 + 9 * H), T0 + 4 * H);
    assert.equal(slaVencido(ticket(bloqueo('CONDICION_INSEGURA', T0 + H)), ESPECIALIDADES, T0 + 9 * H), true);
  });

  it('sin meta o sin fecha de creación no hay vencimiento, y un servicio en campo no tiene SLA por especialidad', () => {
    assert.equal(vencimientoSla(ticket({ ID_Categoria_Falla: 'sin' }), ESPECIALIDADES, T0), null);
    assert.equal(vencimientoSla(ticket({ Creado_En: null }), ESPECIALIDADES, T0), null);
    assert.equal(vencimientoSla(ticket({ Tipo: 'SERVICIO_CAMPO' }), ESPECIALIDADES, T0), null);
    assert.equal(vencimientoPorHoras(ticket(), 0, T0), null);
  });

  it('un ticket cerrado no se marca como vencido', () => {
    assert.equal(slaVencido(ticket({ Estado: 'Cerrado' }), ESPECIALIDADES, T0 + 99 * H), false);
  });
});

describe('SLA detenido: lo que se escribe al reanudar', () => {
  it('un bloqueo de tercero guarda la parada con el inicio sellado al bloquear y el fin que se pasa', () => {
    const fin = { sello: 'servidor' };
    const desde = { toMillis: () => T0 };
    const cambios = paradaDeSlaAlReanudar(ticket(bloqueo('ESPERA_APROBACION', desde)), 7, fin);
    assert.deepEqual(Object.keys(cambios), ['SLA_Paradas.p7']);
    assert.equal(cambios['SLA_Paradas.p7'].Desde, desde);
    assert.equal(cambios['SLA_Paradas.p7'].Hasta, fin);
  });

  it('una pausa o un bloqueo que no detiene el SLA no guardan nada', () => {
    assert.deepEqual(paradaDeSlaAlReanudar(ticket({ Suspension_Tipo: 'PAUSA', Suspension_Motivo: 'DESCANSO' }), 3, 'x'), {});
    assert.deepEqual(paradaDeSlaAlReanudar(ticket(bloqueo('CONDICION_INSEGURA', T0)), 3, 'x'), {});
  });

  it('la aplicación usa ese cálculo al reanudar y con el sello del servidor', () => {
    const firebase = leer('src/firebase.js');
    const reanudar = firebase.slice(firebase.indexOf('export const reanudarTarea'), firebase.indexOf('Capa de evidencia intercambiable'));
    assert.ok(reanudar.includes('...paradaDeSlaAlReanudar(ticket, numero, serverTimestamp())'));
  });
});

describe('SLA detenido: reglas', () => {
  const reglas = leer('firestore.rules');
  const bloque = reglas.slice(reglas.indexOf('function reanudacionValida'), reglas.indexOf('// ======================================================= AUDITORIA_TICKETS'));

  it('los motivos que detienen el SLA son los mismos en las reglas y en la aplicación', () => {
    const lista = bloque.match(/Suspension_Motivo in \[([^\]]*)\]/);
    assert.ok(lista, 'la reanudación lista los motivos');
    const enReglas = [...lista[1].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]).sort();
    assert.deepEqual(enReglas, [...MOTIVOS_QUE_DETIENEN_SLA].sort());
  });

  it('la parada la validan las reglas con las horas del servidor y solo ella puede cambiar', () => {
    assert.ok(bloque.includes('paradas[clave].Desde == resource.data.Suspension_Desde'));
    assert.ok(bloque.includes('paradas[clave].Hasta == request.time'));
    assert.ok(bloque.includes(".affectedKeys().hasOnly([clave])"));
    assert.ok(bloque.includes("!('SLA_Paradas' in d.diff(resource.data).affectedKeys())"), 'sin bloqueo de tercero no se toca');
  });

  it('suspender no puede escribir paradas y la lista de campos permitidos en la reanudación las incluye', () => {
    assert.ok(reglas.includes("&& !('SLA_Paradas' in cambios)"));
    assert.ok(/'Suspension_Desde', 'Suspension_Por', 'Num_Eventos', 'SLA_Paradas'\]/.test(reglas));
  });
});

describe('SLA detenido: pantallas y textos', () => {
  const sla = leer('src/components/BloqueSla.jsx');
  const claves = (idioma) => {
    const desde = sla.indexOf(`  ${idioma}: {`);
    const hasta = sla.indexOf('\n  },', desde);
    return [...sla.slice(desde, hasta).matchAll(/(?:^ {4}|, )(\w+): /gm)].map((m) => m[1]).sort();
  };
  const textos = (idioma) => sla.slice(sla.indexOf(`  ${idioma}: {`), sla.indexOf('\n  },', sla.indexOf(`  ${idioma}: {`)));

  it('el bloque del SLA dice en español e inglés si el reloj corre o está detenido, con las mismas claves', () => {
    assert.deepEqual(claves('en'), claves('es'));
    assert.ok(claves('es').includes('detenido') && claves('es').includes('detenidoTotal') && claves('es').includes('corre'));
  });

  it('sin exclamaciones, sin comillas angulares en inglés y con la frase que acordó el Plan', () => {
    assert.ok(!/!(?!=)/.test(textos('es')) && !/!(?!=)/.test(textos('en')));
    assert.ok(!/[«»]/.test(textos('en')));
    assert.ok(textos('es').includes("detenido: 'Tiempo detenido: bloqueo justificado'"));
  });

  it('el globo explica qué bloqueos detienen el tiempo y que una pausa no lo detiene', () => {
    for (const idioma of ['es', 'en']) {
      const texto = textos(idioma);
      assert.ok(/pausa|pause/i.test(texto));
    }
    assert.ok(textos('es').includes('espera de un tercero o proveedor') && textos('es').includes('falta de repuesto o material'));
    assert.ok(textos('es').includes('sin acceso al área o equipo') && textos('es').includes('espera de aprobación'));
  });

  it('mientras está detenido no muestra una fecha de vencimiento que se movería sola', () => {
    assert.ok(sla.includes("detenido ? '' : formatearFecha"));
  });

  it('la Bandeja y la ventana del técnico calculan el vencimiento con la misma función y le pasan el tiempo detenido', () => {
    for (const ruta of ['src/components/BandejaTickets.jsx', 'src/components/ModalTarea.jsx']) {
      const fuente = leer(ruta);
      assert.ok(fuente.includes('vencimientoPorHoras('), `${ruta} usa vencimientoPorHoras`);
      assert.ok(!/creadoMs \* ?\+|horasSla \* 3600000/.test(fuente), `${ruta} ya no calcula el vencimiento a mano`);
      assert.ok(/detenido=\{detieneElSla\((seleccionado|ticket)\)\}/.test(fuente) && /detenidoMs=\{tiempoDetenidoMs\(/.test(fuente));
    }
  });

  it('la exportación calcula «SLA vence» con el tiempo detenido y añade los minutos detenidos sin mover las columnas anteriores', () => {
    const fuente = leer('src/components/panel/SeccionExportacion.jsx');
    assert.ok(fuente.includes('vencimientoSla(x, especialidades, ahora)'));
    const descripcion = fuente.indexOf('t.c.descripcion, valor');
    const detenido = fuente.indexOf('t.c.detenido, valor');
    const servicios = fuente.indexOf('...(conServicios ? columnasDeServicio : [])');
    assert.ok(descripcion > 0 && detenido > descripcion && servicios > detenido, 'va después de «Descripción» y antes de las columnas de servicio');
    assert.ok(fuente.includes("detenido: 'SLA detenido (min)'") && fuente.includes("detenido: 'SLA stopped (min)'"));
  });
});
