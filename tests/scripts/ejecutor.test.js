// Pruebas del ejecutor de datos de prueba (`scripts/pruebas/ejecutor.js`) con una base de datos en memoria: comprueban
// qué se lee, qué se escribe o se borra y que nada ocurre sin confirmación. Se ejecutan con
// `node --test tests/scripts/ejecutor.test.js`.
import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { MARCA_LOTE } from '../../scripts/pruebas/planPruebas.js';
import { MAX_OPERACIONES_POR_LOTE, escribirPorLotes, limpiar, resolverCuenta, resolverProyecto, sembrar } from '../../scripts/pruebas/ejecutor.js';

const Timestamp = { fromMillis: (ms) => ({ _ms: ms }), now: () => ({ _ms: 0 }) };

const crearBase = (inicial) => {
  const datos = new Map();
  Object.entries(inicial).forEach(([coleccion, docs]) => Object.entries(docs).forEach(([id, d]) => datos.set(`${coleccion}/${id}`, structuredClone(d))));
  const lotes = [];
  const documentosDe = (coleccion, filtro = () => true) => [...datos]
    .filter(([ruta, d]) => ruta.startsWith(`${coleccion}/`) && filtro(d))
    .map(([ruta, d]) => ({ id: ruta.slice(coleccion.length + 1), data: () => d }));
  const db = {
    collection: (coleccion) => ({
      doc: (id) => ({
        path: `${coleccion}/${id}`,
        get: async () => ({ exists: datos.has(`${coleccion}/${id}`), id, data: () => datos.get(`${coleccion}/${id}`) }),
      }),
      where: (campo, _operador, valor) => ({ get: async () => { const docs = documentosDe(coleccion, (d) => d[campo] === valor); return { docs, size: docs.length, empty: docs.length === 0 }; } }),
      limit: (n) => ({ get: async () => { const docs = documentosDe(coleccion).slice(0, n); return { docs, size: docs.length, empty: docs.length === 0 }; } }),
    }),
    batch: () => {
      const operaciones = [];
      return {
        create: (ref, d) => operaciones.push(['create', ref.path, d]),
        delete: (ref) => operaciones.push(['delete', ref.path]),
        commit: async () => {
          lotes.push(operaciones.length);
          operaciones.forEach(([tipo, ruta, d]) => {
            if (tipo === 'create') {
              if (datos.has(ruta)) throw new Error(`ALREADY_EXISTS ${ruta}`);
              datos.set(ruta, structuredClone(d));
            } else datos.delete(ruta);
          });
        },
      };
    },
  };
  const cuenta = (coleccion) => [...datos].filter(([ruta]) => ruta.startsWith(`${coleccion}/`)).map(([ruta, d]) => ({ id: ruta.slice(coleccion.length + 1), ...d }));
  return { db, datos, lotes, cuenta };
};

const EMPRESA = {
  cuentas: { c1: { nombreEmpresa: 'Empresa Demo' } },
  usuarios: { uAdmin: { idCuenta: 'c1', rol: 'socio', nombre: 'Admin Demo' }, uOtra: { idCuenta: 'c2', rol: 'socio', nombre: 'Otra' } },
  matriz_especialidades: {
    m1: { idCuenta: 'c1', nombre: 'Eléctrico', estado: 'Activa', tipo_ruteo: 'automatico', sla_base: '4' },
    m2: { idCuenta: 'c1', nombre: 'Hidráulico', estado: 'Activa', tipo_ruteo: 'automatico', sla_base: '8' },
    mAjena: { idCuenta: 'c2', nombre: 'Ajena', estado: 'Activa' },
  },
  tecnicos: {
    t1: { idCuenta: 'c1', nombre: 'Ana Torres', rol: 'tecnico', estado: 'Activo', uidAuth: 'u1', ID_Especialidad: 'm1' },
    t2: { idCuenta: 'c1', nombre: 'Luis Pérez', rol: 'tecnico', estado: 'Activo', uidAuth: 'u2', ID_Especialidades: ['m2', 'm1'], ID_Especialidad: 'm2' },
  },
};

describe('ejecutor de datos de prueba', () => {
  let base;
  let contexto;
  let preguntas;
  const preguntar = (respuesta) => async (proyecto) => { preguntas.push(proyecto); return respuesta; };
  const ctx = (extra = {}) => ({ db: base.db, Timestamp, cuenta: { id: 'c1', ...EMPRESA.cuentas.c1 }, proyecto: 'fixent-demo', ejecutar: false, preguntar: preguntar(true), ...extra });

  beforeEach(() => {
    mock.method(console, 'log', () => {});
    base = crearBase(EMPRESA);
    preguntas = [];
    contexto = ctx();
  });

  it('sin --ejecutar solo muestra el plan: no escribe y no pregunta', async () => {
    const antes = base.datos.size;
    await sembrar(contexto);
    assert.equal(base.datos.size, antes);
    assert.equal(preguntas.length, 0);
  });

  it('si no se confirma el nombre del proyecto, no escribe nada', async () => {
    const antes = base.datos.size;
    await sembrar(ctx({ ejecutar: true, preguntar: preguntar(false) }));
    assert.equal(base.datos.size, antes);
    assert.deepEqual(preguntas, ['fixent-demo']);
  });

  it('con --ejecutar y confirmación escribe los documentos del plan, con Timestamp y la marca del lote', async () => {
    await sembrar(ctx({ ejecutar: true }));
    const tickets = base.cuenta('tickets');
    assert.equal(tickets.length, 54);
    tickets.forEach((t) => {
      assert.equal(t.Lote_Prueba, MARCA_LOTE);
      assert.equal(t.idCuenta, 'c1');
      assert.equal(typeof t.Creado_En._ms, 'number', 'Creado_En no es Timestamp');
      assert.equal(t.Numero, undefined, 'los números los pone el motor, no el script');
    });
    const nuevas = base.cuenta('matriz_especialidades').filter((e) => e.idCuenta === 'c1' && ['General', 'Incendios'].includes(e.nombre));
    assert.equal(nuevas.length, 2);
    nuevas.forEach((e) => { assert.equal(e.creadoPor, 'uAdmin'); assert.equal(e.estado, 'Activa'); assert.equal(e.tipo_ruteo, 'automatico'); });
    const cerrojos = base.cuenta('tickets_activos');
    assert.ok(cerrojos.length > 0);
    cerrojos.forEach((c) => assert.equal(c.ID_QR, c.id));
    assert.ok(base.cuenta('Ubicaciones_QR').every((u) => u.Lote_Prueba === MARCA_LOTE && typeof u.Creado_En._ms === 'number'));
    assert.ok(base.cuenta('auditoria_tickets').length > 0);
    // Nada se escribe en otras empresas ni en cuentas, usuarios o técnicos.
    assert.equal(base.cuenta('cuentas').length, 1);
    assert.equal(base.cuenta('tecnicos').length, 2);
    assert.equal(base.cuenta('usuarios').length, 2);
  });

  it('una segunda ejecución no duplica: exige limpiar antes', async () => {
    await sembrar(ctx({ ejecutar: true }));
    const antes = base.datos.size;
    await assert.rejects(() => sembrar(ctx({ ejecutar: true })), /Ya hay 54 tickets de prueba/);
    assert.equal(base.datos.size, antes);
  });

  it('exige un socio o administrador como autor de las asignaciones', async () => {
    const sinAdmin = crearBase({ ...EMPRESA, usuarios: { uOtra: { idCuenta: 'c2', rol: 'socio' } } });
    await assert.rejects(() => sembrar(ctx({ db: sinAdmin.db })), /socio o administrador/);
  });

  it('limpiar sin --ejecutar no borra nada', async () => {
    await sembrar(ctx({ ejecutar: true }));
    const antes = base.datos.size;
    await limpiar(contexto);
    assert.equal(base.datos.size, antes);
  });

  it('limpiar borra tickets, cerrojos, bitácora (incluida la que escribió la app) y etiquetas de prueba, y respeta lo real', async () => {
    await sembrar(ctx({ ejecutar: true }));
    const ticketDePrueba = base.cuenta('tickets')[0];
    const etiquetaDePrueba = base.cuenta('Ubicaciones_QR')[0];
    // Lo que la aplicación escribe después sobre un ticket de prueba (sin marca): la bitácora se borra con el ticket.
    base.datos.set('auditoria_tickets/delMotor', { idCuenta: 'c1', ID_Ticket: ticketDePrueba.id, Tipo: 'ASIGNACION' });
    // Un ticket real, con su bitácora, y un ticket real sobre una etiqueta de prueba: la etiqueta se conserva.
    base.datos.set('tickets/real1', { idCuenta: 'c1', Estado: 'Abierto', Descripcion: 'La luz del baño no enciende.' });
    base.datos.set('auditoria_tickets/real1_a', { idCuenta: 'c1', ID_Ticket: 'real1', Tipo: 'ASIGNACION' });
    base.datos.set('tickets/real2', { idCuenta: 'c1', Estado: 'Abierto', Descripcion: 'Otro reporte real.', ID_QR: etiquetaDePrueba.id });
    base.datos.set('tickets/deOtraEmpresa', { idCuenta: 'c2', Estado: 'Abierto', Lote_Prueba: MARCA_LOTE });

    await limpiar(ctx({ ejecutar: true }));

    assert.deepEqual(base.cuenta('tickets').map((t) => t.id).sort(), ['deOtraEmpresa', 'real1', 'real2']);
    assert.deepEqual(base.cuenta('tickets_activos'), []);
    assert.deepEqual(base.cuenta('auditoria_tickets').map((a) => a.id), ['real1_a']);
    assert.deepEqual(base.cuenta('Ubicaciones_QR').map((u) => u.id), [etiquetaDePrueba.id]);
    // Las especialidades creadas se quedan: son especialidades normales de la empresa.
    assert.equal(base.cuenta('matriz_especialidades').filter((e) => ['General', 'Incendios'].includes(e.nombre)).length, 2);
    assert.deepEqual(preguntas, ['fixent-demo', 'fixent-demo']);
  });

  it('limpiar sin datos de prueba no pregunta ni borra', async () => {
    await limpiar(ctx({ ejecutar: true }));
    assert.equal(preguntas.length, 0);
  });

  it('escribe en lotes de a lo sumo 400 operaciones', async () => {
    const vacia = crearBase({});
    const operaciones = Array.from({ length: 950 }, (_, i) => ({ ref: vacia.db.collection('x').doc(`d${i}`), datos: { i } }));
    await escribirPorLotes(vacia.db, operaciones);
    assert.deepEqual(vacia.lotes, [MAX_OPERACIONES_POR_LOTE, MAX_OPERACIONES_POR_LOTE, 150]);
    assert.equal(vacia.datos.size, 950);
  });

  it('crear no pisa: si un documento ya existe, el lote falla', async () => {
    const vacia = crearBase({ x: { d1: { i: 1 } } });
    await assert.rejects(() => escribirPorLotes(vacia.db, [{ ref: vacia.db.collection('x').doc('d1'), datos: { i: 2 } }]), /ALREADY_EXISTS/);
    assert.equal(vacia.datos.get('x/d1').i, 1);
  });

  it('el proyecto nunca se elige solo: hay que indicarlo y producción exige una bandera', () => {
    const proyectos = { default: 'fixent-b6102', produccion: 'fixent-b6102', desarrollo: 'fixent-dev' };
    assert.deepEqual(resolverProyecto('desarrollo', proyectos), { id: 'fixent-dev', esProduccion: false });
    assert.deepEqual(resolverProyecto('fixent-dev', proyectos), { id: 'fixent-dev', esProduccion: false });
    assert.throws(() => resolverProyecto(undefined, proyectos), /Indica el proyecto.*desarrollo \(fixent-dev\)/);
    // «default» y el identificador de producción son producción aunque no se escriba el alias «produccion».
    assert.throws(() => resolverProyecto('produccion', proyectos), /proyecto de producción/);
    assert.throws(() => resolverProyecto('default', proyectos), /proyecto de producción/);
    assert.throws(() => resolverProyecto('fixent-b6102', proyectos), /proyecto de producción/);
    assert.deepEqual(resolverProyecto('produccion', proyectos, { permitirProduccion: true }), { id: 'fixent-b6102', esProduccion: true });
    // Sin .firebaserc se acepta un identificador explícito.
    assert.deepEqual(resolverProyecto('otro-proyecto', {}), { id: 'otro-proyecto', esProduccion: false });
  });

  it('resuelve la empresa: la indicada, la única o error si hay dudas', async () => {
    assert.equal((await resolverCuenta(base.db, 'c1')).nombreEmpresa, 'Empresa Demo');
    assert.equal((await resolverCuenta(base.db, null)).id, 'c1');
    await assert.rejects(() => resolverCuenta(base.db, 'zzz'), /no existe/);
    const dos = crearBase({ cuentas: { c1: {}, c2: {} } });
    await assert.rejects(() => resolverCuenta(dos.db, null), /más de una empresa/);
    await assert.rejects(() => resolverCuenta(crearBase({}).db, null), /ninguna empresa/);
  });
});
