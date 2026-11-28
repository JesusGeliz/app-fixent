// Verificación del aviso al técnico cuando le asignan un servicio (2E-iii, RD-103): qué asignaciones son nuevas, cuáles no
// avisan, cómo se anota lo visto y cómo se redactan los textos en español e inglés. Sin Firebase ni navegador.
// Se ejecuta con `npm run test:unidad`.
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TIPO_SERVICIO_CAMPO } from '../../src/utils/servicioCampo.js';
import {
  ORIGEN_TOMADO_POR_EL_TECNICO, asignadosSinEmpezar, avisosDeAsignacion, conciliarAsignaciones, cuandoEsElServicio, guardarVistos, leerVistos,
} from '../../src/utils/avisosAsignacion.js';

const MIN = 60000;
const HORA = 3600000;
const DIA = 24 * HORA;
const PROGRAMADO = Date.UTC(2026, 10, 24, 19, 0, 0); // martes 24 de noviembre, 2:00 p. m. en Colombia
const ts = (ms) => ({ toMillis: () => ms });

let contador = 0;
const interno = (extra = {}) => ({ id: `i${++contador}`, Estado: 'Abierto', Impacto: 'Medio', Creado_En: ts(PROGRAMADO - 2 * HORA), ID_Tecnico: 't1', Origen_Asignacion: 'AUTO', ...extra });
const servicio = (extra = {}) => ({
  id: `v${++contador}`, Estado: 'Abierto', Impacto: 'Medio', Tipo: TIPO_SERVICIO_CAMPO, Cliente: 'Clínica El Prado', Direccion: 'Calle 10 # 5-20',
  Creado_En: ts(PROGRAMADO - 2 * DIA), Programado_Para: ts(PROGRAMADO), ID_Tecnico: 't1', Origen_Asignacion: 'MANUAL', ...extra,
});

const almacenFalso = () => {
  const datos = new Map();
  return { getItem: (k) => (datos.has(k) ? datos.get(k) : null), setItem: (k, v) => datos.set(k, String(v)), datos };
};

describe('Qué tiene el técnico a su cargo sin empezar', () => {
  it('solo los abiertos con su ID; los de otro técnico, los que ya empezó y los cerrados no cuentan', () => {
    const mio = servicio();
    const lista = [mio, servicio({ ID_Tecnico: 't2' }), servicio({ Estado: 'En Progreso' }), servicio({ Estado: 'Cerrado' }), servicio({ ID_Tecnico: null }), interno()];
    assert.deepEqual(asignadosSinEmpezar(lista, 't1').map((t) => t.id), [mio.id, lista[5].id]);
  });

  it('sin ID de técnico no hay nada', () => {
    assert.deepEqual(asignadosSinEmpezar([servicio()], undefined), []);
    assert.deepEqual(asignadosSinEmpezar([servicio()], null), []);
  });
});

describe('Conciliar lo asignado con lo ya visto', () => {
  it('la primera vez en el dispositivo anota todo y no avisa de nada', () => {
    const tickets = [servicio(), servicio(), interno()];
    const r = conciliarAsignaciones({ vistos: null, tickets, idTecnico: 't1' });
    assert.deepEqual(r.nuevos, []);
    assert.equal(r.vistos.length, 3);
  });

  it('un servicio asignado después aparece como nuevo, una sola vez', () => {
    const viejo = servicio();
    const primero = conciliarAsignaciones({ vistos: null, tickets: [viejo], idTecnico: 't1' });
    const nuevo = servicio();
    const segundo = conciliarAsignaciones({ vistos: primero.vistos, tickets: [viejo, nuevo], idTecnico: 't1' });
    assert.deepEqual(segundo.nuevos.map((t) => t.id), [nuevo.id]);
    const tercero = conciliarAsignaciones({ vistos: segundo.vistos, tickets: [viejo, nuevo], idTecnico: 't1' });
    assert.deepEqual(tercero.nuevos, [], 'el mismo cambio, vuelto a evaluar, no repite el aviso');
  });

  it('con un registro vacío (no «sin registro») todo lo que tenga es nuevo: se lo asignaron con la aplicación cerrada', () => {
    const a = servicio();
    const r = conciliarAsignaciones({ vistos: [], tickets: [a], idTecnico: 't1' });
    assert.deepEqual(r.nuevos.map((t) => t.id), [a.id]);
  });

  it('un servicio que el propio técnico tomó de la Bandeja abierta no se le avisa', () => {
    const tomado = servicio({ Origen_Asignacion: ORIGEN_TOMADO_POR_EL_TECNICO });
    const r = conciliarAsignaciones({ vistos: [], tickets: [tomado], idTecnico: 't1' });
    assert.deepEqual(r.nuevos, []);
    assert.deepEqual(r.vistos, [tomado.id], 'queda anotado');
  });

  it('asignado por la administración o por el motor automático sí avisa; sin origen guardado también', () => {
    const manual = servicio({ Origen_Asignacion: 'MANUAL' });
    const auto = servicio({ Origen_Asignacion: 'AUTO' });
    const sinOrigen = servicio({ Origen_Asignacion: undefined });
    const r = conciliarAsignaciones({ vistos: [], tickets: [manual, auto, sinOrigen], idTecnico: 't1' });
    assert.equal(r.nuevos.length, 3);
  });

  it('un ticket interno nuevo no avisa (solo los servicios), pero queda anotado', () => {
    const interna = interno();
    const r = conciliarAsignaciones({ vistos: [], tickets: [interna], idTecnico: 't1' });
    assert.deepEqual(r.nuevos, []);
    assert.deepEqual(r.vistos, [interna.id]);
  });

  it('un servicio de otro técnico o sin técnico no avisa', () => {
    const r = conciliarAsignaciones({ vistos: [], tickets: [servicio({ ID_Tecnico: 't2' }), servicio({ ID_Tecnico: null })], idTecnico: 't1' });
    assert.deepEqual(r.nuevos, []);
    assert.deepEqual(r.vistos, []);
  });

  it('un servicio que ya empezó no avisa y sale de lo anotado', () => {
    const v = servicio();
    const antes = conciliarAsignaciones({ vistos: null, tickets: [v], idTecnico: 't1' });
    const enCurso = { ...v, Estado: 'En Progreso' };
    const despues = conciliarAsignaciones({ vistos: antes.vistos, tickets: [enCurso], idTecnico: 't1' });
    assert.deepEqual(despues.nuevos, []);
    assert.deepEqual(despues.vistos, []);
  });

  it('si se lo quitan y se lo devuelven, vuelve a avisar', () => {
    const v = servicio();
    const anotado = conciliarAsignaciones({ vistos: null, tickets: [v], idTecnico: 't1' });
    const quitado = conciliarAsignaciones({ vistos: anotado.vistos, tickets: [{ ...v, ID_Tecnico: 't2' }], idTecnico: 't1' });
    assert.deepEqual(quitado.vistos, []);
    const devuelto = conciliarAsignaciones({ vistos: quitado.vistos, tickets: [v], idTecnico: 't1' });
    assert.deepEqual(devuelto.nuevos.map((t) => t.id), [v.id]);
  });

  it('sin ID de técnico no avisa ni anota nada', () => {
    const r = conciliarAsignaciones({ vistos: [], tickets: [servicio()], idTecnico: undefined });
    assert.deepEqual(r, { vistos: [], nuevos: [] });
  });
});

describe('Lo anotado en el dispositivo', () => {
  it('se guarda y se lee por persona', () => {
    const almacen = almacenFalso();
    guardarVistos(almacen, 'u1', ['a', 'b']);
    guardarVistos(almacen, 'u2', ['c']);
    assert.deepEqual(leerVistos(almacen, 'u1'), ['a', 'b']);
    assert.deepEqual(leerVistos(almacen, 'u2'), ['c']);
  });

  it('una lista vacía guardada se lee como vacía, no como «sin registro»', () => {
    const almacen = almacenFalso();
    guardarVistos(almacen, 'u1', []);
    assert.deepEqual(leerVistos(almacen, 'u1'), []);
  });

  it('sin registro, con datos corruptos o con un almacén que falla devuelve null y no lanza', () => {
    const almacen = almacenFalso();
    assert.equal(leerVistos(almacen, 'u1'), null);
    almacen.datos.set('fixent:asignaciones-vistas:u1', '{no es json');
    assert.equal(leerVistos(almacen, 'u1'), null);
    almacen.datos.set('fixent:asignaciones-vistas:u1', '{"a":1}');
    assert.equal(leerVistos(almacen, 'u1'), null, 'no es una lista');
    const roto = { getItem: () => { throw new Error('privado'); }, setItem: () => { throw new Error('lleno'); } };
    assert.equal(leerVistos(roto, 'u1'), null);
    assert.doesNotThrow(() => guardarVistos(roto, 'u1', ['a']));
    assert.equal(leerVistos(undefined, 'u1'), null);
    assert.doesNotThrow(() => guardarVistos(undefined, 'u1', ['a']));
  });

  it('descarta de la lista lo que no sea texto', () => {
    const almacen = almacenFalso();
    almacen.datos.set('fixent:asignaciones-vistas:u1', JSON.stringify(['a', 5, null, 'b']));
    assert.deepEqual(leerVistos(almacen, 'u1'), ['a', 'b']);
  });
});

describe('Recorrido de una sesión, con recargas y almacén', () => {
  it('abrir, recibir un servicio, recargar con otro asignado mientras estaba cerrada', () => {
    const almacen = almacenFalso();
    const sesion = (tickets) => {
      const r = conciliarAsignaciones({ vistos: leerVistos(almacen, 'u1'), tickets, idTecnico: 't1' });
      guardarVistos(almacen, 'u1', r.vistos);
      return r.nuevos.map((t) => t.id);
    };
    const a = servicio();
    const b = servicio();
    const c = servicio();
    assert.deepEqual(sesion([a]), [], 'primera vez: solo toma nota');
    assert.deepEqual(sesion([a, b]), [b.id], 'asignado con la aplicación abierta');
    assert.deepEqual(sesion([a, b]), [], 'recargar sin cambios no repite');
    assert.deepEqual(sesion([a, b, c]), [c.id], 'asignado con la aplicación cerrada: avisa al abrirla');
  });
});

describe('Cuándo es el servicio', () => {
  const ahoraHoy = PROGRAMADO - 3 * HORA; // 11:00 a. m. del mismo martes
  const hora = (texto) => texto.replace(/\s+/g, ' ');

  it('hoy, mañana y ayer con la hora de 12 horas, en español', () => {
    assert.match(hora(cuandoEsElServicio(servicio(), ahoraHoy, 'es')), /^hoy, 2:00 p\. ?m\.$/);
    assert.match(hora(cuandoEsElServicio(servicio(), ahoraHoy - DIA, 'es')), /^mañana, 2:00 p\. ?m\.$/);
    assert.match(hora(cuandoEsElServicio(servicio(), ahoraHoy + DIA, 'es')), /^ayer, 2:00 p\. ?m\.$/);
  });

  it('lo mismo en inglés', () => {
    assert.match(cuandoEsElServicio(servicio(), ahoraHoy, 'en'), /^today, 2:00 PM$/);
    assert.match(cuandoEsElServicio(servicio(), ahoraHoy - DIA, 'en'), /^tomorrow, 2:00 PM$/);
    assert.match(cuandoEsElServicio(servicio(), ahoraHoy + DIA, 'en'), /^yesterday, 2:00 PM$/);
  });

  it('otro día lleva el día de la semana, el número y el mes', () => {
    const es = cuandoEsElServicio(servicio(), ahoraHoy - 5 * DIA, 'es');
    assert.match(es, /^mar.*24 de nov.*, 2:00/i);
    const en = cuandoEsElServicio(servicio(), ahoraHoy - 5 * DIA, 'en');
    assert.match(en, /^Tue, Nov 24, 2:00 PM$/);
  });

  it('el día se cuenta según la hora del dispositivo, no la de UTC', () => {
    // 9:00 p. m. del martes en Colombia = 2:00 a. m. UTC del miércoles.
    const nocturno = servicio({ Programado_Para: ts(Date.UTC(2026, 10, 25, 2, 0, 0)) });
    assert.match(cuandoEsElServicio(nocturno, ahoraHoy, 'es'), /^hoy, 9:00 p\. ?m\.$/i);
  });

  it('la hora de la mañana y el medio día', () => {
    const manana = servicio({ Programado_Para: ts(Date.UTC(2026, 10, 24, 14, 5, 0)) });
    assert.match(hora(cuandoEsElServicio(manana, ahoraHoy, 'es')), /^hoy, 9:05 a\. ?m\.$/);
    const mediodia = servicio({ Programado_Para: ts(Date.UTC(2026, 10, 24, 17, 0, 0)) });
    assert.match(hora(cuandoEsElServicio(mediodia, ahoraHoy, 'es')), /^hoy, 12:00 p\. ?m\.$/);
  });

  it('sin hora programada lo dice en los dos idiomas', () => {
    const sinHora = servicio({ Programado_Para: undefined });
    assert.equal(cuandoEsElServicio(sinHora, ahoraHoy, 'es'), 'sin hora programada');
    assert.equal(cuandoEsElServicio(sinHora, ahoraHoy, 'en'), 'no scheduled time');
  });
});

describe('Textos del aviso', () => {
  const ahora = PROGRAMADO - 3 * HORA;
  const normal = (texto) => texto.replace(/\s+/g, ' ');

  it('sin servicios nuevos no hay aviso', () => {
    assert.deepEqual(avisosDeAsignacion({ nuevos: [], ahora }), []);
  });

  it('uno: dice el cliente y cuándo es, y dónde verlo, en los dos idiomas', () => {
    const [aviso] = avisosDeAsignacion({ nuevos: [servicio()], ahora });
    assert.equal(aviso.tipo, 'operacion');
    assert.equal(aviso.titulo.es, 'Nuevo servicio asignado');
    assert.equal(aviso.titulo.en, 'New service assigned');
    assert.match(normal(aviso.mensaje.es), /^Clínica El Prado, hoy, 2:00 p\. ?m\. Lo ves en Mis tareas\.$/);
    assert.match(normal(aviso.mensaje.en), /^Clínica El Prado, today, 2:00 PM\. You can see it in My tasks\.$/);
    assert.equal(aviso.tiempo.es, 'Justo ahora');
    assert.equal(aviso.tiempo.en, 'Just now');
  });

  it('la abreviatura «p. m.» ya cierra con punto: la frase no lleva dos', () => {
    for (const aviso of avisosDeAsignacion({ nuevos: [servicio(), servicio({ Programado_Para: ts(Date.UTC(2026, 10, 24, 14, 5, 0)) })], ahora })) {
      assert.ok(!/\.\./.test(aviso.mensaje.es), aviso.mensaje.es);
    }
    const [tarde] = avisosDeAsignacion({ nuevos: [servicio()], ahora });
    assert.ok(!/\.\./.test(tarde.mensaje.es) && !/\.\./.test(tarde.mensaje.en));
  });

  it('un servicio sin hora lo dice en el mensaje', () => {
    const [aviso] = avisosDeAsignacion({ nuevos: [servicio({ Programado_Para: undefined })], ahora });
    assert.equal(normal(aviso.mensaje.es), 'Clínica El Prado, sin hora programada. Lo ves en Mis tareas.');
    assert.equal(normal(aviso.mensaje.en), 'Clínica El Prado, no scheduled time. You can see it in My tasks.');
  });

  it('sin nombre de cliente usa el código del ticket', () => {
    const [aviso] = avisosDeAsignacion({ nuevos: [servicio({ Cliente: '  ', Numero: 7 })], ahora });
    assert.match(aviso.mensaje.es, /^TCK-007, /);
  });

  it('varios a la vez: un solo aviso que cuenta cuántos son', () => {
    const avisos = avisosDeAsignacion({ nuevos: [servicio(), servicio(), servicio()], ahora });
    assert.equal(avisos.length, 1);
    assert.equal(avisos[0].titulo.es, 'Nuevos servicios asignados');
    assert.equal(avisos[0].titulo.en, 'New services assigned');
    assert.equal(normal(avisos[0].mensaje.es), '3 servicios nuevos. Los ves en Mis tareas.');
    assert.equal(normal(avisos[0].mensaje.en), '3 new services. You can see them in My tasks.');
  });

  it('la frase que dice dónde verlo no se parte a la mitad: lleva espacios que no se cortan', () => {
    const [aviso] = avisosDeAsignacion({ nuevos: [servicio()], ahora });
    assert.ok(aviso.mensaje.es.endsWith('Lo\u00a0ves\u00a0en\u00a0Mis\u00a0tareas.'));
    assert.ok(aviso.mensaje.en.endsWith('You\u00a0can\u00a0see\u00a0it\u00a0in\u00a0My\u00a0tasks.'));
  });

  it('si llegan por separado mientras el aviso sigue en pantalla, el aviso flotante los suma', () => {
    const [aviso] = avisosDeAsignacion({ nuevos: [servicio()], ahora });
    assert.equal(aviso.agrupar.clave, 'servicioAsignado');
    assert.deepEqual(aviso.agrupar.titulo(2), { es: 'Nuevos servicios asignados', en: 'New services assigned' });
    const suma = aviso.agrupar.mensaje(2);
    assert.equal(normal(suma.es), '2 servicios nuevos. Los ves en Mis tareas.');
    assert.equal(normal(suma.en), '2 new services. You can see them in My tasks.');
  });

  it('los textos siguen la guía de voz: sin exclamaciones y sin comillas del español en inglés', () => {
    const textos = [
      ...avisosDeAsignacion({ nuevos: [servicio()], ahora }),
      ...avisosDeAsignacion({ nuevos: [servicio(), servicio()], ahora }),
    ].flatMap((a) => [a.titulo.es, a.titulo.en, a.mensaje.es, a.mensaje.en]);
    for (const texto of textos) assert.ok(!texto.includes('!') && !texto.includes('¡'), texto);
    for (const texto of textos.filter((_, i) => i % 4 === 1 || i % 4 === 3)) assert.ok(!/[«»]/.test(texto), texto);
  });
});

describe('Conexión con el panel', () => {
  const panel = readFileSync(new URL('../../src/components/Panel.jsx', import.meta.url), 'utf8');
  const gancho = readFileSync(new URL('../../src/hooks/useAsignacionesNuevas.js', import.meta.url), 'utf8');

  it('el Panel avisa solo con el técnico de la sesión y cuando ya llegaron tickets y personal', () => {
    assert.match(panel, /useAsignacionesNuevas\(\{[^}]*idTecnico: tecnicoActual\?\.id/s);
    assert.match(panel, /listo: !cargandoTickets && !cargandoPersonal/);
    assert.match(panel, /lanzarToast\(aviso, 'info_local'\)/);
  });

  it('el aviso es local: no se guarda en la bandeja de notificaciones de la empresa', () => {
    assert.ok(!/persistir/.test(readFileSync(new URL('../../src/utils/avisosAsignacion.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')));
  });

  it('el gancho espera los datos, anota antes de avisar y no depende del almacén para esta sesión', () => {
    assert.match(gancho, /if \(!listo \|\| !uid \|\| !idTecnico\) return;/);
    assert.ok(gancho.indexOf('guardarVistos(') < gancho.indexOf('avisar.current?.(avisos)'));
    assert.match(gancho, /vistos\.current === undefined/);
  });
});
