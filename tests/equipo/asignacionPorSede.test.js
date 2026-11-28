// Verificación de la asignación por sede base y del límite de carga (RD-104). Funciones puras: sin Firebase ni navegador.
// Se ejecutan con `npm run test:unidad`. Las reglas de Firestore se prueban aparte, con el emulador (`npm run test:reglas`).
process.env.TZ = 'America/Bogota';

import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTIVO_ASIGNACION, SEDE_BASE_MAX, cargasDeTecnicos, elegirTecnico, estadoPasoSedeBase, mismaSede, normalizarSede, resumenDeSedeBase,
  sedeBaseDe, sedesDeLaEmpresa, tecnicosActivos, tieneVariasSedes,
} from '../../src/utils/asignacionPorSede.js';
import {
  LIMITE_CARGA_DEFECTO, LIMITE_CARGA_OPCIONES, PASOS_OPCIONALES, PASO_SEDE_BASE, leerConfiguracion,
} from '../../src/utils/configuracionCuenta.js';

const tecnico = (id, extra = {}) => ({ id, nombre: `Técnico ${id}`, rol: 'tecnico', estado: 'Activo', ...extra });
const cargas = (objeto) => new Map(Object.entries(objeto));
const elegir = (candidatos, sedeTicket, carga = {}, limite = 8) => elegirTecnico({ candidatos, sedeTicket, cargas: cargas(carga), limite });

describe('Sedes: comparación y lista', () => {
  it('compara sin tildes, sin mayúsculas y con los espacios normalizados', () => {
    assert.equal(normalizarSede('  Sede   Médica NORTE '), 'sede medica norte');
    assert.ok(mismaSede('Sede Norte', 'sede  norte'));
    assert.ok(mismaSede('Clínica', 'clinica'));
    assert.ok(!mismaSede('Sede Norte', 'Sede Sur'));
  });

  it('«sin sede» no coincide con nada, ni siquiera con otro vacío', () => {
    assert.ok(!mismaSede('', ''));
    assert.ok(!mismaSede(undefined, null));
    assert.ok(!mismaSede('', 'Sede Norte'));
  });

  it('la sede base sale de la ficha; sin campo, con un valor que no es texto o con espacios queda vacía o limpia', () => {
    assert.equal(sedeBaseDe({ sedeBase: ' Sede Norte ' }), 'Sede Norte');
    assert.equal(sedeBaseDe({}), '');
    assert.equal(sedeBaseDe({ sedeBase: null }), '');
    assert.equal(sedeBaseDe({ sedeBase: 7 }), '');
    assert.equal(sedeBaseDe(undefined), '');
  });

  it('las sedes de la empresa salen de las etiquetas, sin repetir, en orden y con la primera escritura', () => {
    const etiquetas = [
      { id: 'a', Sede: 'Sede Sur' }, { id: 'b', Sede: 'sede norte' }, { id: 'c', Sede: 'Sede Norte' },
      { id: 'd', Sede: ' Sede  Sur ' }, { id: 'e', Sede: '' }, { id: 'f' }, { id: 'g', Sede: 'Ánimas' },
    ];
    assert.deepEqual(sedesDeLaEmpresa(etiquetas), ['Ánimas', 'sede norte', 'Sede Sur']);
    assert.deepEqual(sedesDeLaEmpresa([]), []);
    assert.deepEqual(sedesDeLaEmpresa(undefined), []);
  });

  it('«más de una sede» cuenta sedes distintas, no etiquetas', () => {
    assert.equal(tieneVariasSedes([{ Sede: 'Norte' }, { Sede: 'norte' }, { Sede: 'Norte ' }]), false);
    assert.equal(tieneVariasSedes([{ Sede: 'Norte' }, { Sede: 'Sur' }]), true);
    assert.equal(tieneVariasSedes([]), false);
  });
});

describe('Resumen de sede base (paso de Puesta en marcha)', () => {
  it('cuenta solo técnicos activos', () => {
    const personal = [
      tecnico('t1', { sedeBase: 'Norte' }), tecnico('t2'), tecnico('t3', { estado: 'Inactivo', sedeBase: 'Sur' }),
      { id: 'e1', rol: 'empleado', estado: 'Activo', sedeBase: 'Norte' }, { id: 'a1', rol: 'administrador', estado: 'Activo' },
    ];
    assert.deepEqual(tecnicosActivos(personal).map((p) => p.id), ['t1', 't2']);
    assert.deepEqual(resumenDeSedeBase(personal), { total: 2, conSede: 1, estado: 'uno' });
  });

  it('distingue ninguno, uno, algunos y todos', () => {
    assert.equal(resumenDeSedeBase([tecnico('a'), tecnico('b'), tecnico('c')]).estado, 'ninguno');
    assert.equal(resumenDeSedeBase([tecnico('a', { sedeBase: 'N' }), tecnico('b'), tecnico('c')]).estado, 'uno');
    assert.equal(resumenDeSedeBase([tecnico('a', { sedeBase: 'N' }), tecnico('b', { sedeBase: 'S' }), tecnico('c')]).estado, 'algunos');
    assert.equal(resumenDeSedeBase([tecnico('a', { sedeBase: 'N' }), tecnico('b', { sedeBase: 'S' })]).estado, 'todos');
  });

  it('sin técnicos activos no hay nada que contar', () => {
    assert.deepEqual(resumenDeSedeBase([]), { total: 0, conSede: 0, estado: 'ninguno' });
    assert.deepEqual(resumenDeSedeBase(undefined), { total: 0, conSede: 0, estado: 'ninguno' });
  });

  it('un solo técnico con sede base es «todos», no «uno»: no queda nadie sin ella', () => {
    assert.equal(resumenDeSedeBase([tecnico('a', { sedeBase: 'N' })]).estado, 'todos');
  });

  it('una sede base en blanco cuenta como ninguna', () => {
    assert.equal(resumenDeSedeBase([tecnico('a', { sedeBase: '   ' })]).conSede, 0);
  });
});

describe('Paso opcional «Asigna según la sede de cada técnico» (Puesta en marcha)', () => {
  const DOS_SEDES = [{ Sede: 'Norte' }, { Sede: 'Sur' }];
  const UNA_SEDE = [{ Sede: 'Norte' }, { Sede: 'norte' }];
  const paso = (ubicaciones, personal, omitidos = []) => estadoPasoSedeBase({ ubicaciones, personal, omitidos });

  it('solo aplica con más de una sede', () => {
    assert.equal(paso(UNA_SEDE, [tecnico('a')]).aplica, false);
    assert.equal(paso([], [tecnico('a')]).aplica, false);
    assert.equal(paso(DOS_SEDES, [tecnico('a')]).aplica, true);
  });

  it('con una sola sede el paso no se ve, aunque ya haya técnicos con sede base', () => {
    assert.equal(paso(UNA_SEDE, [tecnico('a', { sedeBase: 'Norte' })]).visible, false);
  });

  it('con más de una sede se ve hasta que la administración lo descarta, y se vuelve a ver al restablecerlo', () => {
    assert.equal(paso(DOS_SEDES, [tecnico('a')]).visible, true);
    const descartado = paso(DOS_SEDES, [tecnico('a')], [PASO_SEDE_BASE]);
    assert.equal(descartado.omitido, true);
    assert.equal(descartado.visible, false);
    assert.equal(paso(DOS_SEDES, [tecnico('a')], []).visible, true);
  });

  it('queda listo cuando al menos un técnico activo tiene sede base, y no antes', () => {
    assert.equal(paso(DOS_SEDES, [tecnico('a'), tecnico('b')]).listo, false);
    assert.equal(paso(DOS_SEDES, [tecnico('a', { sedeBase: 'Norte' }), tecnico('b')]).listo, true);
    assert.equal(paso(DOS_SEDES, [tecnico('a', { sedeBase: 'Norte', estado: 'Inactivo' }), tecnico('b')]).listo, false, 'un técnico dado de baja no cuenta');
  });

  it('trae el conteo y el estado para el aviso', () => {
    const personal = [tecnico('a', { sedeBase: 'Norte' }), tecnico('b'), tecnico('c')];
    assert.deepEqual(
      (({ total, conSede, estado }) => ({ total, conSede, estado }))(paso(DOS_SEDES, personal)),
      { total: 3, conSede: 1, estado: 'uno' },
    );
  });

  it('una lista de descartados con otra clave no oculta el paso', () => {
    assert.equal(paso(DOS_SEDES, [tecnico('a')], ['otroPaso']).visible, true);
  });
});

describe('Carga de los técnicos', () => {
  it('cuenta los tickets abiertos y en progreso de cada técnico, y nada más', () => {
    const tickets = [
      { Estado: 'Abierto', ID_Tecnico: 't1' }, { Estado: 'En Progreso', ID_Tecnico: 't1' }, { Estado: 'Cerrado', ID_Tecnico: 't1' },
      { Estado: 'Cancelado', ID_Tecnico: 't1' }, { Estado: 'Abierto', ID_Tecnico: 't2' }, { Estado: 'Abierto', ID_Tecnico: null },
      { Estado: 'Abierto' },
    ];
    const resultado = cargasDeTecnicos(tickets);
    assert.equal(resultado.get('t1'), 2);
    assert.equal(resultado.get('t2'), 1);
    assert.equal(resultado.size, 2);
    assert.equal(cargasDeTecnicos(undefined).size, 0);
  });
});

describe('Elegir técnico: orden de la asignación', () => {
  it('sin candidatos no se elige a nadie', () => {
    assert.deepEqual(elegir([], 'Norte'), { tecnico: null, motivo: MOTIVO_ASIGNACION.SIN_CANDIDATOS });
  });

  it('primero la misma sede base, aunque tenga más tareas que otro técnico', () => {
    const local = tecnico('local', { sedeBase: 'Norte' });
    const libre = tecnico('libre');
    const otra = tecnico('otra', { sedeBase: 'Sur' });
    const r = elegir([otra, libre, local], 'Norte', { local: 5, libre: 0, otra: 0 });
    assert.equal(r.tecnico.id, 'local');
    assert.equal(r.motivo, MOTIVO_ASIGNACION.MISMA_SEDE);
  });

  it('entre los de la misma sede, el de menos tareas abiertas', () => {
    const a = tecnico('a', { sedeBase: 'Norte' });
    const b = tecnico('b', { sedeBase: 'norte' });
    assert.equal(elegir([a, b], 'Norte', { a: 3, b: 1 }).tecnico.id, 'b');
  });

  it('sin técnico de esa sede, el que no declaró sede base va antes que el de otra sede', () => {
    const sinSede = tecnico('sin');
    const otra = tecnico('otra', { sedeBase: 'Sur' });
    const r = elegir([otra, sinSede], 'Norte', { sin: 4, otra: 0 });
    assert.equal(r.tecnico.id, 'sin');
    assert.equal(r.motivo, MOTIVO_ASIGNACION.SIN_SEDE_BASE);
  });

  it('si solo hay técnicos de otra sede, se amplía a ellos', () => {
    const r = elegir([tecnico('s', { sedeBase: 'Sur' }), tecnico('o', { sedeBase: 'Oeste' })], 'Norte', { s: 2, o: 1 });
    assert.equal(r.tecnico.id, 'o');
    assert.equal(r.motivo, MOTIVO_ASIGNACION.OTRA_SEDE);
  });

  it('a igualdad de grupo y de carga decide el nombre', () => {
    const r = elegir([tecnico('b', { nombre: 'Zoila' }), tecnico('a', { nombre: 'Álvaro' })], 'Norte');
    assert.equal(r.tecnico.id, 'a');
  });

  it('compara la sede sin tildes ni mayúsculas', () => {
    const r = elegir([tecnico('x'), tecnico('y', { sedeBase: 'CLÍNICA central' })], 'clinica  Central');
    assert.equal(r.tecnico.id, 'y');
    assert.equal(r.motivo, MOTIVO_ASIGNACION.MISMA_SEDE);
  });

  it('un solo técnico con sede base recibe primero los tickets de esa sede, y no los de otra', () => {
    const personal = [tecnico('norte', { sedeBase: 'Norte' }), tecnico('a'), tecnico('b')];
    assert.equal(elegir(personal, 'Norte', { norte: 3 }).tecnico.id, 'norte');
    // En otra sede, quien declaró Norte queda detrás de quienes no declararon nada.
    assert.notEqual(elegir(personal, 'Sur', { norte: 0, a: 1, b: 1 }).tecnico.id, 'norte');
  });

  it('con un ticket sin sede conocida se reparte solo por carga, sin mirar la sede base', () => {
    const r = elegir([tecnico('a', { sedeBase: 'Norte' }), tecnico('b', { sedeBase: 'Sur' }), tecnico('c')], '', { a: 2, b: 1, c: 3 });
    assert.equal(r.tecnico.id, 'b');
    assert.equal(r.motivo, MOTIVO_ASIGNACION.SOLO_CARGA);
    assert.equal(elegir([tecnico('a'), tecnico('b')], undefined, { a: 1 }).motivo, MOTIVO_ASIGNACION.SOLO_CARGA);
  });

  it('sin sede base en nadie reparte por menos tareas, como antes de existir la sede base', () => {
    const personal = [tecnico('a'), tecnico('b'), tecnico('c')];
    const r = elegir(personal, 'Norte', { a: 2, b: 0, c: 1 });
    assert.equal(r.tecnico.id, 'b');
    assert.equal(r.motivo, MOTIVO_ASIGNACION.SIN_SEDE_BASE);
  });

  it('no modifica la lista de candidatos', () => {
    const candidatos = [tecnico('b'), tecnico('a')];
    elegir(candidatos, 'Norte');
    assert.deepEqual(candidatos.map((c) => c.id), ['b', 'a']);
  });
});

describe('Elegir técnico: límite de carga', () => {
  it('quien llegó al límite ya no recibe, aunque sea de la sede del ticket', () => {
    const local = tecnico('local', { sedeBase: 'Norte' });
    const otro = tecnico('otro');
    const r = elegir([local, otro], 'Norte', { local: 8, otro: 7 }, 8);
    assert.equal(r.tecnico.id, 'otro');
  });

  it('con una tarea menos que el límite todavía recibe', () => {
    assert.equal(elegir([tecnico('a')], 'Norte', { a: 7 }, 8).tecnico.id, 'a');
    assert.equal(elegir([tecnico('a')], 'Norte', { a: 8 }, 8).tecnico, null);
  });

  it('si todos llegaron al límite no se elige a nadie y el motivo lo dice', () => {
    const r = elegir([tecnico('a'), tecnico('b', { sedeBase: 'Norte' })], 'Norte', { a: 8, b: 9 }, 8);
    assert.deepEqual(r, { tecnico: null, motivo: MOTIVO_ASIGNACION.LIMITE_ALCANZADO });
  });

  it('sin candidatos y sin cupo son casos distintos', () => {
    assert.equal(elegir([], 'Norte', {}, 8).motivo, MOTIVO_ASIGNACION.SIN_CANDIDATOS);
    assert.equal(elegir([tecnico('a')], 'Norte', { a: 4 }, 4).motivo, MOTIVO_ASIGNACION.LIMITE_ALCANZADO);
  });

  it('sin límite indicado no se descarta a nadie', () => {
    const r = elegirTecnico({ candidatos: [tecnico('a')], sedeTicket: 'Norte', cargas: cargas({ a: 500 }) });
    assert.equal(r.tecnico.id, 'a');
  });

  it('al asignar varios tickets seguidos, la carga que sube desplaza al siguiente técnico', () => {
    const personal = [tecnico('a', { sedeBase: 'Norte' }), tecnico('b')];
    const carga = new Map();
    const elegidos = [];
    for (let i = 0; i < 5; i += 1) {
      const { tecnico: elegido } = elegirTecnico({ candidatos: personal, sedeTicket: 'Norte', cargas: carga, limite: 2 });
      if (elegido) carga.set(elegido.id, (carga.get(elegido.id) ?? 0) + 1);
      elegidos.push(elegido?.id ?? null);
    }
    // a recibe los dos primeros (misma sede), b los dos siguientes, y el quinto no tiene a quién.
    assert.deepEqual(elegidos, ['a', 'a', 'b', 'b', null]);
  });
});

describe('Elegir técnico: equivalencia con la regla anterior', () => {
  // Antes: candidatos ordenados por menos tickets y, a igualdad, por nombre. Sin sede base en nadie y sin límite debe dar lo mismo.
  const anterior = (candidatos, carga) => [...candidatos]
    .sort((a, b) => (carga.get(a.id) ?? 0) - (carga.get(b.id) ?? 0) || a.nombre.localeCompare(b.nombre))[0];

  it('da el mismo técnico que la regla de antes en 200 casos generados', () => {
    let semilla = 12345;
    const azar = (n) => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla % n; };
    for (let caso = 0; caso < 200; caso += 1) {
      const cantidad = 1 + azar(6);
      const candidatos = Array.from({ length: cantidad }, (_, i) => tecnico(`t${i}`, { nombre: `Persona ${String.fromCharCode(65 + azar(8))}${i}` }));
      const carga = new Map(candidatos.map((c) => [c.id, azar(5)]));
      const sede = azar(2) ? 'Norte' : '';
      const nuevo = elegirTecnico({ candidatos, sedeTicket: sede, cargas: carga, limite: Infinity }).tecnico;
      assert.equal(nuevo.id, anterior(candidatos, carga).id, `caso ${caso}`);
    }
  });
});

describe('Configuración del límite de carga', () => {
  it('trae 8 por defecto y acepta solo las opciones de la lista', () => {
    assert.equal(LIMITE_CARGA_DEFECTO, '8');
    assert.equal(leerConfiguracion(undefined).limiteCargaTecnico, '8');
    assert.equal(leerConfiguracion({}).limiteCargaTecnico, '8');
    assert.equal(leerConfiguracion({ limiteCargaTecnico: 12 }).limiteCargaTecnico, '8', '12 no está entre las opciones');
    assert.equal(leerConfiguracion({ limiteCargaTecnico: 0 }).limiteCargaTecnico, '8');
    assert.equal(leerConfiguracion({ limiteCargaTecnico: 'muchas' }).limiteCargaTecnico, '8');
    LIMITE_CARGA_OPCIONES.forEach((opcion) =>
      assert.equal(leerConfiguracion({ limiteCargaTecnico: Number(opcion) }).limiteCargaTecnico, opcion));
  });

  it('el valor por defecto es una de las opciones', () => {
    assert.ok(LIMITE_CARGA_OPCIONES.includes(LIMITE_CARGA_DEFECTO));
  });
});

describe('Configuración de los pasos descartados', () => {
  it('lee solo los pasos que existen y devuelve una lista vacía si no hay nada', () => {
    assert.deepEqual(leerConfiguracion(undefined).pasosOmitidos, []);
    assert.deepEqual(leerConfiguracion({}).pasosOmitidos, []);
    assert.deepEqual(leerConfiguracion({ pasosOmitidos: 'sedeBase' }).pasosOmitidos, []);
    assert.deepEqual(leerConfiguracion({ pasosOmitidos: ['sedeBase'] }).pasosOmitidos, ['sedeBase']);
    assert.deepEqual(leerConfiguracion({ pasosOmitidos: ['sedeBase', 'inventado', 7] }).pasosOmitidos, ['sedeBase']);
  });

  it('el paso de la sede base es uno de los opcionales', () => {
    assert.deepEqual(PASOS_OPCIONALES, [PASO_SEDE_BASE]);
  });
});

describe('Reglas y escritura: mismos límites que la pantalla', () => {
  const reglas = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const escritura = readFileSync(new URL('../../src/firebase.js', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../../src/components/Panel.jsx', import.meta.url), 'utf8');

  it('el límite de carga es un campo permitido de la cuenta, con la misma lista que la pantalla y el mismo valor por defecto', () => {
    assert.match(reglas, /'limiteCargaTecnico', 'pasosOmitidos', 'contadores'\]\)/);
    const lista = LIMITE_CARGA_OPCIONES.join(', ');
    assert.ok(reglas.includes(`d.get('limiteCargaTecnico', ${LIMITE_CARGA_DEFECTO}) in [${lista}]`), 'la lista de las reglas coincide con la de la pantalla');
    assert.match(escritura, /permitido\.limiteCargaTecnico = Number\(cambios\.limiteCargaTecnico\)/);
  });

  it('la sede base se valida al crear y al editar al técnico, y su largo es el de la sede de una etiqueta', () => {
    const funcion = reglas.match(/function sedeBaseDePersonalValida\(\) \{[\s\S]*?\n {6}\}/);
    assert.ok(funcion, 'existe la función de validación');
    assert.match(funcion[0], /request\.resource\.data\.get\('sedeBase', ''\)/);
    assert.match(funcion[0], new RegExp(`sede is string && sede\\.size\\(\\) <= ${SEDE_BASE_MAX}`));
    assert.equal(reglas.match(/&& sedeBaseDePersonalValida\(\)/g).length, 2, 'alta y edición');
  });

  it('el Panel guarda la sede base solo en técnicos y la sanea con el mismo límite', () => {
    assert.match(panel, /sedeBase: rolRegistro === ROL_TECNICO \? sanearTexto\(sedeBaseDe\(formData\), SEDE_BASE_MAX\) : ''/);
  });

  it('la alta por servidor envía la sede base', () => {
    assert.match(escritura, /sedeBase: datos\.sedeBase \?\? ''/);
  });

  it('los pasos descartados son un campo permitido de la cuenta, con las mismas claves que la pantalla', () => {
    assert.match(reglas, /'limiteCargaTecnico', 'pasosOmitidos', 'contadores'\]\)/);
    assert.match(reglas, /pasosOmitidosValidos\(d\.get\('pasosOmitidos', \[\]\)\)/);
    const claves = PASOS_OPCIONALES.map((clave) => `'${clave}'`).join(', ');
    assert.ok(reglas.includes(`lista is list && lista.size() <= 4 && lista.toSet().hasOnly([${claves}])`), 'las reglas admiten solo las claves de la pantalla');
    assert.match(escritura, /permitido\.pasosOmitidos = /);
  });

  it('la pantalla guarda el descarte desde la cuenta y solo lo ofrece al Administrador principal', () => {
    const pantalla = readFileSync(new URL('../../src/components/panel/SeccionConfiguracion.jsx', import.meta.url), 'utf8');
    assert.match(pantalla, /actualizarConfiguracionCuenta\(idCuenta, \{ pasosOmitidos: nuevos \}\)/);
    assert.match(pantalla, /paso\.opcional && puedeConfigurar/);
    assert.match(pantalla, /omitidos=\{config\.pasosOmitidos\}/);
    assert.match(pantalla, /etiquetasListas && sede\.visible/);
  });
});

describe('Configuración › Operación: guardado parcial (RD-108)', () => {
  const pantalla = readFileSync(new URL('../../src/components/panel/SeccionConfiguracion.jsx', import.meta.url), 'utf8');
  const guardado = pantalla.slice(pantalla.indexOf('const persistir = async () => {'), pantalla.indexOf('const guardar = (evento) => {'));

  it('cada ajuste de Operación viaja solo si cambió', () => {
    const campos = [
      ['sla', 'config.slaBaseHoras', 'slaBaseHoras'],
      ['auto', 'config.autoAsignacion', 'autoAsignacion'],
      ['saludSinAsignar', 'config.saludSinAsignarMin', 'saludSinAsignarMin'],
      ['campo', 'config.serviciosEnCampo', 'serviciosEnCampo'],
      ['tolerancia', 'config.toleranciaPuntualidadMin', 'toleranciaPuntualidadMin'],
      ['limiteCarga', 'config.limiteCargaTecnico', 'limiteCargaTecnico'],
    ];
    assert.ok(guardado.length > 0, 'se encontró la función que guarda');
    for (const [estado, actual, clave] of campos) {
      assert.ok(guardado.includes(`...(${estado} !== ${actual} ? { ${clave}: ${estado} } : {})`), `${clave} solo viaja si cambió`);
    }
  });

  it('ya no envía el conjunto completo de ajustes en cada guardado', () => {
    assert.ok(!/slaBaseHoras: sla, autoAsignacion: auto/.test(guardado));
  });
});
