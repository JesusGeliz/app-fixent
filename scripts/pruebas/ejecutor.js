// Lógica de `scripts/sembrarPruebas.js`: lee la empresa, construye el plan y lo escribe o lo borra. Recibe la base de
// datos (`db`) y `Timestamp` ya inicializados, así se prueba con una base en memoria (`tests/scripts/ejecutor.test.js`).

import { createInterface } from 'node:readline/promises';
import { MARCA_LOTE, construirPlan, resumirPlan } from './planPruebas.js';

const COLECCIONES = {
  CUENTAS: 'cuentas',
  USUARIOS: 'usuarios',
  PERSONAL: 'tecnicos',
  ESPECIALIDADES: 'matriz_especialidades',
  UBICACIONES_QR: 'Ubicaciones_QR',
  TICKETS: 'tickets',
  TICKETS_ACTIVOS: 'tickets_activos',
  AUDITORIA_TICKETS: 'auditoria_tickets',
};
export const MAX_OPERACIONES_POR_LOTE = 400;
const NOMBRES_VENTANA = { hoy: 'hoy', ayer: 'ayer', sem: '2–6 días', mes: '8–29 días', trim: '31–89 días', antiguo: 'más de 89 días' };

/**
 * Proyecto de Firebase sobre el que se escribe. Nunca se elige solo: en `.firebaserc` el alias «default» apunta a
 * producción, así que hay que indicarlo (alias o identificador). Producción exige además `permitirProduccion`.
 * `proyectos` es el objeto `projects` de `.firebaserc` ({ alias: id }).
 */
export const resolverProyecto = (valor, proyectos = {}, { permitirProduccion = false } = {}) => {
  const alias = Object.entries(proyectos).map(([nombre, id]) => `${nombre} (${id})`).join(', ');
  if (!valor) throw new Error(`Indica el proyecto con --proyecto <alias o id>.${alias ? ` Disponibles: ${alias}.` : ''}`);
  const id = proyectos[valor] ?? valor;
  const esProduccion = valor === 'produccion' || id === proyectos.produccion;
  if (esProduccion && !permitirProduccion) {
    throw new Error(`«${valor}» es el proyecto de producción (${id}). Los datos de prueba van a desarrollo; si de verdad quieres escribir en producción, añade --permitir-produccion.`);
  }
  return { id, esProduccion };
};

const leerColeccion = async (db, coleccion, idCuenta) => {
  const instantanea = await db.collection(coleccion).where('idCuenta', '==', idCuenta).get();
  return instantanea.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const resolverCuenta = async (db, idCuenta) => {
  if (idCuenta) {
    const documento = await db.collection(COLECCIONES.CUENTAS).doc(idCuenta).get();
    if (!documento.exists) throw new Error(`La cuenta «${idCuenta}» no existe en este proyecto.`);
    return { id: documento.id, ...documento.data() };
  }
  const cuentas = await db.collection(COLECCIONES.CUENTAS).limit(2).get();
  if (cuentas.empty) throw new Error('Este proyecto no tiene ninguna empresa.');
  if (cuentas.size > 1) throw new Error('Hay más de una empresa: indica cuál con --cuenta <id>.');
  return { id: cuentas.docs[0].id, ...cuentas.docs[0].data() };
};

const confirmar = async (proyecto, resumen) => {
  const lectura = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const respuesta = (await lectura.question(`\n${resumen}\nPara continuar escribe el nombre del proyecto («${proyecto}»); cualquier otra cosa cancela.\n> `)).trim();
    return respuesta === proyecto;
  } finally {
    lectura.close();
  }
};

export const escribirPorLotes = async (db, operaciones) => {
  for (let i = 0; i < operaciones.length; i += MAX_OPERACIONES_POR_LOTE) {
    const lote = db.batch();
    operaciones.slice(i, i + MAX_OPERACIONES_POR_LOTE).forEach((operacion) => {
      // `create` falla si el documento ya existe: una repetición nunca pisa datos.
      if (operacion.borrar) lote.delete(operacion.ref);
      else lote.create(operacion.ref, operacion.datos);
    });
    await lote.commit();
  }
};

const lista = (conteos) => Object.entries(conteos).map(([clave, n]) => `${clave} ${n}`).join(' · ');

// -------------------------------------------------------------------------------------------------- sembrar
// `casos` y `marca` permiten sembrar otro catálogo (los escenarios de `sembrarEscenarios.js`) con su propia marca de lote.
export const sembrar = async ({ db, Timestamp, cuenta, proyecto, ejecutar, preguntar = confirmar, casos, marca = MARCA_LOTE }) => {
  const idCuenta = cuenta.id;
  const [tickets, usuarios, especialidades, personal] = await Promise.all([
    leerColeccion(db, COLECCIONES.TICKETS, idCuenta),
    leerColeccion(db, COLECCIONES.USUARIOS, idCuenta),
    leerColeccion(db, COLECCIONES.ESPECIALIDADES, idCuenta),
    leerColeccion(db, COLECCIONES.PERSONAL, idCuenta),
  ]);

  const previos = tickets.filter((t) => t.Lote_Prueba === marca).length;
  if (previos > 0) {
    throw new Error(`Ya hay ${previos} tickets de prueba en esta empresa. Bórralos antes con --limpiar --ejecutar para no duplicarlos.`);
  }

  const admin = usuarios.find((u) => u.rol === 'socio') ?? usuarios.find((u) => u.rol === 'administrador');
  if (!admin) throw new Error('La empresa no tiene un usuario socio o administrador: no hay quién figure como autor de las asignaciones.');

  const plan = construirPlan({
    ahora: Date.now(),
    casos,
    marca,
    idCuenta,
    nombreEmpresa: cuenta.nombreEmpresa ?? '',
    admin: { uid: admin.id, nombre: admin.nombre ?? 'Administración' },
    especialidades: especialidades.map((e) => ({ id: e.id, nombre: e.nombre, estado: e.estado, tipo_ruteo: e.tipo_ruteo, sla_base: e.sla_base })),
    personal: personal.map((p) => ({
      id: p.id, nombre: p.nombre, rol: p.rol, estado: p.estado, uidAuth: p.uidAuth,
      ID_Especialidad: p.ID_Especialidad, ID_Especialidades: p.ID_Especialidades, especialidad: p.especialidad,
    })),
  });
  const r = resumirPlan(plan);

  const lineas = [
    `Plan para «${cuenta.nombreEmpresa ?? idCuenta}» (cuenta ${idCuenta}) en el proyecto ${proyecto}`,
    `  Tickets: ${r.tickets} (${Object.entries(r.porVentana).map(([v, n]) => `${NOMBRES_VENTANA[v]} ${n}`).join(' · ')})`,
    `  Estados: ${lista(r.porEstado)}   (sin asignar: ${r.sinAsignar})`,
    `  Impactos: ${lista(r.porImpacto)}`,
    `  Orígenes: ${lista(r.porOrigen)}`,
    `  Especialidades: ${lista(r.porEspecialidad)}`,
    `  Especialidades nuevas: ${r.especialidadesNuevas.length ? r.especialidadesNuevas.join(', ') : 'ninguna'}`,
    `  Etiquetas QR de prueba: ${r.ubicaciones} · cerrojos RN-101: ${r.cerrojos} · registros de bitácora: ${r.auditoria}`,
  ];
  console.log(lineas.join('\n'));
  if (plan.avisos.length) console.log(`\nAvisos:\n${plan.avisos.map((a) => `  - ${a}`).join('\n')}`);

  const operaciones = [
    ...plan.especialidadesNuevas.map((e) => ({
      ref: db.collection(COLECCIONES.ESPECIALIDADES).doc(e.id),
      datos: { nombre: e.nombre, sla_base: e.sla_base, tipo_ruteo: e.tipo_ruteo, estado: e.estado, idCuenta, fechaCreacion: Timestamp.now(), creadoPor: admin.id },
    })),
    ...plan.ubicaciones.map((u) => ({ ref: db.collection(COLECCIONES.UBICACIONES_QR).doc(u.ID_QR), datos: convertirTiempos(u, Timestamp) })),
    ...plan.tickets.map((t) => ({ ref: db.collection(COLECCIONES.TICKETS).doc(t.id), datos: convertirTiempos(t.datos, Timestamp) })),
    ...plan.bloqueos.map((b) => ({ ref: db.collection(COLECCIONES.TICKETS_ACTIVOS).doc(b.idQR), datos: convertirTiempos(b.datos, Timestamp) })),
    ...plan.auditoria.map((a) => ({ ref: db.collection(COLECCIONES.AUDITORIA_TICKETS).doc(a.id), datos: convertirTiempos(a.datos, Timestamp) })),
  ];

  if (!ejecutar) {
    console.log(`\nSimulación: no se escribió nada (${operaciones.length} documentos). Para escribir, añade --ejecutar.`);
    return;
  }
  if (!(await preguntar(proyecto, `Se escribirán ${operaciones.length} documentos reales en «${cuenta.nombreEmpresa ?? idCuenta}».`))) {
    console.log('Cancelado: no se escribió nada.');
    return;
  }
  await escribirPorLotes(db, operaciones);
  console.log(`\nListo: ${operaciones.length} documentos escritos.`);
  console.log('Abre el Panel con la sesión del administrador: el motor numerará los tickets (TK-…) y las etiquetas en orden de llegada y asignará los tickets abiertos de las especialidades que tengan técnico.');
};

// Las marcas de tiempo del plan son milisegundos; Firestore las guarda como Timestamp.
const convertirTiempos = (datos, Timestamp) =>
  Object.fromEntries(Object.entries(datos).map(([clave, valor]) => [clave, typeof valor === 'number' && /_(En|Desde)$/.test(clave) ? Timestamp.fromMillis(valor) : valor]));

// -------------------------------------------------------------------------------------------------- limpiar
export const limpiar = async ({ db, cuenta, proyecto, ejecutar, preguntar = confirmar, marca = MARCA_LOTE }) => {
  const idCuenta = cuenta.id;
  const [tickets, bloqueos, auditoria, ubicaciones] = await Promise.all([
    leerColeccion(db, COLECCIONES.TICKETS, idCuenta),
    leerColeccion(db, COLECCIONES.TICKETS_ACTIVOS, idCuenta),
    leerColeccion(db, COLECCIONES.AUDITORIA_TICKETS, idCuenta),
    leerColeccion(db, COLECCIONES.UBICACIONES_QR, idCuenta),
  ]);

  const ticketsPrueba = tickets.filter((t) => t.Lote_Prueba === marca);
  const ids = new Set(ticketsPrueba.map((t) => t.id));
  // La bitácora de un ticket de prueba incluye lo que escribió la aplicación después (p. ej. asignaciones del motor).
  const bloqueosPrueba = bloqueos.filter((b) => b.Lote_Prueba === marca || ids.has(b.ID_Ticket));
  const auditoriaPrueba = auditoria.filter((a) => a.Lote_Prueba === marca || ids.has(a.ID_Ticket));
  const ubicacionesPrueba = ubicaciones.filter((u) => u.Lote_Prueba === marca);
  // Una etiqueta de prueba que ya usa un ticket real no se borra.
  const enUso = ubicacionesPrueba.filter((u) => tickets.some((t) => !ids.has(t.id) && t.ID_QR === u.id));
  const ubicacionesABorrar = ubicacionesPrueba.filter((u) => !enUso.includes(u));

  console.log([
    `Limpieza para «${cuenta.nombreEmpresa ?? idCuenta}» (cuenta ${idCuenta}) en el proyecto ${proyecto}`,
    `  Tickets de prueba: ${ticketsPrueba.length}`,
    `  Cerrojos RN-101: ${bloqueosPrueba.length}`,
    `  Registros de bitácora: ${auditoriaPrueba.length}`,
    `  Etiquetas QR de prueba: ${ubicacionesABorrar.length}${enUso.length ? ` (se conservan ${enUso.length} que ya usa un ticket real)` : ''}`,
    '  Las especialidades «General» e «Incendios» no se borran: son especialidades normales de la empresa.',
    '  Los contadores TK y QR no retroceden: los tickets reales seguirán la numeración (queda un hueco).',
  ].join('\n'));

  const operaciones = [
    ...ticketsPrueba.map((t) => ({ borrar: true, ref: db.collection(COLECCIONES.TICKETS).doc(t.id) })),
    ...bloqueosPrueba.map((b) => ({ borrar: true, ref: db.collection(COLECCIONES.TICKETS_ACTIVOS).doc(b.id) })),
    ...auditoriaPrueba.map((a) => ({ borrar: true, ref: db.collection(COLECCIONES.AUDITORIA_TICKETS).doc(a.id) })),
    ...ubicacionesABorrar.map((u) => ({ borrar: true, ref: db.collection(COLECCIONES.UBICACIONES_QR).doc(u.id) })),
  ];
  if (operaciones.length === 0) {
    console.log('\nNo hay datos de prueba que borrar.');
    return;
  }
  if (!ejecutar) {
    console.log(`\nSimulación: no se borró nada (${operaciones.length} documentos). Para borrar, añade --ejecutar.`);
    return;
  }
  if (!(await preguntar(proyecto, `Se borrarán ${operaciones.length} documentos de prueba de «${cuenta.nombreEmpresa ?? idCuenta}». No se puede deshacer.`))) {
    console.log('Cancelado: no se borró nada.');
    return;
  }
  await escribirPorLotes(db, operaciones);
  console.log(`\nListo: ${operaciones.length} documentos borrados.`);
};

