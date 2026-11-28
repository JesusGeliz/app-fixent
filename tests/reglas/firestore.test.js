// Pruebas de las reglas de seguridad de Firestore (Módulo 0.7a).
// Se ejecutan contra el emulador: `npm run test:reglas`.
// Cada prueba ejercita la frontera real del backend, no la interfaz.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { before, after, beforeEach, describe, it } from 'node:test';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';

let entorno;

const CUENTA_A = 'cuentaA';
const CUENTA_B = 'cuentaB';

const ubicacion = (idQR, idCuenta) => ({
  ID_QR: idQR,
  Sede: 'Sede Norte',
  Piso: 'Piso 1',
  Zona: 'Cocina',
  Equipo: 'Nevera',
  Estado_Configuracion: true,
  idCuenta,
});

const reporte = (idTicket, idQR, idCuenta, extra = {}) => ({
  ID_Ticket: idTicket,
  Titulo_Autogenerado: `Reporte ${idTicket}`,
  Estado: 'Abierto',
  Impacto: 'Medio',
  ID_QR: idQR,
  Descripcion: 'La nevera gotea agua al piso',
  Origen: 'QR_PUBLICO',
  idCuenta,
  Creado_En: serverTimestamp(),
  ...extra,
});

// Alta atómica del reporte público: ticket + cerrojo RN-101 en el mismo lote.
const crearReporte = async (db, idTicket, idQR, idCuenta, extra) => {
  const lote = writeBatch(db);
  lote.set(doc(db, 'tickets', idTicket), reporte(idTicket, idQR, idCuenta, extra));
  lote.set(doc(db, 'tickets_activos', idQR), {
    ID_QR: idQR,
    ID_Ticket: idTicket,
    idCuenta,
    Creado_En: serverTimestamp(),
  });
  return lote.commit();
};

before(async () => {
  entorno = await initializeTestEnvironment({
    projectId: 'demo-fixent',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

after(async () => {
  await entorno.cleanup();
});

beforeEach(async () => {
  await entorno.clearFirestore();
  await entorno.withSecurityRulesDisabled(async (contexto) => {
    const db = contexto.firestore();
    await setDoc(doc(db, 'cuentas', CUENTA_A), { nombreEmpresa: 'Empresa A', uidFundador: 'socioA' });
    await setDoc(doc(db, 'cuentas', CUENTA_B), { nombreEmpresa: 'Empresa B', uidFundador: 'socioB' });
    await setDoc(doc(db, 'usuarios', 'socioA'), { idCuenta: CUENTA_A, rol: 'socio' });
    await setDoc(doc(db, 'usuarios', 'tecnicoA'), { idCuenta: CUENTA_A, rol: 'tecnico' });
    await setDoc(doc(db, 'usuarios', 'adminA'), { idCuenta: CUENTA_A, rol: 'administrador' });
    await setDoc(doc(db, 'usuarios', 'socioB'), { idCuenta: CUENTA_B, rol: 'socio' });
    await setDoc(doc(db, 'Ubicaciones_QR', 'qrA'), ubicacion('qrA', CUENTA_A));
    await setDoc(doc(db, 'Ubicaciones_QR', 'qrB'), ubicacion('qrB', CUENTA_B));
    await setDoc(doc(db, 'tickets', 'ticketB1'), {
      ...reporte('ticketB1', 'qrB', CUENTA_B),
      Creado_En: Timestamp.now(),
    });
  });
});

const comoSocioA = () => entorno.authenticatedContext('socioA').firestore();
const comoTecnicoA = () => entorno.authenticatedContext('tecnicoA').firestore();
const comoAdminA = () => entorno.authenticatedContext('adminA').firestore();
const comoSocioB = () => entorno.authenticatedContext('socioB').firestore();
const sinSesion = () => entorno.unauthenticatedContext().firestore();

describe('RN-001 · acceso sin sesión', () => {
  it('niega leer tickets sin sesión', async () => {
    await assertFails(getDoc(doc(sinSesion(), 'tickets', 'ticketB1')));
  });

  it('niega listar usuarios y cuentas sin sesión', async () => {
    await assertFails(getDocs(collection(sinSesion(), 'usuarios')));
    await assertFails(getDoc(doc(sinSesion(), 'cuentas', CUENTA_A)));
  });

  it('niega cualquier colección no declarada (denegación por defecto)', async () => {
    await assertFails(getDoc(doc(comoSocioA(), 'coleccion_inexistente', 'x')));
    await assertFails(setDoc(doc(comoSocioA(), 'coleccion_inexistente', 'x'), { a: 1 }));
  });
});

describe('Aislamiento entre empresas (idCuenta)', () => {
  it('una empresa no lee tickets de otra', async () => {
    await assertFails(getDoc(doc(comoSocioA(), 'tickets', 'ticketB1')));
  });

  it('la empresa dueña sí lee sus tickets', async () => {
    await assertSucceeds(getDoc(doc(comoSocioB(), 'tickets', 'ticketB1')));
  });

  it('una empresa no lee la cuenta ni el perfil de otra', async () => {
    await assertFails(getDoc(doc(comoSocioA(), 'cuentas', CUENTA_B)));
    await assertFails(getDoc(doc(comoSocioA(), 'usuarios', 'socioB')));
  });

  it('una empresa no crea ubicaciones QR en otra cuenta', async () => {
    await assertFails(setDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrX'), ubicacion('qrX', CUENTA_B)));
  });

  it('una empresa no asigna un técnico de otra cuenta', async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'tecnicos', 'tecB'), { idCuenta: CUENTA_B, nombre: 'Técnico B' });
      await setDoc(doc(db, 'tickets', 'ticketA1'), {
        ...reporte('ticketA1', 'qrA', CUENTA_A),
        Creado_En: Timestamp.now(),
      });
    });
    await assertFails(
      updateDoc(doc(comoSocioA(), 'tickets', 'ticketA1'), {
        ID_Tecnico: 'tecB',
        Tecnico_Nombre: 'Técnico B',
        Asignado_En: serverTimestamp(),
        Asignado_Por: 'socioA',
      }),
    );
  });
});

describe('Roles', () => {
  it('el técnico no crea ubicaciones QR; el socio sí', async () => {
    await assertFails(setDoc(doc(comoTecnicoA(), 'Ubicaciones_QR', 'qrN'), ubicacion('qrN', CUENTA_A)));
    await assertSucceeds(setDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrN'), ubicacion('qrN', CUENTA_A)));
  });

  it('el técnico no escribe en tecnicos ni matriz_especialidades', async () => {
    await assertFails(setDoc(doc(comoTecnicoA(), 'tecnicos', 't1'), { idCuenta: CUENTA_A, nombre: 'X' }));
    await assertFails(setDoc(doc(comoTecnicoA(), 'matriz_especialidades', 'e1'), { idCuenta: CUENTA_A, nombre: 'Eléctrico' }));
  });

  it('un usuario no se cambia el rol ni la cuenta (escalada de privilegios)', async () => {
    await assertFails(updateDoc(doc(comoTecnicoA(), 'usuarios', 'tecnicoA'), { rol: 'socio' }));
    await assertFails(updateDoc(doc(comoTecnicoA(), 'usuarios', 'tecnicoA'), { idCuenta: CUENTA_B }));
  });

  // RD-112: el registro de turno tiene forma cerrada y de la propia empresa.
  it('un operador registra su cambio de turno con la forma esperada y de su empresa', async () => {
    const registro = { usuario: 'tecnico@empresa-a.com', rol: 'tecnico', accion: 'activo', timestamp: Date.now(), idCuenta: CUENTA_A };
    await assertSucceeds(setDoc(doc(comoTecnicoA(), 'registros_turno', 'r2'), registro));
    await assertFails(setDoc(doc(comoTecnicoA(), 'registros_turno', 'r3'), { ...registro, idCuenta: CUENTA_B }));
    await assertFails(setDoc(doc(sinSesion(), 'registros_turno', 'r4'), registro));
  });

  it('niega registros de turno con campos de más, un estado inventado, un texto enorme o una hora lejana', async () => {
    const registro = { usuario: 'tecnico@empresa-a.com', rol: 'tecnico', accion: 'pausado', timestamp: Date.now(), idCuenta: CUENTA_A };
    await assertFails(setDoc(doc(comoTecnicoA(), 'registros_turno', 'r5'), { ...registro, relleno: 'x' }));
    await assertFails(setDoc(doc(comoTecnicoA(), 'registros_turno', 'r6'), { ...registro, accion: 'vacaciones' }));
    await assertFails(setDoc(doc(comoTecnicoA(), 'registros_turno', 'r7'), { ...registro, usuario: 'u'.repeat(121) }));
    await assertFails(setDoc(doc(comoTecnicoA(), 'registros_turno', 'r8'), { ...registro, timestamp: Date.now() - 3 * 86400000 }));
    await assertFails(setDoc(doc(comoTecnicoA(), 'registros_turno', 'r9'), { usuario: 'a', accion: 'activo', timestamp: Date.now(), idCuenta: CUENTA_A }));
  });

  it('el técnico no lee los registros de turno de la empresa', async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      await setDoc(doc(contexto.firestore(), 'registros_turno', 'r1'), { idCuenta: CUENTA_A });
    });
    await assertFails(getDoc(doc(comoTecnicoA(), 'registros_turno', 'r1')));
    await assertSucceeds(getDoc(doc(comoSocioA(), 'registros_turno', 'r1')));
  });
});

describe('Lectura pública del QR (HU-01)', () => {
  it('permite resolver una etiqueta puntual sin sesión', async () => {
    await assertSucceeds(getDoc(doc(sinSesion(), 'Ubicaciones_QR', 'qrA')));
  });

  it('niega enumerar el inventario de ubicaciones sin sesión', async () => {
    await assertFails(getDocs(collection(sinSesion(), 'Ubicaciones_QR')));
  });
});

describe('RN-101 · cerrojo por ID_QR activo', () => {
  it('permite el primer reporte público (ticket + cerrojo en el mismo lote)', async () => {
    await assertSucceeds(crearReporte(sinSesion(), 'ticketA1', 'qrA', CUENTA_A));
  });

  it('bloquea un segundo reporte mientras el primero siga activo', async () => {
    await assertSucceeds(crearReporte(sinSesion(), 'ticketA1', 'qrA', CUENTA_A));
    await assertFails(crearReporte(sinSesion(), 'ticketA2', 'qrA', CUENTA_A));
  });

  it('bloquea un ticket sin su cerrojo', async () => {
    await assertFails(setDoc(doc(sinSesion(), 'tickets', 'ticketA3'), reporte('ticketA3', 'qrA', CUENTA_A)));
  });

  it('bloquea un reporte que declara otra empresa distinta a la de la etiqueta', async () => {
    await assertFails(crearReporte(sinSesion(), 'ticketA4', 'qrA', CUENTA_B));
  });

  it('libera el cerrojo solo al cancelar el ticket (Administrador)', async () => {
    await assertSucceeds(crearReporte(sinSesion(), 'ticketA1', 'qrA', CUENTA_A));
    const db = comoSocioA();
    const lote = writeBatch(db);
    lote.update(doc(db, 'tickets', 'ticketA1'), {
      Estado: 'Cancelado',
      Justificacion_Cancelacion: 'Reporte duplicado por el área vecina',
      Cancelado_En: serverTimestamp(),
      Cancelado_Por: 'socioA',
    });
    lote.delete(doc(db, 'tickets_activos', 'qrA'));
    await assertSucceeds(lote.commit());
    await assertSucceeds(crearReporte(sinSesion(), 'ticketA5', 'qrA', CUENTA_A));
  });

  // RD-112: el cerrojo solo nace con su propio ticket, para la misma etiqueta y la misma empresa.
  it('niega un cerrojo que apunta a un ticket que ya existía (bloquear una etiqueta sin reporte)', async () => {
    await assertFails(setDoc(doc(sinSesion(), 'tickets_activos', 'qrA'), {
      ID_QR: 'qrA',
      ID_Ticket: 'ticketB1',
      idCuenta: CUENTA_A,
      Creado_En: serverTimestamp(),
    }));
    // La etiqueta sigue libre: el reporte de verdad sí entra.
    await assertSucceeds(crearReporte(sinSesion(), 'ticketA1', 'qrA', CUENTA_A));
  });

  it('niega un segundo cerrojo, en el mismo lote, para una etiqueta distinta a la de su ticket', async () => {
    const db = sinSesion();
    const lote = writeBatch(db);
    lote.set(doc(db, 'tickets', 'ticketA9'), reporte('ticketA9', 'qrA', CUENTA_A));
    lote.set(doc(db, 'tickets_activos', 'qrA'), { ID_QR: 'qrA', ID_Ticket: 'ticketA9', idCuenta: CUENTA_A, Creado_En: serverTimestamp() });
    lote.set(doc(db, 'tickets_activos', 'qrB'), { ID_QR: 'qrB', ID_Ticket: 'ticketA9', idCuenta: CUENTA_B, Creado_En: serverTimestamp() });
    await assertFails(lote.commit());
  });

  it('no permite liberar el cerrojo sin cerrar o cancelar el ticket', async () => {
    await assertSucceeds(crearReporte(sinSesion(), 'ticketA1', 'qrA', CUENTA_A));
    await assertFails(setDoc(doc(comoSocioA(), 'tickets_activos', 'qrA'), { ID_QR: 'qrA' }));
    await assertFails(
      (async () => {
        const db = comoSocioA();
        const lote = writeBatch(db);
        lote.delete(doc(db, 'tickets_activos', 'qrA'));
        return lote.commit();
      })(),
    );
  });
});

describe('Edición y baja de etiquetas QR', () => {
  it('el administrador corrige los datos de ubicación de su etiqueta', async () => {
    await assertSucceeds(
      updateDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrA'), { Zona: 'Bodega', Actualizado_En: serverTimestamp() }),
    );
  });

  it('nadie cambia el identificador, la cuenta ni otros campos de la etiqueta', async () => {
    await assertFails(updateDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrA'), { idCuenta: CUENTA_B }));
    await assertFails(updateDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrA'), { Estado_Configuracion: false }));
  });

  it('el técnico y otra empresa no editan ni eliminan la etiqueta', async () => {
    await assertFails(updateDoc(doc(comoTecnicoA(), 'Ubicaciones_QR', 'qrA'), { Zona: 'X' }));
    await assertFails(updateDoc(doc(comoSocioB(), 'Ubicaciones_QR', 'qrA'), { Zona: 'X' }));
    await assertFails(deleteDoc(doc(comoTecnicoA(), 'Ubicaciones_QR', 'qrA')));
    await assertFails(deleteDoc(doc(comoSocioB(), 'Ubicaciones_QR', 'qrA')));
  });

  it('el administrador elimina una etiqueta sin reporte activo', async () => {
    await assertSucceeds(deleteDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrA')));
  });

  it('RN-101: no se elimina una etiqueta con reporte activo', async () => {
    await assertSucceeds(crearReporte(sinSesion(), 'ticketA1', 'qrA', CUENTA_A));
    await assertFails(deleteDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrA')));
  });
});

describe('RN-401 · sello de tiempo del servidor', () => {
  it('rechaza un Creado_En enviado por el dispositivo', async () => {
    await assertFails(
      crearReporte(sinSesion(), 'ticketA6', 'qrA', CUENTA_A, {
        Creado_En: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')),
      }),
    );
  });
});

describe('Validación de frontera del reporte público', () => {
  it('rechaza campos fuera del esquema cerrado', async () => {
    await assertFails(crearReporte(sinSesion(), 'ticketA7', 'qrA', CUENTA_A, { Estado_Oculto: true }));
  });

  it('rechaza un estado inicial distinto de Abierto', async () => {
    await assertFails(crearReporte(sinSesion(), 'ticketA8', 'qrA', CUENTA_A, { Estado: 'Cerrado' }));
  });

  it('rechaza descripciones menores a 10 caracteres', async () => {
    await assertFails(crearReporte(sinSesion(), 'ticketA9', 'qrA', CUENTA_A, { Descripcion: 'corta' }));
  });
});

describe('RN-201 · especialidad por defecto del QR y categoría del ticket', () => {
  const sembrarEspecialidades = () =>
    entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'matriz_especialidades', 'espElectricoA'), { nombre: 'Eléctrico', idCuenta: CUENTA_A });
      await setDoc(doc(db, 'matriz_especialidades', 'espHidraulicoB'), { nombre: 'Hidráulico', idCuenta: CUENTA_B });
      await setDoc(doc(db, 'Ubicaciones_QR', 'qrConEsp'), {
        ...ubicacion('qrConEsp', CUENTA_A),
        ID_Especialidad: 'espElectricoA',
        Especialidad_Nombre: 'Eléctrico',
      });
    });

  it('el admin crea un QR con una especialidad de su empresa', async () => {
    await sembrarEspecialidades();
    await assertSucceeds(
      setDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrNuevo'), {
        ...ubicacion('qrNuevo', CUENTA_A),
        ID_Especialidad: 'espElectricoA',
        Especialidad_Nombre: 'Eléctrico',
      }),
    );
  });

  it('rechaza un QR con la especialidad de otra empresa', async () => {
    await sembrarEspecialidades();
    await assertFails(
      setDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrNuevo'), {
        ...ubicacion('qrNuevo', CUENTA_A),
        ID_Especialidad: 'espHidraulicoB',
        Especialidad_Nombre: 'Hidráulico',
      }),
    );
  });

  it('rechaza un QR con un nombre de especialidad que no es el real', async () => {
    await sembrarEspecialidades();
    await assertFails(
      setDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrNuevo'), {
        ...ubicacion('qrNuevo', CUENTA_A),
        ID_Especialidad: 'espElectricoA',
        Especialidad_Nombre: 'Otro nombre',
      }),
    );
  });

  it('el admin edita la especialidad de un QR y puede quitarla', async () => {
    await sembrarEspecialidades();
    await assertSucceeds(
      updateDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrConEsp'), { ID_Especialidad: null, Especialidad_Nombre: null }),
    );
  });

  it('el ticket hereda la categoría de la etiqueta', async () => {
    await sembrarEspecialidades();
    await assertSucceeds(
      crearReporte(sinSesion(), 'ticketE1', 'qrConEsp', CUENTA_A, {
        ID_Categoria_Falla: 'espElectricoA',
        Categoria_Nombre: 'Eléctrico',
      }),
    );
  });

  it('rechaza un ticket con una categoría distinta a la de la etiqueta', async () => {
    await sembrarEspecialidades();
    await assertFails(
      crearReporte(sinSesion(), 'ticketE2', 'qrConEsp', CUENTA_A, {
        ID_Categoria_Falla: 'espHidraulicoB',
        Categoria_Nombre: 'Hidráulico',
      }),
    );
  });

  it('rechaza omitir la categoría cuando la etiqueta la tiene', async () => {
    await sembrarEspecialidades();
    await assertFails(crearReporte(sinSesion(), 'ticketE3', 'qrConEsp', CUENTA_A));
  });

  it('rechaza inventar una categoría cuando la etiqueta no tiene especialidad', async () => {
    await sembrarEspecialidades();
    await assertFails(
      crearReporte(sinSesion(), 'ticketE4', 'qrA', CUENTA_A, {
        ID_Categoria_Falla: 'espElectricoA',
        Categoria_Nombre: 'Eléctrico',
      }),
    );
  });

  it('un técnico solo se enlaza a especialidades de su empresa', async () => {
    await sembrarEspecialidades();
    const datos = { nombre: 'Ana', email: 'ana@a.com', rol: 'tecnico', estado: 'Activo', idCuenta: CUENTA_A };
    await assertSucceeds(setDoc(doc(comoSocioA(), 'tecnicos', 't1'), { ...datos, ID_Especialidad: 'espElectricoA' }));
    await assertFails(setDoc(doc(comoSocioA(), 'tecnicos', 't2'), { ...datos, ID_Especialidad: 'espHidraulicoB' }));
    await assertSucceeds(setDoc(doc(comoSocioA(), 'tecnicos', 't3'), { ...datos, ID_Especialidad: null }));
  });

  describe('técnicos con varias especialidades (incluida «General», una especialidad como las demás)', () => {
    const datos = { nombre: 'Ana', email: 'ana@a.com', rol: 'tecnico', estado: 'Activo', idCuenta: CUENTA_A };

    beforeEach(async () => {
      await sembrarEspecialidades();
      await entorno.withSecurityRulesDisabled(async (contexto) => {
        await setDoc(doc(contexto.firestore(), 'matriz_especialidades', 'espGeneralA'), { nombre: 'General', idCuenta: CUENTA_A });
      });
    });

    it('un técnico tiene varias especialidades de su empresa y la principal es la primera', async () => {
      await assertSucceeds(setDoc(doc(comoSocioA(), 'tecnicos', 'm1'), {
        ...datos, ID_Especialidades: ['espElectricoA', 'espGeneralA'], ID_Especialidad: 'espElectricoA',
      }));
      await assertSucceeds(setDoc(doc(comoSocioA(), 'tecnicos', 'm2'), {
        ...datos, ID_Especialidades: ['espGeneralA'], ID_Especialidad: 'espGeneralA',
      }));
    });

    it('rechaza una lista con una especialidad de otra empresa o una principal que no es la primera', async () => {
      await assertFails(setDoc(doc(comoSocioA(), 'tecnicos', 'm3'), {
        ...datos, ID_Especialidades: ['espElectricoA', 'espHidraulicoB'], ID_Especialidad: 'espElectricoA',
      }));
      await assertFails(setDoc(doc(comoSocioA(), 'tecnicos', 'm4'), {
        ...datos, ID_Especialidades: ['espElectricoA', 'espGeneralA'], ID_Especialidad: 'espGeneralA',
      }));
      await assertFails(setDoc(doc(comoSocioA(), 'tecnicos', 'm5'), {
        ...datos, ID_Especialidades: ['espElectricoA', 'espGeneralA'], ID_Especialidad: null,
      }));
    });

    it('rechaza una lista que no es lista o que pasa de cinco, y acepta quitar todas', async () => {
      await assertFails(setDoc(doc(comoSocioA(), 'tecnicos', 'm6'), {
        ...datos, ID_Especialidades: 'espElectricoA', ID_Especialidad: 'espElectricoA',
      }));
      await assertFails(setDoc(doc(comoSocioA(), 'tecnicos', 'm7'), {
        ...datos, ID_Especialidades: ['a', 'b', 'c', 'd', 'e', 'f'], ID_Especialidad: 'a',
      }));
      await assertFails(setDoc(doc(comoSocioA(), 'tecnicos', 'm8'), {
        ...datos, ID_Especialidades: [42], ID_Especialidad: 42,
      }));
      await assertSucceeds(setDoc(doc(comoSocioA(), 'tecnicos', 'm9'), { ...datos, ID_Especialidades: [], ID_Especialidad: null }));
    });
  });
});

describe('Configuración de la empresa (cuentas)', () => {
  const LOGO_VALIDO = `data:image/png;base64,${'A'.repeat(400)}`;
  const cuentaA = (db) => doc(db, 'cuentas', CUENTA_A);

  it('un socio guarda nombre, interruptor de etiquetas, logo y SLA', async () => {
    await assertSucceeds(
      updateDoc(cuentaA(comoSocioA()), {
        nombreEmpresa: 'Constructora Andina SAS',
        etiquetaMostrarEmpresa: true,
        etiquetaLogo: LOGO_VALIDO,
        slaBaseHoras: 48,
      }),
    );
  });

  it('el logo se puede quitar (null)', async () => {
    await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { etiquetaLogo: null }));
  });

  it('un técnico no cambia la configuración de la empresa', async () => {
    await assertFails(updateDoc(cuentaA(comoTecnicoA()), { slaBaseHoras: 12 }));
  });

  it('otra empresa no cambia la configuración', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioB()), { slaBaseHoras: 12 }));
  });

  it('rechaza un SLA fuera de las opciones', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { slaBaseHoras: 5 }));
  });

  it('un administrador ajusta los umbrales de la salud de la empresa', async () => {
    await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { saludSinAsignarMin: 120 }));
    await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { saludSinAsignarMin: 30 }));
  });

  it('rechaza umbrales de salud fuera de las opciones', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { saludSinAsignarMin: 45 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { saludSinAsignarMin: '60' }));
  });

  it('el principal ajusta la tolerancia de puntualidad de los servicios en campo (15, 30 o 60 minutos)', async () => {
    await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { toleranciaPuntualidadMin: 30 }));
    await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { toleranciaPuntualidadMin: 60 }));
    await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { toleranciaPuntualidadMin: 15 }));
  });

  it('rechaza una tolerancia de puntualidad fuera de las opciones o con otro tipo', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { toleranciaPuntualidadMin: 10 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { toleranciaPuntualidadMin: 45 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { toleranciaPuntualidadMin: 0 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { toleranciaPuntualidadMin: '30' }));
  });

  it('un técnico y otra empresa no cambian la tolerancia de puntualidad', async () => {
    await assertFails(updateDoc(cuentaA(comoTecnicoA()), { toleranciaPuntualidadMin: 30 }));
    await assertFails(updateDoc(cuentaA(comoSocioB()), { toleranciaPuntualidadMin: 30 }));
  });

  it('el principal ajusta el máximo de tareas abiertas por técnico (4, 6, 8, 10, 15 o 20)', async () => {
    for (const limite of [4, 6, 8, 10, 15, 20]) {
      await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { limiteCargaTecnico: limite }));
    }
  });

  it('rechaza un máximo de tareas fuera de las opciones o con otro tipo', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { limiteCargaTecnico: 0 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { limiteCargaTecnico: 3 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { limiteCargaTecnico: 12 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { limiteCargaTecnico: 100 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { limiteCargaTecnico: '8' }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { limiteCargaTecnico: null }));
  });

  it('un administrador, un técnico y otra empresa no cambian el máximo de tareas abiertas', async () => {
    await assertFails(updateDoc(cuentaA(comoAdminA()), { limiteCargaTecnico: 10 }));
    await assertFails(updateDoc(cuentaA(comoTecnicoA()), { limiteCargaTecnico: 10 }));
    await assertFails(updateDoc(cuentaA(comoSocioB()), { limiteCargaTecnico: 10 }));
  });

  it('el principal descarta y restablece el paso opcional de la sede base en la puesta en marcha', async () => {
    await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { pasosOmitidos: ['sedeBase'] }));
    await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { pasosOmitidos: [] }));
  });

  it('rechaza pasos descartados con claves desconocidas, que no son una lista o que son demasiados', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { pasosOmitidos: ['otroPaso'] }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { pasosOmitidos: ['sedeBase', 'otroPaso'] }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { pasosOmitidos: 'sedeBase' }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { pasosOmitidos: [7] }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { pasosOmitidos: ['sedeBase', 'sedeBase', 'sedeBase', 'sedeBase', 'sedeBase'] }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { pasosOmitidos: null }));
  });

  it('un administrador, un técnico y otra empresa no descartan pasos de la puesta en marcha', async () => {
    await assertFails(updateDoc(cuentaA(comoAdminA()), { pasosOmitidos: ['sedeBase'] }));
    await assertFails(updateDoc(cuentaA(comoTecnicoA()), { pasosOmitidos: ['sedeBase'] }));
    await assertFails(updateDoc(cuentaA(comoSocioB()), { pasosOmitidos: ['sedeBase'] }));
  });

  it('la tolerancia de la comparación semanal está retirada: ya no se puede escribir', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { saludToleranciaPct: 25 }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { saludToleranciaPct: 50 }));
  });

  it('un técnico y otra empresa no cambian los umbrales de salud', async () => {
    await assertFails(updateDoc(cuentaA(comoTecnicoA()), { saludSinAsignarMin: 120 }));
    await assertFails(updateDoc(cuentaA(comoSocioB()), { saludSinAsignarMin: 60 }));
  });

  it('rechaza un logo que no es una imagen en data URL', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { etiquetaLogo: 'https://sitio.com/logo.png' }));
    await assertFails(updateDoc(cuentaA(comoSocioA()), { etiquetaLogo: 'data:text/html;base64,AAAA' }));
  });

  it('rechaza un logo de más de 60000 caracteres', async () => {
    await assertFails(
      updateDoc(cuentaA(comoSocioA()), { etiquetaLogo: `data:image/png;base64,${'A'.repeat(60000)}` }),
    );
  });

  it('rechaza un interruptor que no es booleano', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { etiquetaMostrarEmpresa: 'si' }));
  });

  it('rechaza campos que no son de configuración', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { plan: 'enterprise' }));
  });

  it('el fundador de la cuenta no se puede reasignar', async () => {
    await assertFails(updateDoc(cuentaA(comoSocioA()), { uidFundador: 'socioB' }));
  });
});

describe('Dos niveles de administración (Administrador principal y Administrador)', () => {
  // «Administrador principal» = rol 'socio' (código histórico); «Administrador» = rol 'administrador'.
  const cuentaA = (db) => doc(db, 'cuentas', CUENTA_A);

  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'usuarios', 'adminA2'), { idCuenta: CUENTA_A, rol: 'administrador', nombre: 'Otra admin' });
      await setDoc(doc(db, 'usuarios', 'empleadoA'), { idCuenta: CUENTA_A, rol: 'empleado', nombre: 'Pablo' });
      await setDoc(doc(db, 'tecnicos', 'tecX'), { idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo' });
      await setDoc(doc(db, 'tecnicos', 'admX'), { idCuenta: CUENTA_A, nombre: 'Admin X', rol: 'administrador', estado: 'Activo' });
      await setDoc(doc(db, 'tecnicos', 'socioX'), { idCuenta: CUENTA_A, nombre: 'Socio X', rol: 'socio', estado: 'Activo' });
    });
  });

  describe('configuración de la empresa', () => {
    it('el principal cambia la configuración', async () => {
      await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { slaBaseHoras: 12, autoAsignacion: false }));
    });

    it('un administrador NO cambia la configuración de la empresa', async () => {
      await assertFails(updateDoc(cuentaA(comoAdminA()), { slaBaseHoras: 12 }));
      await assertFails(updateDoc(cuentaA(comoAdminA()), { nombreEmpresa: 'Otro nombre' }));
      await assertFails(updateDoc(cuentaA(comoAdminA()), { autoAsignacion: false }));
      await assertFails(updateDoc(cuentaA(comoAdminA()), { saludSinAsignarMin: 120 }));
      await assertFails(updateDoc(cuentaA(comoAdminA()), { toleranciaPuntualidadMin: 30 }));
    });

    it('un administrador sí avanza la numeración, de uno en uno', async () => {
      await assertSucceeds(updateDoc(cuentaA(comoAdminA()), { 'contadores.TK': 1 }));
      await assertFails(updateDoc(cuentaA(comoAdminA()), { 'contadores.TK': 5 }));
    });

    it('un administrador no mezcla la numeración con la configuración', async () => {
      await assertFails(updateDoc(cuentaA(comoAdminA()), { 'contadores.TK': 1, slaBaseHoras: 12 }));
    });

    it('un técnico y otra empresa no tocan los contadores', async () => {
      await assertFails(updateDoc(cuentaA(comoTecnicoA()), { 'contadores.TK': 1 }));
      await assertFails(updateDoc(cuentaA(comoSocioB()), { 'contadores.TK': 1 }));
    });
  });

  describe('cuentas de acceso (usuarios)', () => {
    const nuevoUsuario = (db, id, rol) => setDoc(doc(db, 'usuarios', id), { idCuenta: CUENTA_A, rol, nombre: 'Nuevo' });

    it('un administrador da de alta técnicos y empleados', async () => {
      await assertSucceeds(nuevoUsuario(comoAdminA(), 'nuevoTec', 'tecnico'));
      await assertSucceeds(nuevoUsuario(comoAdminA(), 'nuevoEmp', 'empleado'));
    });

    it('un administrador NO da de alta administradores ni principales', async () => {
      await assertFails(nuevoUsuario(comoAdminA(), 'nuevoAdm', 'administrador'));
      await assertFails(nuevoUsuario(comoAdminA(), 'nuevoSoc', 'socio'));
    });

    it('el principal nombra administradores, pero no crea otro principal', async () => {
      await assertSucceeds(nuevoUsuario(comoSocioA(), 'nuevoAdm', 'administrador'));
      await assertFails(nuevoUsuario(comoSocioA(), 'nuevoSoc', 'socio'));
    });

    it('un técnico no da de alta a nadie', async () => {
      await assertFails(nuevoUsuario(comoTecnicoA(), 'x', 'empleado'));
    });

    it('un administrador edita a un empleado, pero no puede ascenderlo', async () => {
      await assertSucceeds(updateDoc(doc(comoAdminA(), 'usuarios', 'empleadoA'), { nombre: 'Pablo R.' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'usuarios', 'empleadoA'), { rol: 'administrador' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'usuarios', 'empleadoA'), { rol: 'socio' }));
    });

    it('un administrador NO edita a otro administrador ni al principal', async () => {
      await assertFails(updateDoc(doc(comoAdminA(), 'usuarios', 'adminA2'), { nombre: 'X' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'usuarios', 'socioA'), { nombre: 'X' }));
    });

    it('el principal edita a un administrador sin cambiar su rol', async () => {
      await assertSucceeds(updateDoc(doc(comoSocioA(), 'usuarios', 'adminA2'), { nombre: 'Otra Admin' }));
      await assertFails(updateDoc(doc(comoSocioA(), 'usuarios', 'adminA2'), { rol: 'tecnico' }));
      await assertFails(updateDoc(doc(comoSocioA(), 'usuarios', 'adminA2'), { rol: 'socio' }));
    });

    it('nadie cambia su propio rol (ni el principal se degrada a sí mismo)', async () => {
      await assertFails(updateDoc(doc(comoSocioA(), 'usuarios', 'socioA'), { rol: 'administrador' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'usuarios', 'adminA'), { rol: 'socio' }));
    });

    it('cada quien sigue pudiendo editar su propio nombre', async () => {
      await assertSucceeds(updateDoc(doc(comoAdminA(), 'usuarios', 'adminA'), { nombre: 'Admin A' }));
      await assertSucceeds(updateDoc(doc(comoSocioA(), 'usuarios', 'socioA'), { nombre: 'Principal A' }));
    });
  });

  describe('preferencias de la persona y lista de cuentas (usuarios)', () => {
    it('cada persona guarda su interruptor «Animaciones» y su última visita en su propio perfil', async () => {
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'usuarios', 'tecnicoA'), { animaciones: false }));
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'usuarios', 'tecnicoA'), { ultimaVisita: 1795235109715 }));
      await assertSucceeds(updateDoc(doc(comoSocioA(), 'usuarios', 'socioA'), { animaciones: true, ultimaVisita: 1795235109715 }));
    });

    it('rechaza valores que no son del tipo esperado', async () => {
      await assertFails(updateDoc(doc(comoTecnicoA(), 'usuarios', 'tecnicoA'), { animaciones: 'no' }));
      await assertFails(updateDoc(doc(comoTecnicoA(), 'usuarios', 'tecnicoA'), { ultimaVisita: 'ayer' }));
      await assertFails(updateDoc(doc(comoTecnicoA(), 'usuarios', 'tecnicoA'), { ultimaVisita: 1795235109715.5 }));
    });

    it('un técnico no cambia las preferencias de otra persona', async () => {
      await assertFails(updateDoc(doc(comoTecnicoA(), 'usuarios', 'adminA'), { animaciones: false }));
    });

    it('un administrador lista las cuentas de su empresa, pero solo con el filtro de su empresa', async () => {
      await assertSucceeds(getDocs(query(collection(comoAdminA(), 'usuarios'), where('idCuenta', '==', CUENTA_A))));
      await assertSucceeds(getDocs(query(collection(comoSocioA(), 'usuarios'), where('idCuenta', '==', CUENTA_A))));
      await assertFails(getDocs(collection(comoAdminA(), 'usuarios')));
      await assertFails(getDocs(query(collection(comoAdminA(), 'usuarios'), where('idCuenta', '==', CUENTA_B))));
    });

    it('técnicos, empleados y personas sin sesión no listan las cuentas', async () => {
      await assertFails(getDocs(query(collection(comoTecnicoA(), 'usuarios'), where('idCuenta', '==', CUENTA_A))));
      await assertFails(getDocs(query(collection(sinSesion(), 'usuarios'), where('idCuenta', '==', CUENTA_A))));
    });
  });

  describe('equipo (colección tecnicos)', () => {
    const alta = (db, id, rol) => setDoc(doc(db, 'tecnicos', id), { idCuenta: CUENTA_A, nombre: 'Nuevo', rol, estado: 'Activo' });
    const numerar = (db, id, contador, numero) => {
      const lote = writeBatch(db);
      lote.update(cuentaA(db), { 'contadores.SOC': contador });
      lote.update(doc(db, 'tecnicos', id), { Numero: numero });
      return lote.commit();
    };

    it('un administrador registra técnicos y empleados', async () => {
      await assertSucceeds(alta(comoAdminA(), 'n1', 'tecnico'));
      await assertSucceeds(alta(comoAdminA(), 'n2', 'empleado'));
    });

    it('un administrador NO registra administradores ni principales', async () => {
      await assertFails(alta(comoAdminA(), 'n3', 'administrador'));
      await assertFails(alta(comoAdminA(), 'n4', 'socio'));
    });

    it('el principal registra administradores, pero no otro principal', async () => {
      await assertSucceeds(alta(comoSocioA(), 'n5', 'administrador'));
      await assertFails(alta(comoSocioA(), 'n6', 'socio'));
    });

    it('un administrador edita técnicos, pero no puede ascenderlos', async () => {
      await assertSucceeds(updateDoc(doc(comoAdminA(), 'tecnicos', 'tecX'), { nombre: 'Ana María' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'tecnicos', 'tecX'), { rol: 'administrador' }));
    });

    describe('sede base del técnico (opcional, texto de hasta 40 caracteres)', () => {
      const altaConSede = (db, id, sedeBase) =>
        setDoc(doc(db, 'tecnicos', id), { idCuenta: CUENTA_A, nombre: 'Nuevo', rol: 'tecnico', estado: 'Activo', sedeBase });

      it('el alta acepta una sede base, una vacía o ninguna', async () => {
        await assertSucceeds(altaConSede(comoAdminA(), 'sb1', 'Sede Norte'));
        await assertSucceeds(altaConSede(comoAdminA(), 'sb2', ''));
        await assertSucceeds(alta(comoAdminA(), 'sb3', 'tecnico'));
        await assertSucceeds(altaConSede(comoAdminA(), 'sb4', 'S'.repeat(40)));
      });

      it('el alta rechaza una sede base de más de 40 caracteres o que no es texto', async () => {
        await assertFails(altaConSede(comoAdminA(), 'sb5', 'S'.repeat(41)));
        await assertFails(altaConSede(comoAdminA(), 'sb6', 7));
        await assertFails(altaConSede(comoAdminA(), 'sb7', null));
        await assertFails(altaConSede(comoAdminA(), 'sb8', ['Sede Norte']));
      });

      it('un administrador pone, cambia y quita la sede base de un técnico', async () => {
        await assertSucceeds(updateDoc(doc(comoAdminA(), 'tecnicos', 'tecX'), { sedeBase: 'Sede Norte' }));
        await assertSucceeds(updateDoc(doc(comoAdminA(), 'tecnicos', 'tecX'), { sedeBase: 'Sede Sur' }));
        await assertSucceeds(updateDoc(doc(comoAdminA(), 'tecnicos', 'tecX'), { sedeBase: '' }));
      });

      it('la edición rechaza una sede base inválida', async () => {
        await assertFails(updateDoc(doc(comoAdminA(), 'tecnicos', 'tecX'), { sedeBase: 'S'.repeat(41) }));
        await assertFails(updateDoc(doc(comoAdminA(), 'tecnicos', 'tecX'), { sedeBase: 12 }));
        await assertFails(updateDoc(doc(comoAdminA(), 'tecnicos', 'tecX'), { sedeBase: null }));
      });

      it('un técnico no cambia su propia sede base ni la de otra empresa', async () => {
        await assertFails(updateDoc(doc(comoTecnicoA(), 'tecnicos', 'tecX'), { sedeBase: 'Sede Norte' }));
        await assertFails(updateDoc(doc(comoSocioB(), 'tecnicos', 'tecX'), { sedeBase: 'Sede Norte' }));
      });
    });

    it('un administrador NO edita cuentas administrativas', async () => {
      await assertFails(updateDoc(doc(comoAdminA(), 'tecnicos', 'admX'), { nombre: 'Y' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'tecnicos', 'socioX'), { nombre: 'Y' }));
    });

    it('el principal edita cuentas administrativas sin cambiar su rol', async () => {
      await assertSucceeds(updateDoc(doc(comoSocioA(), 'tecnicos', 'admX'), { nombre: 'Admin X.' }));
      await assertFails(updateDoc(doc(comoSocioA(), 'tecnicos', 'admX'), { rol: 'tecnico' }));
      await assertFails(updateDoc(doc(comoSocioA(), 'tecnicos', 'admX'), { rol: 'socio' }));
    });

    it('solo el principal retira administradores; un administrador sí retira técnicos', async () => {
      await assertFails(deleteDoc(doc(comoAdminA(), 'tecnicos', 'admX')));
      await assertFails(deleteDoc(doc(comoAdminA(), 'tecnicos', 'socioX')));
      await assertSucceeds(deleteDoc(doc(comoAdminA(), 'tecnicos', 'tecX')));
      await assertSucceeds(deleteDoc(doc(comoSocioA(), 'tecnicos', 'admX')));
      await assertSucceeds(deleteDoc(doc(comoSocioA(), 'tecnicos', 'socioX')));
    });

    it('un técnico no registra ni retira a nadie', async () => {
      await assertFails(alta(comoTecnicoA(), 'n7', 'tecnico'));
      await assertFails(deleteDoc(doc(comoTecnicoA(), 'tecnicos', 'tecX')));
    });

    it('los dos niveles de administración comparten el contador SOC y se numeran sin saltos', async () => {
      await assertSucceeds(numerar(comoAdminA(), 'admX', 1, 1));
      await assertSucceeds(numerar(comoAdminA(), 'socioX', 2, 2));
      await assertFails(numerar(comoAdminA(), 'tecX', 3, 3)); // un técnico usa TEC, no SOC
    });
  });
});

describe('Numeración consecutiva por empresa (TK-000123, QR-0001)', () => {
  const sembrarTickets = () =>
    entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'tickets', 'tkA1'), { ...reporte('tkA1', 'qrA', CUENTA_A), Creado_En: Timestamp.now() });
      await setDoc(doc(db, 'tickets', 'tkA2'), { ...reporte('tkA2', 'qrA', CUENTA_A), Creado_En: Timestamp.now() });
    });

  // Lo que hace el panel: avanzar el contador y numerar el documento en un solo lote atómico.
  const numerar = (db, coleccion, id, clave, contador, numero) => {
    const lote = writeBatch(db);
    lote.update(doc(db, 'cuentas', CUENTA_A), { [`contadores.${clave}`]: contador });
    lote.update(doc(db, coleccion, id), { Numero: numero });
    return lote.commit();
  };

  it('el admin numera un ticket avanzando el contador en uno', async () => {
    await sembrarTickets();
    await assertSucceeds(numerar(comoSocioA(), 'tickets', 'tkA1', 'TK', 1, 1));
    await assertSucceeds(numerar(comoSocioA(), 'tickets', 'tkA2', 'TK', 2, 2));
  });

  it('rechaza un número que no coincide con el contador', async () => {
    await sembrarTickets();
    await assertFails(numerar(comoSocioA(), 'tickets', 'tkA1', 'TK', 1, 5));
  });

  it('rechaza saltar el contador', async () => {
    await sembrarTickets();
    await assertFails(numerar(comoSocioA(), 'tickets', 'tkA1', 'TK', 3, 3));
  });

  it('rechaza repetir un número sin avanzar el contador', async () => {
    await sembrarTickets();
    await numerar(comoSocioA(), 'tickets', 'tkA1', 'TK', 1, 1);
    await assertFails(
      updateDoc(doc(comoSocioA(), 'tickets', 'tkA2'), { Numero: 1 }),
    );
  });

  it('un ticket ya numerado no se renumera', async () => {
    await sembrarTickets();
    await numerar(comoSocioA(), 'tickets', 'tkA1', 'TK', 1, 1);
    await assertFails(numerar(comoSocioA(), 'tickets', 'tkA1', 'TK', 2, 2));
  });

  it('el contador no retrocede', async () => {
    await sembrarTickets();
    await numerar(comoSocioA(), 'tickets', 'tkA1', 'TK', 1, 1);
    await assertFails(updateDoc(doc(comoSocioA(), 'cuentas', CUENTA_A), { 'contadores.TK': 0 }));
  });

  it('un técnico no numera tickets ni mueve el contador', async () => {
    await sembrarTickets();
    await assertFails(numerar(comoTecnicoA(), 'tickets', 'tkA1', 'TK', 1, 1));
  });

  it('el reporte público no puede traer su propio número', async () => {
    await assertFails(crearReporte(sinSesion(), 'tkPublico', 'qrA', CUENTA_A, { Numero: 1 }));
  });

  it('numerar el ticket no permite tocar otros campos a la vez', async () => {
    await sembrarTickets();
    const db = comoSocioA();
    const lote = writeBatch(db);
    lote.update(doc(db, 'cuentas', CUENTA_A), { 'contadores.TK': 1 });
    lote.update(doc(db, 'tickets', 'tkA1'), { Numero: 1, Impacto: 'Bajo' });
    await assertFails(lote.commit());
  });

  it('una etiqueta nueva se crea ya numerada', async () => {
    const db = comoSocioA();
    const lote = writeBatch(db);
    lote.update(doc(db, 'cuentas', CUENTA_A), { 'contadores.QR': 1 });
    lote.set(doc(db, 'Ubicaciones_QR', 'qrNum'), { ...ubicacion('qrNum', CUENTA_A), Numero: 1 });
    await assertSucceeds(lote.commit());
  });

  it('rechaza una etiqueta nueva con un número que no es el del contador', async () => {
    const db = comoSocioA();
    const lote = writeBatch(db);
    lote.update(doc(db, 'cuentas', CUENTA_A), { 'contadores.QR': 1 });
    lote.set(doc(db, 'Ubicaciones_QR', 'qrNum'), { ...ubicacion('qrNum', CUENTA_A), Numero: 7 });
    await assertFails(lote.commit());
  });

  it('una etiqueta anterior a la numeración recibe su número una sola vez', async () => {
    await assertSucceeds(numerar(comoSocioA(), 'Ubicaciones_QR', 'qrA', 'QR', 1, 1));
    await assertFails(numerar(comoSocioA(), 'Ubicaciones_QR', 'qrA', 'QR', 2, 2));
  });

  it('corregir los datos de una etiqueta no cambia su número', async () => {
    await numerar(comoSocioA(), 'Ubicaciones_QR', 'qrA', 'QR', 1, 1);
    await assertFails(
      setDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrA'), { ...ubicacion('qrA', CUENTA_A), Numero: 9 }),
    );
    await assertSucceeds(
      setDoc(doc(comoSocioA(), 'Ubicaciones_QR', 'qrA'), { ...ubicacion('qrA', CUENTA_A), Zona: 'Bodega', Numero: 1 }),
    );
  });
});

describe('RN-201 · asignación automática (admin) y origen de la asignación', () => {
  const asignacion = (idTecnico, nombre, origen) => ({
    ID_Tecnico: idTecnico,
    Tecnico_Nombre: nombre,
    Asignado_En: serverTimestamp(),
    Asignado_Por: 'socioA',
    Origen_Asignacion: origen,
  });

  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'matriz_especialidades', 'espElec'), { nombre: 'Eléctrico', idCuenta: CUENTA_A });
      await setDoc(doc(db, 'matriz_especialidades', 'espHidr'), { nombre: 'Hidráulico', idCuenta: CUENTA_A });
      await setDoc(doc(db, 'tecnicos', 'tecElec'), { idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo', ID_Especialidad: 'espElec' });
      await setDoc(doc(db, 'tecnicos', 'tecElecInactivo'), { idCuenta: CUENTA_A, nombre: 'Luis', rol: 'tecnico', estado: 'Inactivo', ID_Especialidad: 'espElec' });
      await setDoc(doc(db, 'tecnicos', 'tecHidr'), { idCuenta: CUENTA_A, nombre: 'Marta', rol: 'tecnico', estado: 'Activo', ID_Especialidad: 'espHidr' });
      await setDoc(doc(db, 'tecnicos', 'tecSinEsp'), { idCuenta: CUENTA_A, nombre: 'Sin', rol: 'tecnico', estado: 'Activo' });
      await setDoc(doc(db, 'matriz_especialidades', 'espGen'), { nombre: 'General', idCuenta: CUENTA_A });
      await setDoc(doc(db, 'tecnicos', 'tecGenElec'), { idCuenta: CUENTA_A, nombre: 'Rosa', rol: 'tecnico', estado: 'Activo', ID_Especialidades: ['espGen', 'espElec'], ID_Especialidad: 'espGen' });
      await setDoc(doc(db, 'tecnicos', 'tecGenHidr'), { idCuenta: CUENTA_A, nombre: 'Omar', rol: 'tecnico', estado: 'Activo', ID_Especialidades: ['espGen', 'espHidr'], ID_Especialidad: 'espGen' });
      await setDoc(doc(db, 'tecnicos', 'socioX'), { idCuenta: CUENTA_A, nombre: 'Socio', rol: 'socio', estado: 'Activo', ID_Especialidad: 'espElec' });
      await setDoc(doc(db, 'tecnicos', 'tecB'), { idCuenta: CUENTA_B, nombre: 'B', rol: 'tecnico', estado: 'Activo', ID_Especialidad: 'espElec' });
      await setDoc(doc(db, 'tickets', 'tkElec'), {
        ...reporte('tkElec', 'qrA', CUENTA_A, { ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Eléctrico' }),
        Creado_En: Timestamp.now(),
      });
      await setDoc(doc(db, 'tickets', 'tkSinCat'), { ...reporte('tkSinCat', 'qrA', CUENTA_A), Creado_En: Timestamp.now() });
    });
  });

  const ticket = (db, id) => doc(db, 'tickets', id);

  it('asigna automáticamente a un técnico activo de la especialidad de la falla', async () => {
    await assertSucceeds(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecElec', 'Ana', 'AUTO')));
  });

  it('rechaza AUTO a un técnico inactivo', async () => {
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecElecInactivo', 'Luis', 'AUTO')));
  });

  it('rechaza AUTO a un técnico de otra especialidad', async () => {
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecHidr', 'Marta', 'AUTO')));
  });

  it('asigna AUTO a un técnico que tiene la especialidad de la falla entre varias (aunque no sea la principal)', async () => {
    await assertSucceeds(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecGenElec', 'Rosa', 'AUTO')));
  });

  it('rechaza AUTO a un técnico con varias especialidades si ninguna es la de la falla', async () => {
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecGenHidr', 'Omar', 'AUTO')));
  });

  it('rechaza AUTO a un técnico sin especialidad enlazada', async () => {
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecSinEsp', 'Sin', 'AUTO')));
  });

  it('rechaza AUTO a alguien que no es técnico', async () => {
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('socioX', 'Socio', 'AUTO')));
  });

  it('rechaza AUTO a un técnico de otra empresa', async () => {
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecB', 'B', 'AUTO')));
  });

  it('rechaza AUTO en un ticket sin categoría', async () => {
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkSinCat'), asignacion('tecElec', 'Ana', 'AUTO')));
  });

  it('AUTO no reasigna un ticket que ya tiene técnico', async () => {
    await updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecHidr', 'Marta', 'MANUAL'));
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecElec', 'Ana', 'AUTO')));
  });

  it('toda asignación de técnico declara su origen', async () => {
    const sinOrigen = asignacion('tecElec', 'Ana', 'AUTO');
    delete sinOrigen.Origen_Asignacion;
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), sinOrigen));
    await assertFails(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecElec', 'Ana', 'OTRO')));
  });

  it('la asignación manual sigue permitida a cualquier técnico de la empresa', async () => {
    await assertSucceeds(updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecHidr', 'Marta', 'MANUAL')));
  });

  it('un ticket asignado automáticamente se puede cancelar después', async () => {
    await updateDoc(ticket(comoSocioA(), 'tkElec'), asignacion('tecElec', 'Ana', 'AUTO'));
    await assertSucceeds(
      updateDoc(ticket(comoSocioA(), 'tkElec'), {
        Estado: 'Cancelado',
        Justificacion_Cancelacion: 'Reporte duplicado por error',
        Cancelado_En: serverTimestamp(),
        Cancelado_Por: 'socioA',
      }),
    );
  });

  it('un técnico no se auto-asigna tickets', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkElec'), asignacion('tecElec', 'Ana', 'AUTO')));
  });
});

describe('Interruptor de auto-asignación (cuentas)', () => {
  it('el socio activa o desactiva la auto-asignación', async () => {
    await assertSucceeds(updateDoc(doc(comoSocioA(), 'cuentas', CUENTA_A), { autoAsignacion: false }));
    await assertSucceeds(updateDoc(doc(comoSocioA(), 'cuentas', CUENTA_A), { autoAsignacion: true }));
  });

  it('rechaza un valor que no es booleano', async () => {
    await assertFails(updateDoc(doc(comoSocioA(), 'cuentas', CUENTA_A), { autoAsignacion: 'si' }));
  });
});

describe('Numeración consecutiva del equipo y las especialidades (TEC, EMP, SOC, ESP)', () => {
  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'tecnicos', 'tec1'), { idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo' });
      await setDoc(doc(db, 'tecnicos', 'tec2'), { idCuenta: CUENTA_A, nombre: 'Luis', estado: 'Activo' }); // anterior, sin rol
      await setDoc(doc(db, 'tecnicos', 'emp1'), { idCuenta: CUENTA_A, nombre: 'Pablo', rol: 'empleado', estado: 'Activo' });
      await setDoc(doc(db, 'matriz_especialidades', 'esp1'), { idCuenta: CUENTA_A, nombre: 'Eléctrico' });
    });
  });

  const numerar = (coleccion, id, clave, contador, numero, db = comoSocioA()) => {
    const lote = writeBatch(db);
    lote.update(doc(db, 'cuentas', CUENTA_A), { [`contadores.${clave}`]: contador });
    lote.update(doc(db, coleccion, id), { Numero: numero });
    return lote.commit();
  };

  it('numera a un técnico con el contador TEC', async () => {
    await assertSucceeds(numerar('tecnicos', 'tec1', 'TEC', 1, 1));
  });

  it('un técnico anterior sin rol se numera como técnico', async () => {
    await assertSucceeds(numerar('tecnicos', 'tec2', 'TEC', 1, 1));
  });

  it('cada rol usa su propio contador', async () => {
    await assertSucceeds(numerar('tecnicos', 'emp1', 'EMP', 1, 1));
    await assertFails(numerar('tecnicos', 'tec1', 'EMP', 2, 2));
  });

  it('numera una especialidad con el contador ESP', async () => {
    await assertSucceeds(numerar('matriz_especialidades', 'esp1', 'ESP', 1, 1));
  });

  it('rechaza un número que no es el siguiente del contador', async () => {
    await assertFails(numerar('tecnicos', 'tec1', 'TEC', 1, 4));
    await assertFails(numerar('matriz_especialidades', 'esp1', 'ESP', 1, 3));
  });

  it('no renumera un registro que ya tiene número', async () => {
    await numerar('tecnicos', 'tec1', 'TEC', 1, 1);
    await assertFails(numerar('tecnicos', 'tec1', 'TEC', 2, 2));
  });

  it('un técnico (sin permisos de administración) no numera', async () => {
    await assertFails(numerar('tecnicos', 'tec1', 'TEC', 1, 1, comoTecnicoA()));
  });

  it('una edición normal no puede cambiar el número', async () => {
    await numerar('tecnicos', 'tec1', 'TEC', 1, 1);
    await assertFails(updateDoc(doc(comoSocioA(), 'tecnicos', 'tec1'), { Numero: 9 }));
    await assertSucceeds(updateDoc(doc(comoSocioA(), 'tecnicos', 'tec1'), { nombre: 'Ana María' }));
  });

  it('una alta nueva no puede traer su propio número', async () => {
    await assertFails(setDoc(doc(comoSocioA(), 'tecnicos', 'tecNuevo'), { idCuenta: CUENTA_A, nombre: 'Nuevo', rol: 'tecnico', Numero: 1 }));
    await assertFails(setDoc(doc(comoSocioA(), 'matriz_especialidades', 'espNueva'), { idCuenta: CUENTA_A, nombre: 'HVAC', Numero: 1 }));
  });

  it('el contador solo acepta las claves conocidas', async () => {
    await assertFails(updateDoc(doc(comoSocioA(), 'cuentas', CUENTA_A), { 'contadores.XYZ': 1 }));
  });
});

describe('Nuevo Reporte manual (Origen MANUAL)', () => {
  it('un operador de la empresa registra un reporte MANUAL', async () => {
    await assertSucceeds(crearReporte(comoTecnicoA(), 'tkManual1', 'qrA', CUENTA_A, { Origen: 'MANUAL' }));
  });

  it('un socio de la empresa registra un reporte MANUAL', async () => {
    await assertSucceeds(crearReporte(comoSocioA(), 'tkManual2', 'qrA', CUENTA_A, { Origen: 'MANUAL' }));
  });

  it('sin sesión no se puede declarar el origen MANUAL', async () => {
    await assertFails(crearReporte(sinSesion(), 'tkManual3', 'qrA', CUENTA_A, { Origen: 'MANUAL' }));
  });

  it('un operador no crea reportes MANUAL en otra empresa', async () => {
    await assertFails(crearReporte(comoSocioB(), 'tkManual4', 'qrA', CUENTA_A, { Origen: 'MANUAL' }));
  });

  it('un origen desconocido sigue rechazado', async () => {
    await assertFails(crearReporte(comoSocioA(), 'tkManual5', 'qrA', CUENTA_A, { Origen: 'OTRO' }));
  });

  it('RN-101: el cerrojo bloquea un segundo reporte MANUAL del mismo activo', async () => {
    await assertSucceeds(crearReporte(comoSocioA(), 'tkManual6', 'qrA', CUENTA_A, { Origen: 'MANUAL' }));
    await assertFails(crearReporte(comoTecnicoA(), 'tkManual7', 'qrA', CUENTA_A, { Origen: 'MANUAL' }));
  });
});

describe('Auditoría de asignaciones y reasignaciones (auditoria_tickets)', () => {
  const marca = () => serverTimestamp();
  const asigna = (idTecnico, nombre) => ({
    ID_Tecnico: idTecnico,
    Tecnico_Nombre: nombre,
    Asignado_En: marca(),
    Asignado_Por: 'socioA',
    Origen_Asignacion: 'MANUAL',
  });
  // Los campos en `undefined` se omiten (el SDK no los acepta): así un caso quita un campo.
  const auditoria = (extra = {}) => Object.fromEntries(Object.entries({
    idCuenta: CUENTA_A,
    ID_Ticket: 'tkAud',
    Tipo: 'REASIGNACION',
    Actor_UID: 'socioA',
    Actor_Nombre: 'Socio A',
    Origen: 'MANUAL',
    Tecnico_Anterior_ID: 'tecA1',
    Tecnico_Anterior_Nombre: 'Ana',
    Tecnico_Nuevo_ID: 'tecA2',
    Tecnico_Nuevo_Nombre: 'Luis',
    Motivo: 'La técnica original está de vacaciones',
    Creado_En: marca(),
    ...extra,
  }).filter(([, valor]) => valor !== undefined));
  const reasignar = (db, { ticketExtra = {}, auditoriaExtra = {}, idAuditoria = 'tkAud_1', sinAuditoria = false } = {}) => {
    const lote = writeBatch(db);
    lote.update(doc(db, 'tickets', 'tkAud'), { ...asigna('tecA2', 'Luis'), Num_Reasignaciones: 1, ...ticketExtra });
    if (!sinAuditoria) lote.set(doc(db, 'auditoria_tickets', idAuditoria), auditoria(auditoriaExtra));
    return lote.commit();
  };

  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'tecnicos', 'tecA1'), { idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo' });
      await setDoc(doc(db, 'tecnicos', 'tecA2'), { idCuenta: CUENTA_A, nombre: 'Luis', rol: 'tecnico', estado: 'Activo' });
      await setDoc(doc(db, 'tickets', 'tkAud'), {
        ...reporte('tkAud', 'qrA', CUENTA_A),
        Creado_En: Timestamp.now(),
        ID_Tecnico: 'tecA1',
        Tecnico_Nombre: 'Ana',
        Origen_Asignacion: 'MANUAL',
      });
      await setDoc(doc(db, 'tickets_activos', 'qrA'), { ID_QR: 'qrA', ID_Ticket: 'tkAud', idCuenta: CUENTA_A, Creado_En: Timestamp.now() });
    });
  });

  it('una reasignación con motivo, contador y registro en el mismo lote es válida', async () => {
    await assertSucceeds(reasignar(comoSocioA()));
  });

  it('reasignar sin registro de auditoría se rechaza', async () => {
    await assertFails(reasignar(comoSocioA(), { sinAuditoria: true }));
  });

  it('reasignar sin avanzar el contador se rechaza', async () => {
    await assertFails(reasignar(comoSocioA(), { ticketExtra: { Num_Reasignaciones: 5 } }));
  });

  it('el registro de reasignación exige un motivo de al menos 10 caracteres', async () => {
    await assertFails(reasignar(comoSocioA(), { auditoriaExtra: { Motivo: 'corto' } }));
  });

  it('el registro no puede declarar un técnico distinto del que quedó en el ticket', async () => {
    await assertFails(reasignar(comoSocioA(), { auditoriaExtra: { Tecnico_Nuevo_ID: 'tecA1' } }));
  });

  it('el identificador del registro debe corresponder al número de reasignación', async () => {
    await assertFails(reasignar(comoSocioA(), { idAuditoria: 'otroId' }));
  });

  it('quitar el técnico asignado también es una reasignación auditada', async () => {
    const db = comoSocioA();
    const lote = writeBatch(db);
    lote.update(doc(db, 'tickets', 'tkAud'), {
      ID_Tecnico: null, Tecnico_Nombre: null, Asignado_En: marca(), Asignado_Por: 'socioA', Origen_Asignacion: 'MANUAL', Num_Reasignaciones: 1,
    });
    lote.set(doc(db, 'auditoria_tickets', 'tkAud_1'), auditoria({ Tecnico_Nuevo_ID: null, Tecnico_Nuevo_Nombre: null }));
    await assertSucceeds(lote.commit());
  });

  it('el contador de reasignaciones no se toca fuera de una reasignación', async () => {
    await assertFails(updateDoc(doc(comoSocioA(), 'tickets', 'tkAud'), { Num_Reasignaciones: 1 }));
  });

  it('una primera asignación puede registrarse como ASIGNACION sin contador', async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      await updateDoc(doc(contexto.firestore(), 'tickets', 'tkAud'), { ID_Tecnico: null, Tecnico_Nombre: null });
    });
    const db = comoSocioA();
    const lote = writeBatch(db);
    lote.update(doc(db, 'tickets', 'tkAud'), asigna('tecA2', 'Luis'));
    lote.set(doc(db, 'auditoria_tickets', 'idLibre'), auditoria({ Tipo: 'ASIGNACION', Motivo: undefined, Tecnico_Anterior_ID: undefined, Tecnico_Anterior_Nombre: undefined }));
    await assertSucceeds(lote.commit());
  });

  it('una cancelación se registra con su motivo', async () => {
    const db = comoSocioA();
    const lote = writeBatch(db);
    lote.update(doc(db, 'tickets', 'tkAud'), {
      Estado: 'Cancelado', Justificacion_Cancelacion: 'Reporte duplicado por el área vecina', Cancelado_En: marca(), Cancelado_Por: 'socioA',
    });
    lote.delete(doc(db, 'tickets_activos', 'qrA'));
    lote.set(doc(db, 'auditoria_tickets', 'cancelacion1'), auditoria({
      Tipo: 'CANCELACION', Motivo: 'Reporte duplicado por el área vecina', Tecnico_Nuevo_ID: undefined, Tecnico_Nuevo_Nombre: undefined,
    }));
    await assertSucceeds(lote.commit());
  });

  it('un registro de auditoría de otra empresa o sobre un ticket ajeno se rechaza', async () => {
    const db = comoSocioB();
    await assertFails(setDoc(doc(db, 'auditoria_tickets', 'ajeno1'), auditoria({ idCuenta: CUENTA_B, Tipo: 'ASIGNACION', Motivo: undefined })));
  });

  it('un técnico no escribe ni lee la auditoría', async () => {
    await assertSucceeds(reasignar(comoSocioA()));
    await assertFails(setDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'x1'), auditoria({ Actor_UID: 'tecnicoA', Tipo: 'ASIGNACION', Motivo: undefined })));
    await assertFails(getDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'tkAud_1')));
  });

  it('la auditoría es inmutable: no se edita ni se borra', async () => {
    await assertSucceeds(reasignar(comoSocioA()));
    await assertFails(updateDoc(doc(comoSocioA(), 'auditoria_tickets', 'tkAud_1'), { Motivo: 'Motivo alterado luego' }));
    await assertFails(deleteDoc(doc(comoSocioA(), 'auditoria_tickets', 'tkAud_1')));
  });

  it('el administrador lee la auditoría de su empresa y no la de otra', async () => {
    await assertSucceeds(reasignar(comoSocioA()));
    await assertSucceeds(getDocs(query(collection(comoSocioA(), 'auditoria_tickets'), where('idCuenta', '==', CUENTA_A), where('ID_Ticket', '==', 'tkAud'))));
    await assertFails(getDocs(query(collection(comoSocioB(), 'auditoria_tickets'), where('idCuenta', '==', CUENTA_A))));
  });
});

describe('RN-302 y RN-401 · el técnico inicia su tarea (Módulo 3)', () => {
  const comoEmpleadoA = () => entorno.authenticatedContext('empleadoA').firestore();
  const comoOtroTecnicoA = () => entorno.authenticatedContext('otroTecA').firestore();

  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'usuarios', 'empleadoA'), { idCuenta: CUENTA_A, rol: 'empleado' });
      await setDoc(doc(db, 'usuarios', 'otroTecA'), { idCuenta: CUENTA_A, rol: 'tecnico' });
      await setDoc(doc(db, 'matriz_especialidades', 'espElec'), { nombre: 'Eléctrico', idCuenta: CUENTA_A });
      await setDoc(doc(db, 'matriz_especialidades', 'espHidr'), { nombre: 'Hidráulico', idCuenta: CUENTA_A });
      await setDoc(doc(db, 'tecnicos', 'tecAna'), { idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo', ID_Especialidad: 'espElec', uidAuth: 'tecnicoA' });
      await setDoc(doc(db, 'tecnicos', 'tecLuis'), { idCuenta: CUENTA_A, nombre: 'Luis', rol: 'tecnico', estado: 'Activo', ID_Especialidad: 'espHidr', uidAuth: 'otroTecA' });
      const base = (id, extra = {}) => setDoc(doc(db, 'tickets', id), { ...reporte(id, 'qrA', CUENTA_A, extra), Creado_En: Timestamp.now() });
      await base('tkElec', { ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Eléctrico' });
      await base('tkHidr', { ID_Categoria_Falla: 'espHidr', Categoria_Nombre: 'Hidráulico' });
      await base('tkSinCat');
      await base('tkAsignadaAna', { ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Eléctrico', ID_Tecnico: 'tecAna', Tecnico_Nombre: 'Ana', Origen_Asignacion: 'MANUAL' });
      await base('tkDeLuis', { ID_Categoria_Falla: 'espHidr', Categoria_Nombre: 'Hidráulico', ID_Tecnico: 'tecLuis', Tecnico_Nombre: 'Luis', Origen_Asignacion: 'MANUAL' });
      await base('tkEnCurso', { ID_Categoria_Falla: 'espElec', Estado: 'En Progreso', ID_Tecnico: 'tecAna', Tecnico_Nombre: 'Ana', Origen_Asignacion: 'MANUAL' });
    });
  });

  const inicio = (extra = {}) => ({ Estado: 'En Progreso', Iniciado_En: serverTimestamp(), Iniciado_Por: 'tecnicoA', ...extra });
  const toma = (extra = {}) => ({
    ID_Tecnico: 'tecAna', Tecnico_Nombre: 'Ana', Asignado_En: serverTimestamp(), Asignado_Por: 'tecnicoA', Origen_Asignacion: 'TECNICO', ...extra,
  });
  const firma = (extra = {}) => ({ Asuncion_Riesgo_SST: true, Firma_SST_En: serverTimestamp(), ...extra });
  const ticket = (db, id) => doc(db, 'tickets', id);

  it('toma de la Bandeja Abierta e inicia una tarea de su especialidad sin firma', async () => {
    await assertSucceeds(updateDoc(ticket(comoTecnicoA(), 'tkElec'), { ...inicio(), ...toma() }));
  });

  it('inicia una tarea que ya tiene asignada a él', async () => {
    await assertSucceeds(updateDoc(ticket(comoTecnicoA(), 'tkAsignadaAna'), inicio()));
  });

  it('RN-302: fuera de su especialidad no inicia sin la firma SST', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkHidr'), { ...inicio(), ...toma() }));
  });

  it('RN-302: fuera de su especialidad inicia si firma el descargo', async () => {
    await assertSucceeds(updateDoc(ticket(comoTecnicoA(), 'tkHidr'), { ...inicio(), ...toma(), ...firma() }));
  });

  it('RN-302: una tarea de cualquiera de sus especialidades se inicia sin firma', async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      await setDoc(doc(contexto.firestore(), 'tecnicos', 'tecAna'), {
        idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo', uidAuth: 'tecnicoA',
        ID_Especialidades: ['espHidr', 'espElec'], ID_Especialidad: 'espHidr',
      });
    });
    await assertSucceeds(updateDoc(ticket(comoTecnicoA(), 'tkElec'), { ...inicio(), ...toma() }));
    await assertSucceeds(updateDoc(ticket(comoTecnicoA(), 'tkHidr'), { ...inicio(), ...toma() }));
  });

  it('RN-302: con varias especialidades, lo que no está entre ellas sigue exigiendo la firma', async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      await setDoc(doc(contexto.firestore(), 'tecnicos', 'tecAna'), {
        idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo', uidAuth: 'tecnicoA',
        ID_Especialidades: ['espHidr'], ID_Especialidad: 'espHidr',
      });
    });
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkElec'), { ...inicio(), ...toma() }));
    await assertSucceeds(updateDoc(ticket(comoTecnicoA(), 'tkElec'), { ...inicio(), ...toma(), ...firma() }));
  });

  it('RN-302: la firma en falso no vale', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkHidr'), { ...inicio(), ...toma(), ...firma({ Asuncion_Riesgo_SST: false }) }));
  });

  it('RN-302: la firma exige la hora del servidor', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkHidr'), { ...inicio(), ...toma(), Asuncion_Riesgo_SST: true }));
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkHidr'), { ...inicio(), ...toma(), ...firma({ Firma_SST_En: Timestamp.now() }) }));
  });

  it('RN-302: un ticket sin categoría también exige la firma', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkSinCat'), { ...inicio(), ...toma() }));
    await assertSucceeds(updateDoc(ticket(comoTecnicoA(), 'tkSinCat'), { ...inicio(), ...toma(), ...firma() }));
  });

  it('RN-302: no se puede firmar sin necesidad (sello falso en tarea de su especialidad)', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkElec'), { ...inicio(), ...toma(), ...firma() }));
  });

  it('RN-401: Iniciado_En no puede ser la hora del dispositivo', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkAsignadaAna'), inicio({ Iniciado_En: Timestamp.now() })));
  });

  it('no se puede iniciar a nombre de otro usuario', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkAsignadaAna'), inicio({ Iniciado_Por: 'otroTecA' })));
  });

  it('no se le quita la tarea a otro técnico ni se inicia la ajena', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkDeLuis'), { ...inicio(), ...toma() }));
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkDeLuis'), inicio()));
  });

  it('la toma declara el origen TECNICO y no otro', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkElec'), { ...inicio(), ...toma({ Origen_Asignacion: 'AUTO' }) }));
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkElec'), { ...inicio(), ...toma({ Origen_Asignacion: 'MANUAL' }) }));
  });

  it('no se hace pasar por otro técnico en la toma', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkElec'), { ...inicio(), ...toma({ ID_Tecnico: 'tecLuis', Tecnico_Nombre: 'Luis' }) }));
  });

  it('un técnico inactivo no inicia tareas', async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      await updateDoc(doc(contexto.firestore(), 'tecnicos', 'tecAna'), { estado: 'Inactivo' });
    });
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkAsignadaAna'), inicio()));
  });

  it('no inicia un ticket que ya no está Abierto ni toca otros campos', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkEnCurso'), inicio()));
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkAsignadaAna'), inicio({ Impacto: 'Bajo' })));
  });

  it('el técnico no cancela ni cierra tickets', async () => {
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkAsignadaAna'), { Estado: 'Cancelado' }));
    await assertFails(updateDoc(ticket(comoTecnicoA(), 'tkAsignadaAna'), { Estado: 'Cerrado' }));
  });

  it('un empleado, otra empresa o sin sesión no inician tareas', async () => {
    await assertFails(updateDoc(ticket(comoEmpleadoA(), 'tkAsignadaAna'), inicio({ Iniciado_Por: 'empleadoA' })));
    await assertFails(updateDoc(ticket(comoSocioB(), 'tkAsignadaAna'), inicio({ Iniciado_Por: 'socioB' })));
    await assertFails(updateDoc(ticket(sinSesion(), 'tkAsignadaAna'), inicio()));
  });

  it('otro técnico de la empresa no inicia la tarea de Ana', async () => {
    await assertFails(updateDoc(ticket(comoOtroTecnicoA(), 'tkAsignadaAna'), inicio({ Iniciado_Por: 'otroTecA' })));
  });
});

describe('Pausas y bloqueos con justificación (Módulo 3)', () => {
  const comoEmpleadoA = () => entorno.authenticatedContext('empleadoA').firestore();
  const comoOtroTecnicoA = () => entorno.authenticatedContext('otroTecA').firestore();

  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'usuarios', 'empleadoA'), { idCuenta: CUENTA_A, rol: 'empleado' });
      await setDoc(doc(db, 'usuarios', 'otroTecA'), { idCuenta: CUENTA_A, rol: 'tecnico' });
      await setDoc(doc(db, 'tecnicos', 'tecAna'), { idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo', uidAuth: 'tecnicoA' });
      await setDoc(doc(db, 'tecnicos', 'tecLuis'), { idCuenta: CUENTA_A, nombre: 'Luis', rol: 'tecnico', estado: 'Activo', uidAuth: 'otroTecA' });
      const base = (id, extra = {}) => setDoc(doc(db, 'tickets', id), {
        ...reporte(id, 'qrA', CUENTA_A, { ID_Tecnico: 'tecAna', Tecnico_Nombre: 'Ana', Origen_Asignacion: 'MANUAL', ...extra }),
        Creado_En: Timestamp.now(),
      });
      const enCurso = { Estado: 'En Progreso', Iniciado_En: Timestamp.now(), Iniciado_Por: 'tecnicoA' };
      await base('tkCurso', enCurso);
      await base('tkAbierta');
      await base('tkDeLuis', { ...enCurso, ID_Tecnico: 'tecLuis', Tecnico_Nombre: 'Luis', Iniciado_Por: 'otroTecA' });
      await base('tkPausada', {
        ...enCurso, Suspension_Tipo: 'PAUSA', Suspension_Motivo: 'DESCANSO', Suspension_Desde: Timestamp.now(), Suspension_Por: 'tecnicoA', Num_Eventos: 1,
      });
      await base('tkBloqueada', {
        ...enCurso, Suspension_Tipo: 'BLOQUEO', Suspension_Motivo: 'FALTA_REPUESTO', Suspension_Detalle: 'Falta la válvula de 1/2 pulgada',
        Suspension_Desde: DESDE_BLOQUEO, Suspension_Por: 'tecnicoA', Num_Eventos: 1,
      });
      // Bloqueo que NO detiene el SLA (condición insegura) y bloqueo de tercero con una parada anterior ya guardada (RD-110).
      await base('tkBloqueadaInsegura', {
        ...enCurso, Suspension_Tipo: 'BLOQUEO', Suspension_Motivo: 'CONDICION_INSEGURA', Suspension_Detalle: 'Cableado expuesto en el cuarto técnico',
        Suspension_Desde: DESDE_BLOQUEO, Suspension_Por: 'tecnicoA', Num_Eventos: 1,
      });
      await base('tkBloqueadaOtraVez', {
        ...enCurso, Suspension_Tipo: 'BLOQUEO', Suspension_Motivo: 'ESPERA_TERCERO', Suspension_Detalle: 'El proveedor confirmó visita para mañana',
        Suspension_Desde: DESDE_BLOQUEO, Suspension_Por: 'tecnicoA', Num_Eventos: 3,
        SLA_Paradas: { p2: { Desde: Timestamp.fromMillis(1699990000000), Hasta: Timestamp.fromMillis(1699995000000) } },
      });
    });
  });

  // Hora que el servidor selló al bloquear (fija en las pruebas para poder repetirla en la parada, RD-110).
  const DESDE_BLOQUEO = Timestamp.fromMillis(1700000000000);
  // Lo que la aplicación añade al reanudar un bloqueo que detenía el SLA: `SLA_Paradas.p{n}` con inicio y fin.
  const parada = (n, { desde = DESDE_BLOQUEO, hasta = serverTimestamp(), extra = {} } = {}) => ({
    [`SLA_Paradas.p${n}`]: { Desde: desde, Hasta: hasta, ...extra },
  });

  // Lote atómico: cambio del ticket + registro inmutable en la bitácora (como lo hace la aplicación).
  const suspender = (db, id, {
    tipo = 'PAUSA', motivo = 'DESCANSO', detalle, n = 1, actor = 'tecnicoA', ticket = {}, evento = {}, sinEvento = false,
  } = {}) => {
    const lote = writeBatch(db);
    lote.update(doc(db, 'tickets', id), {
      Suspension_Tipo: tipo,
      Suspension_Motivo: motivo,
      ...(detalle ? { Suspension_Detalle: detalle } : {}),
      Suspension_Desde: serverTimestamp(),
      Suspension_Por: actor,
      Num_Eventos: n,
      ...ticket,
    });
    if (!sinEvento) {
      lote.set(doc(db, 'auditoria_tickets', `${id}_e${n}`), {
        idCuenta: CUENTA_A, ID_Ticket: id, Tipo: tipo, Actor_UID: actor, Actor_Nombre: 'Ana', Motivo_Codigo: motivo,
        ...(detalle ? { Detalle: detalle } : {}), Creado_En: serverTimestamp(), ...evento,
      });
    }
    return lote.commit();
  };

  const reanudar = (db, id, { motivo, n = 2, actor = 'tecnicoA', ticket = {}, evento = {}, sinEvento = false } = {}) => {
    const lote = writeBatch(db);
    lote.update(doc(db, 'tickets', id), {
      Suspension_Tipo: deleteField(),
      Suspension_Motivo: deleteField(),
      Suspension_Detalle: deleteField(),
      Suspension_Desde: deleteField(),
      Suspension_Por: deleteField(),
      Num_Eventos: n,
      ...ticket,
    });
    if (!sinEvento) {
      lote.set(doc(db, 'auditoria_tickets', `${id}_e${n}`), {
        idCuenta: CUENTA_A, ID_Ticket: id, Tipo: 'REANUDACION', Actor_UID: actor, Actor_Nombre: 'Ana', Motivo_Codigo: motivo,
        Creado_En: serverTimestamp(), ...evento,
      });
    }
    return lote.commit();
  };

  const DETALLE = 'Falta el repuesto y el proveedor no entrega hoy';

  it('pausa con un motivo de la lista, sin detalle', async () => {
    await assertSucceeds(suspender(comoTecnicoA(), 'tkCurso'));
  });

  it('pausa con detalle opcional', async () => {
    await assertSucceeds(suspender(comoTecnicoA(), 'tkCurso', { motivo: 'CAMBIO_TURNO', detalle: 'Entrega de turno' }));
  });

  it('pausa por «Otro» exige detalle de 10 a 300 caracteres', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { motivo: 'OTRO' }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { motivo: 'OTRO', detalle: 'corto' }));
    await assertSucceeds(suspender(comoTecnicoA(), 'tkCurso', { motivo: 'OTRO', detalle: 'Debo atender un tema personal' }));
  });

  it('bloqueo exige detalle válido', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { tipo: 'BLOQUEO', motivo: 'FALTA_REPUESTO' }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { tipo: 'BLOQUEO', motivo: 'FALTA_REPUESTO', detalle: 'no hay' }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { tipo: 'BLOQUEO', motivo: 'FALTA_REPUESTO', detalle: 'x'.repeat(301) }));
    await assertSucceeds(suspender(comoTecnicoA(), 'tkCurso', { tipo: 'BLOQUEO', motivo: 'FALTA_REPUESTO', detalle: DETALLE }));
  });

  it('el motivo debe ser de la lista del tipo elegido', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { motivo: 'FALTA_REPUESTO', detalle: DETALLE }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { tipo: 'BLOQUEO', motivo: 'DESCANSO', detalle: DETALLE }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { motivo: 'ME_DIO_PEREZA' }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { tipo: 'CANCELADO', motivo: 'OTRO', detalle: DETALLE }));
  });

  it('RN-401: la hora de la suspensión es la del servidor', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { ticket: { Suspension_Desde: Timestamp.now() } }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { evento: { Creado_En: Timestamp.now() } }));
  });

  it('no se suspende a nombre de otro usuario', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { ticket: { Suspension_Por: 'otroTecA' } }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { evento: { Actor_UID: 'otroTecA' } }));
  });

  it('no hay suspensión sin su registro en la bitácora, ni registro distinto de lo ocurrido', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { sinEvento: true }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { evento: { Tipo: 'BLOQUEO' } }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { evento: { Motivo_Codigo: 'CAMBIO_TURNO' } }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { detalle: 'Almuerzo del turno', evento: { Detalle: 'otro texto distinto' } }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { evento: { ID_Ticket: 'tkAbierta' } }));
  });

  it('el contador de eventos avanza exactamente uno y el registro lo sigue', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { n: 2 }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { ticket: { Num_Eventos: 5 } }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { evento: { Actor_Nombre: 'x'.repeat(81) } }));
  });

  it('una tarea ya suspendida no se vuelve a suspender: primero se reanuda', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkPausada', { tipo: 'BLOQUEO', motivo: 'FALTA_REPUESTO', detalle: DETALLE, n: 2 }));
    await assertFails(suspender(comoTecnicoA(), 'tkBloqueada', { n: 2 }));
  });

  it('solo se suspende una tarea «En Progreso»', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkAbierta'));
  });

  it('reanuda una pausa o un bloqueo y queda su registro', async () => {
    await assertSucceeds(reanudar(comoTecnicoA(), 'tkPausada', { motivo: 'DESCANSO' }));
    await assertSucceeds(reanudar(comoTecnicoA(), 'tkBloqueada', { motivo: 'FALTA_REPUESTO', ticket: parada(2) }));
    await assertSucceeds(reanudar(comoTecnicoA(), 'tkBloqueadaInsegura', { motivo: 'CONDICION_INSEGURA' }));
  });

  // RD-110: un bloqueo de tercero detiene el reloj del SLA y la reanudación guarda la parada con horas del servidor.
  it('reanudar un bloqueo que detiene el SLA exige guardar la parada', async () => {
    await assertFails(reanudar(comoTecnicoA(), 'tkBloqueada', { motivo: 'FALTA_REPUESTO' }));
    await assertSucceeds(reanudar(comoTecnicoA(), 'tkBloqueada', { motivo: 'FALTA_REPUESTO', ticket: parada(2) }));
  });

  it('la parada trae el inicio que selló el servidor al bloquear y el fin del servidor', async () => {
    await assertFails(reanudar(comoTecnicoA(), 'tkBloqueada', { motivo: 'FALTA_REPUESTO', ticket: parada(2, { desde: Timestamp.fromMillis(1700000100000) }) }));
    await assertFails(reanudar(comoTecnicoA(), 'tkBloqueada', { motivo: 'FALTA_REPUESTO', ticket: parada(2, { hasta: Timestamp.now() }) }));
    await assertFails(reanudar(comoTecnicoA(), 'tkBloqueada', { motivo: 'FALTA_REPUESTO', ticket: parada(2, { extra: { Nota: 'x' } }) }));
    await assertFails(reanudar(comoTecnicoA(), 'tkBloqueada', { motivo: 'FALTA_REPUESTO', ticket: parada(5) }));
  });

  it('una pausa o un bloqueo que no detiene el SLA no guardan parada', async () => {
    await assertFails(reanudar(comoTecnicoA(), 'tkPausada', { motivo: 'DESCANSO', ticket: parada(2) }));
    await assertFails(reanudar(comoTecnicoA(), 'tkBloqueadaInsegura', { motivo: 'CONDICION_INSEGURA', ticket: parada(2) }));
  });

  it('las paradas anteriores no se tocan al guardar una nueva', async () => {
    await assertSucceeds(reanudar(comoTecnicoA(), 'tkBloqueadaOtraVez', { motivo: 'ESPERA_TERCERO', n: 4, ticket: parada(4) }));
    await assertFails(reanudar(comoTecnicoA(), 'tkBloqueadaOtraVez', {
      motivo: 'ESPERA_TERCERO', n: 4, ticket: { ...parada(4), 'SLA_Paradas.p2.Hasta': Timestamp.fromMillis(1699999000000) },
    }));
  });

  it('suspender una tarea no puede escribir paradas del SLA', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', {
      tipo: 'BLOQUEO', motivo: 'ESPERA_TERCERO', detalle: DETALLE, ticket: { 'SLA_Paradas.p1': { Desde: Timestamp.now(), Hasta: Timestamp.now() } },
    }));
  });

  it('la reanudación exige su registro, con el motivo que se levanta', async () => {
    await assertFails(reanudar(comoTecnicoA(), 'tkPausada', { motivo: 'DESCANSO', sinEvento: true }));
    await assertFails(reanudar(comoTecnicoA(), 'tkPausada', { motivo: 'CAMBIO_TURNO' }));
    await assertFails(reanudar(comoTecnicoA(), 'tkPausada', { motivo: 'DESCANSO', n: 3 }));
    await assertFails(reanudar(comoTecnicoA(), 'tkPausada', { motivo: 'DESCANSO', evento: { Detalle: 'nada que declarar' } }));
  });

  it('reanudar no deja la tarea a medias ni cambia otros campos', async () => {
    await assertFails(reanudar(comoTecnicoA(), 'tkPausada', { motivo: 'DESCANSO', ticket: { Suspension_Tipo: 'PAUSA' } }));
    await assertFails(reanudar(comoTecnicoA(), 'tkPausada', { motivo: 'DESCANSO', ticket: { Impacto: 'Bajo' } }));
    await assertFails(reanudar(comoTecnicoA(), 'tkCurso', { motivo: 'DESCANSO', n: 1 }));
  });

  it('no se tocan otros campos junto con la suspensión', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { ticket: { Impacto: 'Bajo' } }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { ticket: { Estado: 'Cerrado' } }));
    await assertFails(suspender(comoTecnicoA(), 'tkCurso', { ticket: { ID_Tecnico: 'tecLuis' } }));
  });

  it('otro técnico de la empresa no suspende ni reanuda la tarea de Ana', async () => {
    await assertFails(suspender(comoOtroTecnicoA(), 'tkCurso', { actor: 'otroTecA' }));
    await assertFails(reanudar(comoOtroTecnicoA(), 'tkPausada', { motivo: 'DESCANSO', actor: 'otroTecA' }));
  });

  it('Ana tampoco toca la tarea de Luis', async () => {
    await assertFails(suspender(comoTecnicoA(), 'tkDeLuis'));
  });

  it('un administrador, un empleado, otra empresa o sin sesión no suspenden', async () => {
    await assertFails(suspender(comoSocioA(), 'tkCurso', { actor: 'socioA' }));
    await assertFails(reanudar(comoSocioA(), 'tkPausada', { motivo: 'DESCANSO', actor: 'socioA' }));
    await assertFails(suspender(comoEmpleadoA(), 'tkCurso', { actor: 'empleadoA' }));
    await assertFails(suspender(comoSocioB(), 'tkCurso', { actor: 'socioB' }));
    await assertFails(suspender(sinSesion(), 'tkCurso'));
  });

  it('un técnico inactivo no suspende', async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      await updateDoc(doc(contexto.firestore(), 'tecnicos', 'tecAna'), { estado: 'Inactivo' });
    });
    await assertFails(suspender(comoTecnicoA(), 'tkCurso'));
  });

  it('un registro de ejecución no existe por sí solo (ni siquiera una reanudación inventada)', async () => {
    const db = comoTecnicoA();
    await assertFails(setDoc(doc(db, 'auditoria_tickets', 'tkCurso_e1'), {
      idCuenta: CUENTA_A, ID_Ticket: 'tkCurso', Tipo: 'PAUSA', Actor_UID: 'tecnicoA', Motivo_Codigo: 'DESCANSO', Creado_En: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(db, 'auditoria_tickets', 'tkCurso_e1'), {
      idCuenta: CUENTA_A, ID_Ticket: 'tkCurso', Tipo: 'REANUDACION', Actor_UID: 'tecnicoA', Motivo_Codigo: 'DESCANSO', Creado_En: serverTimestamp(),
    }));
  });

  it('el técnico no registra asignaciones ni cancelaciones, y un administrador no forja eventos de ejecución', async () => {
    await assertFails(setDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'x1'), {
      idCuenta: CUENTA_A, ID_Ticket: 'tkCurso', Tipo: 'CANCELACION', Actor_UID: 'tecnicoA', Motivo: 'No quiero esta tarea', Creado_En: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(comoSocioA(), 'auditoria_tickets', 'tkCurso_e1'), {
      idCuenta: CUENTA_A, ID_Ticket: 'tkCurso', Tipo: 'PAUSA', Actor_UID: 'socioA', Motivo_Codigo: 'DESCANSO', Creado_En: serverTimestamp(),
    }));
  });

  it('la bitácora es inmutable y solo la leen los administradores', async () => {
    await assertSucceeds(suspender(comoTecnicoA(), 'tkCurso'));
    await assertSucceeds(getDoc(doc(comoSocioA(), 'auditoria_tickets', 'tkCurso_e1')));
    await assertFails(getDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'tkCurso_e1')));
    await assertFails(updateDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'tkCurso_e1'), { Motivo_Codigo: 'OTRO' }));
    await assertFails(deleteDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'tkCurso_e1')));
    await assertFails(deleteDoc(doc(comoSocioA(), 'auditoria_tickets', 'tkCurso_e1')));
  });

  it('ciclo completo: pausa, reanuda y luego bloquea (eventos 1, 2 y 3)', async () => {
    const db = comoTecnicoA();
    await assertSucceeds(suspender(db, 'tkCurso', { n: 1 }));
    await assertSucceeds(reanudar(db, 'tkCurso', { motivo: 'DESCANSO', n: 2 }));
    await assertSucceeds(suspender(db, 'tkCurso', { tipo: 'BLOQUEO', motivo: 'ESPERA_TERCERO', detalle: DETALLE, n: 3 }));
  });

  it('el administrador de la empresa sigue sin poder editar tickets «En Progreso» a mano', async () => {
    await assertFails(updateDoc(doc(comoSocioA(), 'tickets', 'tkBloqueada'), { ID_Tecnico: null }));
  });
});

describe('Reportes sin etiqueta (ubicación manual) e impacto decidido por la administración', () => {
  const comoEmpleadoA = () => entorno.authenticatedContext('empleadoA').firestore();
  const UBICACION = { Sede: 'Sede Norte', Piso: 'Piso 2', Zona: 'Pasillo central' };

  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'usuarios', 'empleadoA'), { idCuenta: CUENTA_A, rol: 'empleado' });
      await setDoc(doc(db, 'matriz_especialidades', 'espElectricoA'), { nombre: 'Eléctrico', idCuenta: CUENTA_A });
      await setDoc(doc(db, 'matriz_especialidades', 'espHidraulicoB'), { nombre: 'Hidráulico', idCuenta: CUENTA_B });
      const base = (id, extra = {}) => setDoc(doc(db, 'tickets', id), {
        ...reporte(id, 'qrA', CUENTA_A, extra),
        Creado_En: Timestamp.now(),
      });
      await base('tkMedio');
      await base('tkEnCurso', { Estado: 'En Progreso', ID_Tecnico: 'tecX', Iniciado_En: Timestamp.now(), Iniciado_Por: 'tecnicoA' });
      await base('tkCerrado', { Estado: 'Cerrado' });
      await base('tkCancelado', { Estado: 'Cancelado' });
      await setDoc(doc(db, 'tickets', 'tkSinEtiqueta'), {
        ID_Ticket: 'tkSinEtiqueta', Titulo_Autogenerado: 'Pasillo central · Sede Norte', Estado: 'Abierto', Impacto: 'Medio',
        Descripcion: 'Hay una lámpara fundida sobre el pasillo', Origen: 'MANUAL', idCuenta: CUENTA_A,
        Ubicacion_Manual: { ...UBICACION }, Creado_En: Timestamp.now(),
      });
    });
  });

  // Los campos en `undefined` se omiten (el SDK no los acepta): así un caso quita un campo.
  const sinUndefined = (objeto) => Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== undefined));
  const reporteManual = (id, extra = {}) => sinUndefined({
    ID_Ticket: id,
    Titulo_Autogenerado: 'Pasillo central · Sede Norte',
    Estado: 'Abierto',
    Impacto: 'Medio',
    Descripcion: 'Hay una lámpara fundida sobre el pasillo',
    Origen: 'MANUAL',
    idCuenta: CUENTA_A,
    Creado_En: serverTimestamp(),
    Ubicacion_Manual: { ...UBICACION },
    ...extra,
  });
  const crearManual = (db, id, extra) => setDoc(doc(db, 'tickets', id), reporteManual(id, extra));

  describe('ubicación manual', () => {
    it('un empleado, un técnico y un administrador reportan sin etiqueta', async () => {
      await assertSucceeds(crearManual(comoEmpleadoA(), 'tkM1'));
      await assertSucceeds(crearManual(comoTecnicoA(), 'tkM2'));
      await assertSucceeds(crearManual(comoSocioA(), 'tkM3'));
    });

    it('el equipo o referencia es opcional', async () => {
      await assertSucceeds(crearManual(comoEmpleadoA(), 'tkM4', { Ubicacion_Manual: { ...UBICACION, Equipo: 'Lámpara LED 3' } }));
    });

    it('sin sesión, en otra empresa o con origen distinto de MANUAL no se crea', async () => {
      await assertFails(crearManual(sinSesion(), 'tkM5'));
      await assertFails(crearManual(comoSocioB(), 'tkM6'));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM7', { Origen: 'QR_PUBLICO' }));
    });

    it('exige la ubicación y no admite una etiqueta junto con ella', async () => {
      await assertFails(crearManual(comoEmpleadoA(), 'tkM8', { Ubicacion_Manual: undefined }));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM9', { ID_QR: 'qrA' }));
    });

    it('sede, piso y zona son obligatorios, con texto y largo válidos', async () => {
      await assertFails(crearManual(comoEmpleadoA(), 'tkM10', { Ubicacion_Manual: { Sede: 'Sede Norte', Piso: 'Piso 2' } }));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM11', { Ubicacion_Manual: { ...UBICACION, Sede: '' } }));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM12', { Ubicacion_Manual: { ...UBICACION, Sede: 'S'.repeat(41) } }));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM13', { Ubicacion_Manual: { ...UBICACION, Piso: 2 } }));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM14', { Ubicacion_Manual: { ...UBICACION, Extra: 'x' } }));
    });

    it('conserva el esquema cerrado, el estado inicial y el sello de tiempo del servidor', async () => {
      await assertFails(crearManual(comoEmpleadoA(), 'tkM15', { Estado_Oculto: true }));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM16', { Estado: 'Cerrado' }));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM17', { Descripcion: 'corta' }));
      await assertFails(crearManual(comoEmpleadoA(), 'tkM18', { Creado_En: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')) }));
    });

    it('RN-201: la especialidad es opcional y, si se indica, es real y de la empresa', async () => {
      await assertSucceeds(crearManual(comoSocioA(), 'tkM19', { ID_Categoria_Falla: 'espElectricoA', Categoria_Nombre: 'Eléctrico' }));
      await assertFails(crearManual(comoSocioA(), 'tkM20', { ID_Categoria_Falla: 'espHidraulicoB', Categoria_Nombre: 'Hidráulico' }));
      await assertFails(crearManual(comoSocioA(), 'tkM21', { ID_Categoria_Falla: 'espElectricoA', Categoria_Nombre: 'Plomería' }));
      await assertFails(crearManual(comoSocioA(), 'tkM22', { ID_Categoria_Falla: 'espElectricoA' }));
    });

    it('sin etiqueta no hay cerrojo: dos reportes de la misma ubicación son válidos (la interfaz avisa)', async () => {
      await assertSucceeds(crearManual(comoEmpleadoA(), 'tkM23'));
      await assertSucceeds(crearManual(comoTecnicoA(), 'tkM24'));
    });

    it('el administrador cancela un reporte sin etiqueta con justificación (no hay cerrojo que liberar)', async () => {
      await assertSucceeds(updateDoc(doc(comoSocioA(), 'tickets', 'tkSinEtiqueta'), {
        Estado: 'Cancelado',
        Justificacion_Cancelacion: 'Era una lámpara que ya se había reemplazado',
        Cancelado_En: serverTimestamp(),
        Cancelado_Por: 'socioA',
      }));
    });
  });

  describe('el impacto no lo elige quien reporta', () => {
    it('el reporte público nace «Medio»: no puede declarar otro impacto', async () => {
      await assertSucceeds(crearReporte(sinSesion(), 'tkI1', 'qrA', CUENTA_A));
      await assertFails(crearReporte(sinSesion(), 'tkI2', 'qrA', CUENTA_A, { Impacto: 'Crítico' }));
      await assertFails(crearReporte(sinSesion(), 'tkI3', 'qrA', CUENTA_A, { Impacto: 'Bajo' }));
    });

    it('un empleado o un técnico tampoco: su reporte MANUAL (con o sin etiqueta) es «Medio»', async () => {
      await assertFails(crearReporte(comoEmpleadoA(), 'tkI4', 'qrA', CUENTA_A, { Origen: 'MANUAL', Impacto: 'Alto' }));
      await assertFails(crearManual(comoTecnicoA(), 'tkI5', { Impacto: 'Crítico' }));
      await assertSucceeds(crearManual(comoTecnicoA(), 'tkI6', { Impacto: 'Medio' }));
    });

    it('el administrador sí fija el impacto al registrar un reporte MANUAL', async () => {
      await assertSucceeds(crearReporte(comoSocioA(), 'tkI7', 'qrA', CUENTA_A, { Origen: 'MANUAL', Impacto: 'Alto' }));
      await assertSucceeds(crearManual(comoSocioA(), 'tkI8', { Impacto: 'Crítico' }));
      await assertFails(crearManual(comoSocioA(), 'tkI9', { Impacto: 'Urgente' }));
    });
  });

  describe('cambio de impacto por un administrador (con historial)', () => {
    // Lote atómico: cambio del ticket + registro inmutable en la bitácora (como lo hace la aplicación).
    const cambiarImpacto = (db, id, {
      nuevo = 'Crítico', anterior = 'Medio', n = 1, ticket = {}, registro = {}, idRegistro = `${id}_i${n}`, sinRegistro = false,
    } = {}) => {
      const lote = writeBatch(db);
      lote.update(doc(db, 'tickets', id), { Impacto: nuevo, Num_Cambios_Impacto: n, ...ticket });
      if (!sinRegistro) {
        lote.set(doc(db, 'auditoria_tickets', idRegistro), sinUndefined({
          idCuenta: CUENTA_A, ID_Ticket: id, Tipo: 'IMPACTO', Actor_UID: 'socioA', Actor_Nombre: 'Socio A',
          Impacto_Anterior: anterior, Impacto_Nuevo: nuevo, Creado_En: serverTimestamp(), ...registro,
        }));
      }
      return lote.commit();
    };

    it('el administrador sube un ticket abierto a «Crítico» con un solo lote', async () => {
      await assertSucceeds(cambiarImpacto(comoSocioA(), 'tkMedio'));
    });

    it('también puede cambiarlo con la tarea en curso', async () => {
      await assertSucceeds(cambiarImpacto(comoSocioA(), 'tkEnCurso'));
    });

    it('no cambia el impacto de un ticket cerrado o cancelado', async () => {
      await assertFails(cambiarImpacto(comoSocioA(), 'tkCerrado'));
      await assertFails(cambiarImpacto(comoSocioA(), 'tkCancelado'));
    });

    it('un técnico, un empleado, otra empresa o sin sesión no cambian el impacto', async () => {
      await assertFails(cambiarImpacto(comoTecnicoA(), 'tkMedio'));
      await assertFails(cambiarImpacto(comoEmpleadoA(), 'tkMedio'));
      await assertFails(cambiarImpacto(comoSocioB(), 'tkMedio'));
      await assertFails(cambiarImpacto(sinSesion(), 'tkMedio'));
    });

    it('sin su registro en la bitácora, el cambio se rechaza', async () => {
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { sinRegistro: true }));
    });

    it('el registro debe coincidir con lo que realmente cambió', async () => {
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { registro: { Impacto_Anterior: 'Bajo' } }));
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { registro: { Impacto_Nuevo: 'Alto' } }));
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { registro: { Tipo: 'REASIGNACION' } }));
    });

    it('el contador y el id del registro siguen la secuencia (_i1, _i2…)', async () => {
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { n: 2 }));
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { idRegistro: 'tkMedio_i7' }));
      await assertSucceeds(cambiarImpacto(comoSocioA(), 'tkMedio', { n: 1 }));
      await assertSucceeds(cambiarImpacto(comoSocioA(), 'tkMedio', { nuevo: 'Bajo', anterior: 'Crítico', n: 2 }));
    });

    it('el actor del registro es quien hace el cambio y la hora es la del servidor', async () => {
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { registro: { Actor_UID: 'otroUsuario' } }));
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { registro: { Creado_En: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')) } }));
    });

    it('no acepta el mismo impacto, un valor inválido ni otros campos en el mismo cambio', async () => {
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { nuevo: 'Medio' }));
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { nuevo: 'Urgente' }));
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { ticket: { Estado: 'Cerrado' } }));
      await assertFails(cambiarImpacto(comoSocioA(), 'tkMedio', { ticket: { Descripcion: 'Texto reescrito por el administrador' } }));
    });

    it('un administrador no cambia el impacto sin pasar por el contador (cambio suelto)', async () => {
      await assertFails(updateDoc(doc(comoSocioA(), 'tickets', 'tkMedio'), { Impacto: 'Crítico' }));
    });

    it('la bitácora de impacto la leen los administradores y es inmutable', async () => {
      await assertSucceeds(cambiarImpacto(comoSocioA(), 'tkMedio'));
      await assertSucceeds(getDoc(doc(comoSocioA(), 'auditoria_tickets', 'tkMedio_i1')));
      await assertFails(getDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'tkMedio_i1')));
      await assertFails(updateDoc(doc(comoSocioA(), 'auditoria_tickets', 'tkMedio_i1'), { Impacto_Nuevo: 'Bajo' }));
      await assertFails(deleteDoc(doc(comoSocioA(), 'auditoria_tickets', 'tkMedio_i1')));
    });
  });
});

describe('Notificaciones de la empresa (bandeja)', () => {
  const notificacion = (extra = {}) => ({
    tipo: 'alerta',
    titulo: { es: 'Ticket sin técnico disponible', en: 'No technician available' },
    mensaje: { es: 'TCK-001: no hay técnicos activos.', en: 'TCK-001: no active technicians.' },
    leido: false,
    snoozed: false,
    expandido: false,
    timestamp: Date.now(),
    idCuenta: CUENTA_A,
    ...extra,
  });

  const sembrarNotificacion = (id = 'n1', extra) =>
    entorno.withSecurityRulesDisabled((contexto) => setDoc(doc(contexto.firestore(), 'notificaciones', id), notificacion(extra)));

  describe('creación', () => {
    it('el Administrador principal y el Administrador registran una alerta de operación', async () => {
      await assertSucceeds(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion()));
      await assertSucceeds(setDoc(doc(comoAdminA(), 'notificaciones', 'n2'), notificacion()));
    });

    it('el técnico y quien no tiene sesión no crean notificaciones', async () => {
      await assertFails(setDoc(doc(comoTecnicoA(), 'notificaciones', 'n1'), notificacion()));
      await assertFails(setDoc(doc(sinSesion(), 'notificaciones', 'n1'), notificacion()));
    });

    it('no se crea una notificación en otra empresa', async () => {
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ idCuenta: CUENTA_B })));
    });

    it('exige la forma cerrada: sin campos extra ni faltantes', async () => {
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ tiempo: { es: 'Justo ahora', en: 'Just now' } })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ creadoPor: 'otro' })));
      const sinMensaje = notificacion();
      delete sinMensaje.mensaje;
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), sinMensaje));
    });

    it('valida el tipo, el texto bilingüe y sus límites', async () => {
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ tipo: 'spam' })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ titulo: 'Texto plano' })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ titulo: { es: 'Solo español' } })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ titulo: { es: 'x'.repeat(121), en: 'ok' } })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ mensaje: { es: 'x'.repeat(401), en: 'ok' } })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ mensaje: { es: '', en: 'ok' } })));
    });

    it('nace sin leer, sin posponer y con una hora razonable', async () => {
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ leido: true })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ snoozed: true })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ timestamp: Date.parse('2001-01-01T00:00:00Z') })));
      await assertFails(setDoc(doc(comoSocioA(), 'notificaciones', 'n1'), notificacion({ timestamp: 'ayer' })));
    });
  });

  describe('lectura y aislamiento entre empresas', () => {
    it('todos los operadores de la cuenta leen su bandeja', async () => {
      await sembrarNotificacion();
      await assertSucceeds(getDoc(doc(comoTecnicoA(), 'notificaciones', 'n1')));
      await assertSucceeds(getDocs(query(collection(comoTecnicoA(), 'notificaciones'), where('idCuenta', '==', CUENTA_A))));
    });

    it('otra empresa no lee ni lista la bandeja ajena', async () => {
      await sembrarNotificacion();
      await assertFails(getDoc(doc(comoSocioB(), 'notificaciones', 'n1')));
      await assertFails(getDocs(query(collection(comoSocioB(), 'notificaciones'), where('idCuenta', '==', CUENTA_A))));
      await assertFails(getDoc(doc(sinSesion(), 'notificaciones', 'n1')));
    });

    it('un operador puede consultar un identificador que aún no existe (alerta de una sola vez)', async () => {
      const lectura = await assertSucceeds(getDoc(doc(comoSocioA(), 'notificaciones', 'cuentaA_sinTecnico_t9')));
      if (lectura.exists()) throw new Error('no debería existir');
      await assertFails(getDoc(doc(sinSesion(), 'notificaciones', 'cuentaA_sinTecnico_t9')));
    });
  });

  describe('estado de lectura (leída, pospuesta, expandida)', () => {
    it('cualquier operador de la cuenta marca, pospone y expande', async () => {
      await sembrarNotificacion();
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'notificaciones', 'n1'), { leido: true, snoozed: false, expandido: true }));
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'notificaciones', 'n1'), { snoozed: true, leido: false, snoozeUntil: Date.now() + 15000 }));
    });

    it('el despertador reactiva una notificación pospuesta', async () => {
      await sembrarNotificacion('n1', { snoozed: true, snoozeUntil: Date.now() - 1000 });
      await assertSucceeds(updateDoc(doc(comoSocioA(), 'notificaciones', 'n1'), {
        snoozed: false, snoozeUntil: null, leido: false, timestamp: Date.now(),
      }));
    });

    it('nadie reescribe el contenido, el tipo ni la empresa de una notificación', async () => {
      await sembrarNotificacion();
      await assertFails(updateDoc(doc(comoTecnicoA(), 'notificaciones', 'n1'), { titulo: { es: 'Hackeado', en: 'Hacked' } }));
      await assertFails(updateDoc(doc(comoSocioA(), 'notificaciones', 'n1'), { mensaje: { es: 'Otro', en: 'Other' } }));
      await assertFails(updateDoc(doc(comoSocioA(), 'notificaciones', 'n1'), { tipo: 'seguridad' }));
      await assertFails(updateDoc(doc(comoSocioA(), 'notificaciones', 'n1'), { idCuenta: CUENTA_B }));
      await assertFails(updateDoc(doc(comoSocioA(), 'notificaciones', 'n1'), { leido: true, creadoPor: 'x' }));
    });

    it('rechaza tipos de dato inválidos en el estado', async () => {
      await sembrarNotificacion();
      await assertFails(updateDoc(doc(comoTecnicoA(), 'notificaciones', 'n1'), { leido: 'si' }));
      await assertFails(updateDoc(doc(comoTecnicoA(), 'notificaciones', 'n1'), { snoozeUntil: 'mañana' }));
    });

    it('otra empresa no modifica el estado de una notificación ajena', async () => {
      await sembrarNotificacion();
      await assertFails(updateDoc(doc(comoSocioB(), 'notificaciones', 'n1'), { leido: true }));
    });
  });

  describe('baja', () => {
    it('solo la administración de la cuenta elimina notificaciones', async () => {
      await sembrarNotificacion('n1');
      await sembrarNotificacion('n2');
      await assertFails(deleteDoc(doc(comoTecnicoA(), 'notificaciones', 'n1')));
      await assertFails(deleteDoc(doc(comoSocioB(), 'notificaciones', 'n1')));
      await assertSucceeds(deleteDoc(doc(comoAdminA(), 'notificaciones', 'n1')));
      await assertSucceeds(deleteDoc(doc(comoSocioA(), 'notificaciones', 'n2')));
    });
  });
});

describe('RN-301 y RN-401 · el técnico cierra su tarea con evidencia (Paso 3.3)', () => {
  const comoEmpleadoA = () => entorno.authenticatedContext('empleadoA').firestore();
  const comoOtroTecnicoA = () => entorno.authenticatedContext('otroTecA').firestore();

  // Ticket sin etiqueta (no tiene cerrojo RN-101).
  const sinEtiqueta = (id, extra) => {
    const ticket = reporte(id, 'qrA', CUENTA_A, extra);
    delete ticket.ID_QR;
    return ticket;
  };

  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'usuarios', 'empleadoA'), { idCuenta: CUENTA_A, rol: 'empleado' });
      await setDoc(doc(db, 'usuarios', 'otroTecA'), { idCuenta: CUENTA_A, rol: 'tecnico' });
      await setDoc(doc(db, 'tecnicos', 'tecAna'), { idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo', uidAuth: 'tecnicoA' });
      await setDoc(doc(db, 'tecnicos', 'tecLuis'), { idCuenta: CUENTA_A, nombre: 'Luis', rol: 'tecnico', estado: 'Activo', uidAuth: 'otroTecA' });
      const enCurso = { Estado: 'En Progreso', Iniciado_En: Timestamp.now(), Iniciado_Por: 'tecnicoA' };
      const propios = { ID_Tecnico: 'tecAna', Tecnico_Nombre: 'Ana', Origen_Asignacion: 'MANUAL', Creado_En: Timestamp.now() };
      // Con etiqueta: tiene su cerrojo RN-101.
      await setDoc(doc(db, 'tickets', 'tkConQR'), { ...reporte('tkConQR', 'qrA', CUENTA_A, { ...propios, ...enCurso }), Creado_En: Timestamp.now() });
      await setDoc(doc(db, 'tickets_activos', 'qrA'), { ID_QR: 'qrA', ID_Ticket: 'tkConQR', idCuenta: CUENTA_A, Creado_En: Timestamp.now() });
      await setDoc(doc(db, 'tickets', 'tkSinQR'), sinEtiqueta('tkSinQR', { ...propios, ...enCurso }));
      await setDoc(doc(db, 'tickets', 'tkAbierta'), sinEtiqueta('tkAbierta', propios));
      await setDoc(doc(db, 'tickets', 'tkDeLuis'), sinEtiqueta('tkDeLuis', { ...enCurso, ...propios, ID_Tecnico: 'tecLuis', Tecnico_Nombre: 'Luis', Iniciado_Por: 'otroTecA' }));
      await setDoc(doc(db, 'tickets', 'tkPausada'), sinEtiqueta('tkPausada', {
        ...enCurso, ...propios, Suspension_Tipo: 'PAUSA', Suspension_Motivo: 'DESCANSO', Suspension_Desde: Timestamp.now(), Suspension_Por: 'tecnicoA', Num_Eventos: 1,
      }));
      await setDoc(doc(db, 'tickets', 'tkYaCerrada'), sinEtiqueta('tkYaCerrada', {
        ...propios, Estado: 'Cerrado', Cerrado_En: Timestamp.now(), Cerrado_Por: 'tecnicoA', Num_Eventos: 1,
        Evidencia_Foto_Final: { Controlador: 'firestore', Ruta: 'evidencias_tickets/tkYaCerrada', Mime: 'image/jpeg', Bytes: 1200 },
      }));
    });
  });

  const DATOS = 'A'.repeat(1600);

  // Lote atómico del cierre, igual al de la aplicación; cada opción rompe una pieza para probar su frontera.
  const cerrar = (db, id, {
    n = 1, actor = 'tecnicoA', causa, ticket = {}, referencia = {}, sinReferencia = false, evidencia = {}, sinEvidencia = false,
    evento = {}, sinEvento = false, liberarCerrojo = false,
  } = {}) => {
    const lote = writeBatch(db);
    lote.update(doc(db, 'tickets', id), {
      Estado: 'Cerrado',
      Cerrado_En: serverTimestamp(),
      Cerrado_Por: actor,
      ...(sinReferencia ? {} : {
        Evidencia_Foto_Final: { Controlador: 'firestore', Ruta: `evidencias_tickets/${id}`, Mime: 'image/jpeg', Bytes: 1200, Ancho: 640, Alto: 480, ...referencia },
      }),
      ...(causa ? { Causa_Falla: causa } : {}),
      Num_Eventos: n,
      ...ticket,
    });
    if (!sinEvidencia) {
      lote.set(doc(db, 'evidencias_tickets', id), {
        idCuenta: CUENTA_A, ID_Ticket: id, Tipo: 'FINAL', Mime: 'image/jpeg', Datos: DATOS, Bytes: 1200, Ancho: 640, Alto: 480,
        Subido_Por: actor, Subido_En: serverTimestamp(), ...evidencia,
      });
    }
    if (!sinEvento) {
      lote.set(doc(db, 'auditoria_tickets', `${id}_e${n}`), {
        idCuenta: CUENTA_A, ID_Ticket: id, Tipo: 'CIERRE', Actor_UID: actor, Actor_Nombre: 'Ana', Motivo_Codigo: causa ?? 'NO_INDICADA',
        Creado_En: serverTimestamp(), ...evento,
      });
    }
    if (liberarCerrojo) lote.delete(doc(db, 'tickets_activos', 'qrA'));
    return lote.commit();
  };

  it('cierra con foto y causa, deja su registro y libera el cerrojo de la etiqueta', async () => {
    await assertSucceeds(cerrar(comoTecnicoA(), 'tkConQR', { causa: 'DESGASTE_NORMAL', liberarCerrojo: true }));
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      assert.equal((await getDoc(doc(db, 'tickets_activos', 'qrA'))).exists(), false);
      assert.equal((await getDoc(doc(db, 'tickets', 'tkConQR'))).data().Estado, 'Cerrado');
      assert.equal((await getDoc(doc(db, 'auditoria_tickets', 'tkConQR_e1'))).data().Tipo, 'CIERRE');
    });
  });

  it('la causa es opcional: sin ella la bitácora guarda NO_INDICADA', async () => {
    await assertSucceeds(cerrar(comoTecnicoA(), 'tkSinQR'));
  });

  it('un ticket sin etiqueta se cierra sin tocar ningún cerrojo', async () => {
    await assertSucceeds(cerrar(comoTecnicoA(), 'tkSinQR', { causa: 'MAL_USO' }));
  });

  it('con etiqueta, el cierre que deja el cerrojo puesto se rechaza', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkConQR', { liberarCerrojo: false }));
  });

  it('el técnico no puede liberar el cerrojo sin cerrar su ticket', async () => {
    await assertFails(deleteDoc(doc(comoTecnicoA(), 'tickets_activos', 'qrA')));
  });

  it('RN-301: no hay cierre sin evidencia', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { sinReferencia: true }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { sinEvidencia: true }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { referencia: { Ruta: 'evidencias_tickets/otro' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { referencia: { Bytes: 999 } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { referencia: { Mime: 'image/png' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { referencia: { Controlador: 'dropbox' } }));
  });

  it('la evidencia tiene tamaño y tipo acotados', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { referencia: { Bytes: 150001 }, evidencia: { Bytes: 150001, Datos: 'A'.repeat(160000) } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evidencia: { Datos: 'A'.repeat(200001), Bytes: 1200 } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evidencia: { Datos: 'A'.repeat(100) } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { referencia: { Mime: 'image/svg+xml' }, evidencia: { Mime: 'image/svg+xml' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evidencia: { Tipo: 'INICIAL' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evidencia: { Extra: 'x' } }));
  });

  it('la evidencia es de la empresa del técnico y del ticket que se cierra', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evidencia: { idCuenta: CUENTA_B } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evidencia: { ID_Ticket: 'tkAbierta' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evidencia: { Subido_Por: 'otroTecA' } }));
  });

  it('RN-401: las horas del cierre y de la evidencia son las del servidor', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { ticket: { Cerrado_En: Timestamp.now() } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evidencia: { Subido_En: Timestamp.now() } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evento: { Creado_En: Timestamp.now() } }));
  });

  it('la hora declarada por el dispositivo (cierre sin conexión) es informativa y está acotada a ±3 días', async () => {
    await assertSucceeds(cerrar(comoTecnicoA(), 'tkSinQR', { ticket: { Cerrado_Declarado_En: Timestamp.fromMillis(Date.now() - 2 * 3600 * 1000) } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkConQR', { liberarCerrojo: true, ticket: { Cerrado_Declarado_En: Timestamp.fromMillis(Date.now() - 4 * 86400 * 1000) } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkConQR', { liberarCerrojo: true, ticket: { Cerrado_Declarado_En: Timestamp.fromMillis(Date.now() + 4 * 86400 * 1000) } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkConQR', { liberarCerrojo: true, ticket: { Cerrado_Declarado_En: 'ayer' } }));
  });

  it('la causa debe ser de la lista cerrada', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { ticket: { Causa_Falla: 'ME_DIO_PEREZA' }, evento: { Motivo_Codigo: 'ME_DIO_PEREZA' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { ticket: { Causa_Falla: 'NO_INDICADA' }, evento: { Motivo_Codigo: 'NO_INDICADA' } }));
  });

  it('solo cierra el técnico responsable de una tarea en curso', async () => {
    await assertFails(cerrar(comoOtroTecnicoA(), 'tkSinQR', { actor: 'otroTecA' }));
    await assertFails(cerrar(comoTecnicoA(), 'tkDeLuis'));
    await assertFails(cerrar(comoEmpleadoA(), 'tkSinQR', { actor: 'empleadoA' }));
    await assertFails(cerrar(comoAdminA(), 'tkSinQR', { actor: 'adminA' }));
    await assertFails(cerrar(comoSocioA(), 'tkSinQR', { actor: 'socioA' }));
    await assertFails(cerrar(comoSocioB(), 'tkSinQR', { actor: 'socioB' }));
    await assertFails(cerrar(sinSesion(), 'tkSinQR'));
  });

  it('no se cierra una tarea que no está en curso, está suspendida o ya se cerró', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkAbierta'));
    await assertFails(cerrar(comoTecnicoA(), 'tkPausada', { n: 2 }));
    await assertFails(cerrar(comoTecnicoA(), 'tkYaCerrada', { n: 2 }));
  });

  it('el cierre no puede tocar otros campos del ticket', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { ticket: { Impacto: 'Bajo' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { ticket: { ID_Tecnico: 'tecLuis' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { ticket: { Estado: 'Cancelado' } }));
  });

  it('no hay cierre sin su registro en la bitácora, ni registro distinto de lo ocurrido', async () => {
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { sinEvento: true }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evento: { Tipo: 'PAUSA' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { causa: 'MAL_USO', evento: { Motivo_Codigo: 'OTRA' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { evento: { Detalle: 'texto que no corresponde' } }));
    await assertFails(cerrar(comoTecnicoA(), 'tkSinQR', { n: 3 }));
  });

  it('la evidencia es inmutable y solo la lee la administración de la empresa', async () => {
    await assertSucceeds(cerrar(comoTecnicoA(), 'tkSinQR'));
    await assertSucceeds(getDoc(doc(comoAdminA(), 'evidencias_tickets', 'tkSinQR')));
    await assertSucceeds(getDoc(doc(comoSocioA(), 'evidencias_tickets', 'tkSinQR')));
    await assertFails(getDoc(doc(comoTecnicoA(), 'evidencias_tickets', 'tkSinQR')));
    await assertFails(getDoc(doc(comoEmpleadoA(), 'evidencias_tickets', 'tkSinQR')));
    await assertFails(getDoc(doc(comoSocioB(), 'evidencias_tickets', 'tkSinQR')));
    await assertFails(getDoc(doc(sinSesion(), 'evidencias_tickets', 'tkSinQR')));
    await assertFails(updateDoc(doc(comoTecnicoA(), 'evidencias_tickets', 'tkSinQR'), { Bytes: 5 }));
    await assertFails(updateDoc(doc(comoAdminA(), 'evidencias_tickets', 'tkSinQR'), { Bytes: 5 }));
    await assertFails(deleteDoc(doc(comoTecnicoA(), 'evidencias_tickets', 'tkSinQR')));
    await assertFails(deleteDoc(doc(comoAdminA(), 'evidencias_tickets', 'tkSinQR')));
  });

  it('nadie crea una evidencia suelta, sin el cierre en el mismo lote', async () => {
    await assertFails(setDoc(doc(comoTecnicoA(), 'evidencias_tickets', 'tkSinQR'), {
      idCuenta: CUENTA_A, ID_Ticket: 'tkSinQR', Tipo: 'FINAL', Mime: 'image/jpeg', Datos: DATOS, Bytes: 1200, Subido_Por: 'tecnicoA', Subido_En: serverTimestamp(),
    }));
  });
});

describe('Servicio en campo (RD-083 y RD-084): ticket de un trabajo en las instalaciones de un cliente', () => {
  const comoEmpleadoA = () => entorno.authenticatedContext('empleadoA').firestore();
  const UNA_HORA = 3600000;
  const DIA = 24 * UNA_HORA;
  const en = (ms) => Timestamp.fromMillis(Date.now() + ms);

  beforeEach(async () => {
    await entorno.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      await setDoc(doc(db, 'cuentas', CUENTA_A), { nombreEmpresa: 'Empresa A', uidFundador: 'socioA', serviciosEnCampo: true });
      await setDoc(doc(db, 'usuarios', 'empleadoA'), { idCuenta: CUENTA_A, rol: 'empleado' });
      await setDoc(doc(db, 'matriz_especialidades', 'espElec'), { nombre: 'Eléctrico', idCuenta: CUENTA_A });
      await setDoc(doc(db, 'matriz_especialidades', 'espOtraCuenta'), { nombre: 'Hidráulico', idCuenta: CUENTA_B });
      await setDoc(doc(db, 'tecnicos', 'tecAna'), { idCuenta: CUENTA_A, nombre: 'Ana', rol: 'tecnico', estado: 'Activo', ID_Especialidad: 'espElec', uidAuth: 'tecnicoA' });
      await setDoc(doc(db, 'tecnicos', 'tecInactivo'), { idCuenta: CUENTA_A, nombre: 'Inés', rol: 'tecnico', estado: 'Inactivo', ID_Especialidad: 'espElec', uidAuth: 'tecInactivoUid' });
      await setDoc(doc(db, 'tecnicos', 'tecDeB'), { idCuenta: CUENTA_B, nombre: 'Beto', rol: 'tecnico', estado: 'Activo', uidAuth: 'tecDeBUid' });
      await setDoc(doc(db, 'tecnicos', 'adminTec'), { idCuenta: CUENTA_A, nombre: 'Admin', rol: 'administrador', estado: 'Activo', uidAuth: 'adminA' });
    });
  });

  const sinUndefined = (objeto) => Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== undefined));
  const servicio = (id, extra = {}) => sinUndefined({
    ID_Ticket: id,
    Titulo_Autogenerado: 'Clínica del Norte',
    Estado: 'Abierto',
    Impacto: 'Medio',
    Descripcion: 'Revisar el aire acondicionado del cuarto frío',
    Origen: 'MANUAL',
    idCuenta: CUENTA_A,
    Creado_En: serverTimestamp(),
    Tipo: 'SERVICIO_CAMPO',
    Cliente: 'Clínica del Norte',
    Direccion: 'Calle 10 # 20-30, Medellín',
    ...extra,
  });
  const crear = (db, id, extra) => setDoc(doc(db, 'tickets', id), servicio(id, extra));
  const asignacion = (extra = {}) => ({
    ID_Tecnico: 'tecAna', Tecnico_Nombre: 'Ana', Asignado_En: serverTimestamp(), Asignado_Por: 'adminA', Origen_Asignacion: 'MANUAL', ...extra,
  });
  const apagar = async (valor) => entorno.withSecurityRulesDisabled(async (contexto) => {
    const db = contexto.firestore();
    if (valor === undefined) await updateDoc(doc(db, 'cuentas', CUENTA_A), { serviciosEnCampo: deleteField() });
    else await updateDoc(doc(db, 'cuentas', CUENTA_A), { serviciosEnCampo: valor });
  });

  describe('creación', () => {
    it('la administración crea un servicio con lo mínimo: cliente, dirección y descripción', async () => {
      await assertSucceeds(crear(comoAdminA(), 'sv1'));
      await assertSucceeds(crear(comoSocioA(), 'sv2'));
    });

    it('con hora programada, especialidad, impacto, quién reporta y técnico asignado', async () => {
      await assertSucceeds(crear(comoAdminA(), 'sv3', {
        Programado_Para: en(2 * DIA), Impacto: 'Alto', Reportante_Nombre: 'Marta Ríos',
        ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Eléctrico', ...asignacion(),
      }));
    });

    it('solo se crea con el interruptor «Servicios en campo» activo', async () => {
      await apagar(false);
      await assertFails(crear(comoAdminA(), 'sv4'));
      await apagar(undefined);
      await assertFails(crear(comoAdminA(), 'sv5'));
      await apagar(true);
      await assertSucceeds(crear(comoAdminA(), 'sv6'));
    });

    it('un técnico y un empleado no crean servicios: los despacha la administración', async () => {
      await assertFails(crear(comoTecnicoA(), 'sv7'));
      await assertFails(crear(comoEmpleadoA(), 'sv8'));
      await assertFails(crear(sinSesion(), 'sv9'));
    });

    it('otra empresa no crea servicios en la tuya', async () => {
      await assertFails(crear(comoSocioB(), 'sv10'));
    });

    it('cliente y dirección son obligatorios y acotados', async () => {
      await assertFails(crear(comoAdminA(), 'sv11', { Cliente: undefined }));
      await assertFails(crear(comoAdminA(), 'sv12', { Direccion: undefined }));
      await assertFails(crear(comoAdminA(), 'sv13', { Cliente: '' }));
      await assertFails(crear(comoAdminA(), 'sv14', { Direccion: '' }));
      await assertFails(crear(comoAdminA(), 'sv15', { Cliente: 'x'.repeat(81) }));
      await assertFails(crear(comoAdminA(), 'sv16', { Direccion: 'x'.repeat(161) }));
      await assertSucceeds(crear(comoAdminA(), 'sv17', { Cliente: 'x'.repeat(80), Direccion: 'x'.repeat(160) }));
    });

    it('la descripción tiene entre 10 y 500 caracteres', async () => {
      await assertFails(crear(comoAdminA(), 'sv18', { Descripcion: 'corta' }));
      await assertFails(crear(comoAdminA(), 'sv19', { Descripcion: 'x'.repeat(501) }));
    });

    it('la hora programada va de un día atrás a un año adelante y debe ser una fecha', async () => {
      await assertSucceeds(crear(comoAdminA(), 'sv20', { Programado_Para: en(-12 * UNA_HORA) }));
      await assertSucceeds(crear(comoAdminA(), 'sv21', { Programado_Para: en(300 * DIA) }));
      await assertFails(crear(comoAdminA(), 'sv22', { Programado_Para: en(-2 * DIA) }));
      await assertFails(crear(comoAdminA(), 'sv23', { Programado_Para: en(400 * DIA) }));
      await assertFails(crear(comoAdminA(), 'sv24', { Programado_Para: '2026-12-01' }));
    });

    it('el tipo, el origen y la hora de creación no se falsean', async () => {
      await assertFails(crear(comoAdminA(), 'sv25', { Tipo: 'INTERNO' }));
      await assertFails(crear(comoAdminA(), 'sv26', { Origen: 'QR_PUBLICO' }));
      await assertFails(crear(comoAdminA(), 'sv27', { Creado_En: Timestamp.now() }));
      await assertFails(crear(comoAdminA(), 'sv28', { Estado: 'Cerrado' }));
      await assertFails(crear(comoAdminA(), 'sv29', { idCuenta: CUENTA_B }));
    });

    it('no admite campos de otros tipos de ticket ni campos desconocidos', async () => {
      await assertFails(crear(comoAdminA(), 'sv30', { ID_QR: 'qrA' }));
      await assertFails(crear(comoAdminA(), 'sv31', { Ubicacion_Manual: { Sede: 'S', Piso: 'P', Zona: 'Z' } }));
      await assertFails(crear(comoAdminA(), 'sv32', { En_Camino_En: serverTimestamp() }));
      await assertFails(crear(comoAdminA(), 'sv33', { Campo_Inventado: 1 }));
    });

    it('la especialidad, si se indica, es una de la empresa y con su nombre', async () => {
      await assertFails(crear(comoAdminA(), 'sv34', { ID_Categoria_Falla: 'espOtraCuenta', Categoria_Nombre: 'Hidráulico' }));
      await assertFails(crear(comoAdminA(), 'sv35', { ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Otro nombre' }));
    });

    it('la asignación al crear: las cinco marcas, de un técnico activo de la empresa, manual y con la hora del servidor', async () => {
      await assertFails(crear(comoAdminA(), 'sv36', { ID_Tecnico: 'tecAna' }));
      await assertFails(crear(comoAdminA(), 'sv37', asignacion({ ID_Tecnico: 'tecInactivo' })));
      await assertFails(crear(comoAdminA(), 'sv38', asignacion({ ID_Tecnico: 'tecDeB' })));
      await assertFails(crear(comoAdminA(), 'sv39', asignacion({ ID_Tecnico: 'adminTec' })));
      await assertFails(crear(comoAdminA(), 'sv40', asignacion({ Origen_Asignacion: 'AUTO' })));
      await assertFails(crear(comoAdminA(), 'sv41', asignacion({ Asignado_Por: 'otraPersona' })));
      await assertFails(crear(comoAdminA(), 'sv42', asignacion({ Asignado_En: Timestamp.now() })));
    });

    it('un reporte manual o por etiqueta no puede declararse servicio en campo', async () => {
      await assertFails(setDoc(doc(comoAdminA(), 'tickets', 'svM'), {
        ID_Ticket: 'svM', Titulo_Autogenerado: 'Pasillo · Sede', Estado: 'Abierto', Impacto: 'Medio',
        Descripcion: 'Hay una lámpara fundida sobre el pasillo', Origen: 'MANUAL', idCuenta: CUENTA_A, Creado_En: serverTimestamp(),
        Ubicacion_Manual: { Sede: 'Sede Norte', Piso: 'Piso 2', Zona: 'Pasillo' }, Tipo: 'SERVICIO_CAMPO', Cliente: 'X', Direccion: 'Y',
      }));
      await assertFails(crearReporte(comoAdminA(), 'svQ', 'qrA', CUENTA_A, { Tipo: 'SERVICIO_CAMPO', Cliente: 'X', Direccion: 'Y' }));
    });
  });

  describe('después de crearlo', () => {
    beforeEach(async () => {
      await entorno.withSecurityRulesDisabled(async (contexto) => {
        const db = contexto.firestore();
        const base = (id, extra = {}) => setDoc(doc(db, 'tickets', id), { ...servicio(id, extra), Creado_En: Timestamp.now() });
        await base('svLibre', { ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Eléctrico' });
        await base('svDeAna', { ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Eléctrico', ...asignacion({ Asignado_En: Timestamp.now() }) });
        await setDoc(doc(db, 'tickets', 'tkInterno'), {
          ...reporte('tkInterno', 'qrA', CUENTA_A, { ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Eléctrico' }), Creado_En: Timestamp.now(),
        });
      });
    });

    const iniciar = { Estado: 'En Progreso', Iniciado_En: serverTimestamp(), Iniciado_Por: 'tecnicoA' };
    const toma = { ID_Tecnico: 'tecAna', Tecnico_Nombre: 'Ana', Asignado_En: serverTimestamp(), Asignado_Por: 'tecnicoA', Origen_Asignacion: 'TECNICO' };

    it('un técnico no toma un servicio de la Bandeja abierta, pero sí inicia el que le asignaron', async () => {
      await assertFails(updateDoc(doc(comoTecnicoA(), 'tickets', 'svLibre'), { ...iniciar, ...toma }));
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'tickets', 'svDeAna'), iniciar));
    });

    it('control: un ticket interno sí se toma de la Bandeja abierta', async () => {
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'tickets', 'tkInterno'), { ...iniciar, ...toma }));
    });

    it('la asignación automática no vale sobre un servicio, la manual de la administración sí', async () => {
      const auto = { ID_Tecnico: 'tecAna', Tecnico_Nombre: 'Ana', Asignado_En: serverTimestamp(), Asignado_Por: 'adminA', Origen_Asignacion: 'AUTO' };
      await assertSucceeds(updateDoc(doc(comoAdminA(), 'tickets', 'tkInterno'), auto));
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svLibre'), auto));
      await assertSucceeds(updateDoc(doc(comoAdminA(), 'tickets', 'svLibre'), { ...auto, Origen_Asignacion: 'MANUAL' }));
    });

    it('el tipo, el cliente, la dirección y la hora programada no se editan después', async () => {
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svLibre'), { Cliente: 'Otro cliente' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svLibre'), { Direccion: 'Otra dirección' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svLibre'), { Programado_Para: en(DIA) }));
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svLibre'), { Tipo: 'INTERNO' }));
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'tkInterno'), { Tipo: 'SERVICIO_CAMPO' }));
    });

    it('apagar el interruptor no impide seguir trabajando los servicios que ya existen', async () => {
      await apagar(false);
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'tickets', 'svDeAna'), iniciar));
      await assertSucceeds(getDoc(doc(comoAdminA(), 'tickets', 'svLibre')));
    });
  });

  describe('«En camino» (RD-095): el técnico avisa que salió hacia el cliente', () => {
    const comoTecnicoBea = () => entorno.authenticatedContext('tecnicoBea').firestore();
    const comoTecnicoInactivo = () => entorno.authenticatedContext('tecInactivoUid').firestore();

    beforeEach(async () => {
      await entorno.withSecurityRulesDisabled(async (contexto) => {
        const db = contexto.firestore();
        await setDoc(doc(db, 'usuarios', 'tecnicoBea'), { idCuenta: CUENTA_A, rol: 'tecnico' });
        await setDoc(doc(db, 'usuarios', 'tecInactivoUid'), { idCuenta: CUENTA_A, rol: 'tecnico' });
        await setDoc(doc(db, 'tecnicos', 'tecBea'), { idCuenta: CUENTA_A, nombre: 'Bea', rol: 'tecnico', estado: 'Activo', ID_Especialidad: 'espElec', uidAuth: 'tecnicoBea' });
        const base = (id, extra = {}) => setDoc(doc(db, 'tickets', id), { ...servicio(id, extra), Creado_En: Timestamp.now() });
        const deAna = asignacion({ Asignado_En: Timestamp.now() });
        await base('svAna', deAna);
        await base('svAna2', deAna);
        await base('svLibre', {});
        await base('svEnCurso', { ...deAna, Estado: 'En Progreso', Iniciado_En: Timestamp.now(), Iniciado_Por: 'tecnicoA' });
        await base('svDeInes', asignacion({ ID_Tecnico: 'tecInactivo', Tecnico_Nombre: 'Inés', Asignado_En: Timestamp.now() }));
        await base('svEnRuta', { ...deAna, En_Camino_En: Timestamp.now(), Num_Eventos: 1 });
        await setDoc(doc(db, 'tickets', 'tkInternoAna'), { ...reporte('tkInternoAna', 'qrA', CUENTA_A, deAna), Creado_En: Timestamp.now() });
      });
    });

    // Lote atómico: marca del ticket + registro inmutable en la bitácora (como lo hace la aplicación).
    const enCamino = (db, id, { n = 1, actor = 'tecnicoA', ticket = {}, evento = {}, sinEvento = false } = {}) => {
      const lote = writeBatch(db);
      lote.update(doc(db, 'tickets', id), { En_Camino_En: serverTimestamp(), Num_Eventos: n, ...ticket });
      if (!sinEvento) {
        lote.set(doc(db, 'auditoria_tickets', `${id}_e${n}`), {
          idCuenta: CUENTA_A, ID_Ticket: id, Tipo: 'EN_CAMINO', Actor_UID: actor, Actor_Nombre: 'Ana', Motivo_Codigo: 'EN_CAMINO',
          Creado_En: serverTimestamp(), ...evento,
        });
      }
      return lote.commit();
    };

    it('el técnico asignado marca «En camino» en su servicio abierto', async () => {
      await assertSucceeds(enCamino(comoTecnicoA(), 'svAna'));
    });

    it('la marca se hace una sola vez', async () => {
      await assertSucceeds(enCamino(comoTecnicoA(), 'svAna'));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { n: 2 }));
    });

    it('después de marcar «En camino» el técnico sigue: inicia la tarea como siempre', async () => {
      await assertSucceeds(enCamino(comoTecnicoA(), 'svAna'));
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'tickets', 'svAna'), { Estado: 'En Progreso', Iniciado_En: serverTimestamp(), Iniciado_Por: 'tecnicoA' }));
    });

    it('un servicio sin «En camino» también se inicia: la marca es opcional', async () => {
      await assertSucceeds(updateDoc(doc(comoTecnicoA(), 'tickets', 'svAna2'), { Estado: 'En Progreso', Iniciado_En: serverTimestamp(), Iniciado_Por: 'tecnicoA' }));
    });

    it('otro técnico, aunque sea de la empresa, no marca el servicio de Ana', async () => {
      await assertFails(enCamino(comoTecnicoBea(), 'svAna', { actor: 'tecnicoBea' }));
    });

    it('un técnico inactivo no marca ni siquiera su propio servicio', async () => {
      await assertFails(enCamino(comoTecnicoInactivo(), 'svDeInes', { actor: 'tecInactivoUid' }));
    });

    it('un servicio sin técnico no se marca', async () => {
      await assertFails(enCamino(comoTecnicoA(), 'svLibre'));
    });

    it('un ticket interno no tiene «En camino», aunque sea del técnico', async () => {
      await assertFails(enCamino(comoTecnicoA(), 'tkInternoAna'));
    });

    it('un servicio ya iniciado no se marca «En camino»', async () => {
      await assertFails(enCamino(comoTecnicoA(), 'svEnCurso'));
    });

    it('la hora de salida es la del servidor: no se acepta una del dispositivo', async () => {
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { ticket: { En_Camino_En: Timestamp.now() } }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { evento: { Creado_En: Timestamp.now() } }));
    });

    it('la marca no arrastra otros cambios del ticket', async () => {
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { ticket: { Estado: 'En Progreso' } }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { ticket: { Impacto: 'Bajo' } }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { ticket: { ID_Tecnico: 'tecBea', Tecnico_Nombre: 'Bea' } }));
    });

    it('sin el registro de la bitácora, o con un registro que no corresponde, no hay marca', async () => {
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { sinEvento: true }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { evento: { Tipo: 'PAUSA' } }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { evento: { Motivo_Codigo: 'DESCANSO' } }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { evento: { Detalle: 'Voy por el tráfico' } }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { evento: { Actor_UID: 'otraPersona' } }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { evento: { idCuenta: CUENTA_B } }));
    });

    it('el contador avanza exactamente uno', async () => {
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { n: 2 }));
      await assertFails(enCamino(comoTecnicoA(), 'svAna', { n: 0 }));
    });

    it('la administración no marca «En camino» por el técnico', async () => {
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svAna'), { En_Camino_En: serverTimestamp(), Num_Eventos: 1 }));
      await assertFails(enCamino(comoAdminA(), 'svAna', { actor: 'adminA' }));
      await assertFails(enCamino(comoSocioA(), 'svAna', { actor: 'socioA' }));
    });

    it('un técnico de otra empresa no marca el servicio de la tuya', async () => {
      await assertFails(enCamino(entorno.authenticatedContext('socioB').firestore(), 'svAna', { actor: 'socioB' }));
    });

    // Reasignación hecha por la administración (como la hace la Bandeja): cambio del ticket + registro inmutable en un lote.
    const reasignarServicio = (db, { limpiar = true, quitar = false, ticket = {}, evento = {} } = {}) => {
      const lote = writeBatch(db);
      lote.update(doc(db, 'tickets', 'svEnRuta'), {
        ID_Tecnico: quitar ? null : 'tecBea', Tecnico_Nombre: quitar ? null : 'Bea', Asignado_En: serverTimestamp(), Asignado_Por: 'adminA', Origen_Asignacion: 'MANUAL',
        Num_Reasignaciones: 1, ...(limpiar ? { En_Camino_En: deleteField() } : {}), ...ticket,
      });
      lote.set(doc(db, 'auditoria_tickets', 'svEnRuta_1'), {
        idCuenta: CUENTA_A, ID_Ticket: 'svEnRuta', Tipo: 'REASIGNACION', Actor_UID: 'adminA', Actor_Nombre: 'Admin', Origen: 'MANUAL',
        Tecnico_Anterior_ID: 'tecAna', Tecnico_Anterior_Nombre: 'Ana', Tecnico_Nuevo_ID: quitar ? null : 'tecBea', Tecnico_Nuevo_Nombre: quitar ? null : 'Bea',
        Motivo: 'Ana no puede llegar a la hora', Creado_En: serverTimestamp(), ...evento,
      });
      return lote.commit();
    };

    it('reasignar un servicio que ya salió borra la marca: el técnico nuevo no hereda la salida de otro', async () => {
      await assertSucceeds(reasignarServicio(comoAdminA()));
    });

    it('quitar el técnico de un servicio que ya salió también borra la marca', async () => {
      await assertSucceeds(reasignarServicio(comoAdminA(), { quitar: true }));
    });

    it('reasignar sin borrar la marca se rechaza', async () => {
      await assertFails(reasignarServicio(comoAdminA(), { limpiar: false }));
    });

    it('la marca no se borra fuera de una reasignación, ni la administración la escribe', async () => {
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svEnRuta'), { En_Camino_En: deleteField() }));
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svEnRuta'), { En_Camino_En: serverTimestamp() }));
      await assertFails(updateDoc(doc(comoAdminA(), 'tickets', 'svAna'), { En_Camino_En: serverTimestamp() }));
    });

    it('cambiar solo la especialidad de un servicio que ya salió conserva la marca', async () => {
      await assertSucceeds(updateDoc(doc(comoAdminA(), 'tickets', 'svEnRuta'), { ID_Categoria_Falla: 'espElec', Categoria_Nombre: 'Eléctrico' }));
    });

    it('el técnico nuevo puede marcar su propia salida después de la reasignación', async () => {
      await assertSucceeds(reasignarServicio(comoAdminA()));
      await assertSucceeds(enCamino(comoTecnicoBea(), 'svEnRuta', { n: 2, actor: 'tecnicoBea', evento: { Actor_Nombre: 'Bea' } }));
    });

    it('el registro queda inmutable: ni se edita ni se borra', async () => {
      await assertSucceeds(enCamino(comoTecnicoA(), 'svAna'));
      await assertFails(updateDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'svAna_e1'), { Motivo_Codigo: 'OTRO' }));
      await assertFails(deleteDoc(doc(comoTecnicoA(), 'auditoria_tickets', 'svAna_e1')));
      await assertFails(deleteDoc(doc(comoAdminA(), 'auditoria_tickets', 'svAna_e1')));
    });

    it('apagar el interruptor no impide marcar «En camino» en los servicios que ya existen', async () => {
      await apagar(false);
      await assertSucceeds(enCamino(comoTecnicoA(), 'svAna'));
    });
  });

  describe('interruptor «Servicios en campo» (cuentas)', () => {
    const cuentaA = (db) => doc(db, 'cuentas', CUENTA_A);

    it('el administrador principal lo activa y lo desactiva', async () => {
      await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { serviciosEnCampo: false }));
      await assertSucceeds(updateDoc(cuentaA(comoSocioA()), { serviciosEnCampo: true }));
    });

    it('solo acepta verdadero o falso', async () => {
      await assertFails(updateDoc(cuentaA(comoSocioA()), { serviciosEnCampo: 'si' }));
      await assertFails(updateDoc(cuentaA(comoSocioA()), { serviciosEnCampo: 1 }));
    });

    it('ni un técnico ni otra empresa lo cambian', async () => {
      await assertFails(updateDoc(cuentaA(comoTecnicoA()), { serviciosEnCampo: false }));
      await assertFails(updateDoc(cuentaA(comoSocioB()), { serviciosEnCampo: true }));
    });
  });
});
