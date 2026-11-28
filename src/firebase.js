// Importar las funciones que necesitamos de los SDKs de Firebase
import { initializeApp } from "firebase/app";
import {
  getAuth,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  clearIndexedDbPersistence,
  collection,
  addDoc,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  getDoc,
  serverTimestamp,
  runTransaction,
  writeBatch,
  Timestamp,
} from "firebase/firestore";
import { armarServicioCampo, armarEnCamino } from "./utils/servicioCampo";
import { paradaDeSlaAlReanudar } from "./utils/suspension";

// La configuración del proyecto Firebase viene del entorno (Vite): `npm run dev`
// lee `.env.development` y `npm run build` lee `.env.production`. Así desarrollo
// y producción apuntan a proyectos distintos y los datos de prueba nunca tocan
// los reales. No hay valores por defecto a propósito: si falta una variable la
// app se detiene en lugar de conectarse en silencio al proyecto equivocado.
// (Estos valores identifican el proyecto y no son secretos; la seguridad real
// está en firestore.rules y en las restricciones de la API key.)
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const variablesFaltantes = Object.entries(firebaseConfig)
  .filter(([, valor]) => !valor)
  .map(([clave]) => `VITE_FIREBASE_${clave.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}`);

if (variablesFaltantes.length > 0) {
  throw new Error(
    `[Fixent][Configuración] Faltan variables de entorno de Firebase: ${variablesFaltantes.join(', ')}. ` +
      'Cree .env.development / .env.production (ver docs/ENTORNOS.md).',
  );
}

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

// Segunda instancia de Auth: crea colaboradores sin desalojar la sesión del
// administrador. Solo la usa la ruta transitoria del plan Spark (ver abajo).
const appInvitacion = initializeApp(firebaseConfig, 'fixent-invitacion');
const authInvitacion = getAuth(appInvitacion);

// Cloud Functions (región por defecto us-central1, igual que el servidor).
const functions = getFunctions(app);

// Caché persistente en IndexedDB: requisito de la arquitectura Offline-First.
// Sin ella, el Modo Lectura queda vacío al recargar sin red. El gestor
// multi-pestaña evita que dos pestañas compitan por el mismo almacenamiento.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  // Si el canal de streaming (WebChannel) es bloqueado por un proxy, antivirus,
  // bloqueador de anuncios o red corporativa, el SDK cambia solo a long-polling
  // en lugar de dejar las escrituras sin confirmar indefinidamente.
  experimentalAutoDetectLongPolling: true,
});

// ============================================================================
// CONTRATO DE COLECCIONES
// Ningún módulo debe interpolar nombres de colección en crudo.
// ============================================================================

export const COLECCIONES = {
  // Identidad de la organización (una cuenta = un inquilino operativo).
  CUENTAS: 'cuentas',
  // Perfil de sesión, claveado por UID de Firebase Auth. No es el equipo.
  USUARIOS: 'usuarios',
  // Equipo operativo (técnicos, empleados y socios) de UNA cuenta.
  PERSONAL: 'tecnicos',
  ESPECIALIDADES: 'matriz_especialidades',
  UBICACIONES_QR: 'Ubicaciones_QR',
  NOTIFICACIONES: 'notificaciones',
  REGISTROS_TURNO: 'registros_turno',
  // Reportes de incidencia (HU-01). `tickets_activos` es el cerrojo RN-101: un
  // documento por ID_QR mientras exista un ticket abierto para esa etiqueta.
  TICKETS: 'tickets',
  TICKETS_ACTIVOS: 'tickets_activos',
  // Bitácora inmutable de asignaciones, reasignaciones y cancelaciones de tickets.
  AUDITORIA_TICKETS: 'auditoria_tickets',
  // Foto final del cierre (RN-301), controlador de piloto: un documento por ticket (RD-020).
  EVIDENCIAS_TICKETS: 'evidencias_tickets',
};

const MS_LIMITE_ESCRITURA = 12000;

export const conLimiteDeTiempo = (promesa, ms = MS_LIMITE_ESCRITURA) => {
  let temporizador;
  const limite = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => {
      const error = new Error('TIEMPO_AGOTADO');
      error.code = 'tiempo-agotado';
      rechazar(error);
    }, ms);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(temporizador));
};

const REGEX_CORREO = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const generarClaveOpaca = () => {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20)}Aa1!`;
};

const sanearTexto = (valor, limite) =>
  String(valor || '').replace(/\p{Cc}/gu, '').replace(/\s+/g, ' ').trim().slice(0, limite);

/**
 * Alta de la cuenta corporativa fundadora. Crea la sesión Auth, el documento
 * de organización y el perfil de administrador. El equipo operativo nace vacío.
 */
export const registrarCuentaCorporativa = async ({ nombre, nombreEmpresa, email, password }) => {
  const nombreLimpio = sanearTexto(nombre, 80);
  const empresaLimpia = sanearTexto(nombreEmpresa, 80);
  const correo = sanearTexto(email, 120).toLowerCase();

  if (!nombreLimpio || nombreLimpio.length < 2) {
    const error = new Error('NOMBRE_INVALIDO');
    error.code = 'nombre-invalido';
    throw error;
  }
  if (!empresaLimpia || empresaLimpia.length < 2) {
    const error = new Error('EMPRESA_INVALIDA');
    error.code = 'empresa-invalida';
    throw error;
  }
  if (!REGEX_CORREO.test(correo)) {
    const error = new Error('CORREO_INVALIDO');
    error.code = 'correo-invalido';
    throw error;
  }
  if (!password || password.length < 8) {
    const error = new Error('CLAVE_INVALIDA');
    error.code = 'clave-invalida';
    throw error;
  }

  const credencial = await conLimiteDeTiempo(
    createUserWithEmailAndPassword(auth, correo, password),
  );
  const uid = credencial.user.uid;

  // El nombre visible es secundario: si falla no se aborta el alta, pero se registra.
  await updateProfile(credencial.user, { displayName: nombreLimpio }).catch((error) =>
    console.error('[Fixent][Registro] No se pudo fijar el nombre visible:', error),
  );

  const idCuenta = uid;

  await conLimiteDeTiempo(
    setDoc(doc(db, COLECCIONES.CUENTAS, idCuenta), {
      nombreEmpresa: empresaLimpia,
      emailAdmin: correo,
      uidFundador: uid,
      fechaCreacion: serverTimestamp(),
    }),
  );

  await conLimiteDeTiempo(
    setDoc(doc(db, COLECCIONES.USUARIOS, uid), {
      idCuenta,
      nombre: nombreLimpio,
      email: correo,
      rol: 'socio',
      estadoTurno: 'inactivo',
      fechaCreacion: serverTimestamp(),
    }),
  );

  return { uid, idCuenta };
};

// ---------------------------------------------------------------------------
// ALTA DE PERSONAL — dos rutas con el mismo contrato de retorno
//
//  · Servidor (producción, plan Blaze): Cloud Function `invitarPersonal`. Crea
//    la identidad con Admin SDK, fija claims y envía la invitación dedicada
//    (RN-002). Se activa con VITE_INVITACION_SERVIDOR=true.
//  · Navegador (TRANSITORIA, plan Spark): crea la identidad con una segunda
//    instancia de Auth y envía la plantilla «Restablecimiento de contraseña» de
//    Firebase. Retirar esta ruta, y su permiso en firestore.rules, al activar
//    Blaze y desplegar la función.
//
// Ambas resuelven `{ idPersonal, uidAuth, reenvio, invitacionEnviada, motivo }`.
// ---------------------------------------------------------------------------

const INVITACION_POR_SERVIDOR = import.meta.env.VITE_INVITACION_SERVIDOR === 'true';

// Cold start + envío de correo superan el límite de escritura de Firestore.
const MS_LIMITE_INVITACION = 40000;

const invitarDesdeServidor = async (datos, idioma) => {
  const invitar = httpsCallable(functions, 'invitarPersonal');
  const respuesta = await conLimiteDeTiempo(
    invitar({
      nombre: datos.nombre,
      email: datos.email,
      rol: datos.rol,
      ID_Especialidades: datos.ID_Especialidades ?? [],
      sedeBase: datos.sedeBase ?? '',
      departamento: datos.departamento,
      estado: datos.estado,
      idioma,
    }),
    MS_LIMITE_INVITACION,
  );
  return respuesta.data;
};

const invitarDesdeNavegador = async (datos, idCuenta) => {
  if (!idCuenta) {
    const error = new Error('CUENTA_REQUERIDA');
    error.code = 'cuenta-requerida';
    throw error;
  }

  const correo = sanearTexto(datos.email, 120).toLowerCase();
  if (!REGEX_CORREO.test(correo)) {
    const error = new Error('CORREO_INVALIDO');
    error.code = 'correo-invalido';
    throw error;
  }

  let uidAuth;
  try {
    const credencial = await conLimiteDeTiempo(
      createUserWithEmailAndPassword(authInvitacion, correo, generarClaveOpaca()),
    );
    uidAuth = credencial.user.uid;
  } catch (error) {
    if (error.code === 'auth/email-already-in-use') {
      // Sin servidor no se puede verificar a qué cuenta pertenece ese correo:
      // se rechaza en lugar de enviar un restablecimiento a un tercero.
      const rechazo = new Error('CORREO_EN_USO');
      rechazo.code = 'correo-en-uso';
      throw rechazo;
    }
    throw error;
  }

  try {
    await conLimiteDeTiempo(
      setDoc(doc(db, COLECCIONES.USUARIOS, uidAuth), {
        idCuenta,
        nombre: sanearTexto(datos.nombre, 80),
        email: correo,
        rol: datos.rol || 'tecnico',
        estadoTurno: 'inactivo',
        fechaCreacion: serverTimestamp(),
      }),
    );

    const referencia = await conLimiteDeTiempo(
      addDoc(collection(db, COLECCIONES.PERSONAL), {
        ...datos,
        email: correo,
        tickets: 0,
        idCuenta,
        uidAuth,
        invitacionEnviada: false,
        fechaCreacion: serverTimestamp(),
      }),
    );

    let invitacionEnviada = false;
    let motivo = null;
    try {
      await conLimiteDeTiempo(sendPasswordResetEmail(authInvitacion, correo));
      invitacionEnviada = true;
      await updateDoc(referencia, { invitacionEnviada: true });
    } catch (error) {
      motivo = error.code || 'envio-fallido';
      console.error('[Fixent][Invitación] No se pudo enviar el correo de acceso:', error);
    }

    return { idPersonal: referencia.id, uidAuth, reenvio: false, invitacionEnviada, motivo };
  } finally {
    await signOut(authInvitacion).catch((error) =>
      console.error('[Fixent][Invitación] No se pudo cerrar la sesión auxiliar:', error),
    );
  }
};

export const aprovisionarPersonal = (datos, { idioma = 'es', idCuenta } = {}) =>
  INVITACION_POR_SERVIDOR ? invitarDesdeServidor(datos, idioma) : invitarDesdeNavegador(datos, idCuenta);

export const actualizarNombreEmpresa = (idCuenta, nombreEmpresa) =>
  conLimiteDeTiempo(
    setDoc(doc(db, COLECCIONES.CUENTAS, idCuenta), {
      nombreEmpresa: sanearTexto(nombreEmpresa, 80),
    }, { merge: true }),
  );

/**
 * Guarda la configuración de la empresa. Solo se envían los campos conocidos y ya saneados;
 * las reglas del servidor validan de nuevo cada uno (nombre, interruptor, logo y SLA).
 */
export const actualizarConfiguracionCuenta = (idCuenta, cambios) => {
  const permitido = {};
  if ('nombreEmpresa' in cambios) permitido.nombreEmpresa = sanearTexto(cambios.nombreEmpresa, 80);
  if ('etiquetaMostrarEmpresa' in cambios) permitido.etiquetaMostrarEmpresa = cambios.etiquetaMostrarEmpresa === true;
  if ('etiquetaLogo' in cambios) permitido.etiquetaLogo = cambios.etiquetaLogo || null;
  if ('slaBaseHoras' in cambios) permitido.slaBaseHoras = Number(cambios.slaBaseHoras);
  if ('autoAsignacion' in cambios) permitido.autoAsignacion = cambios.autoAsignacion === true;
  if ('serviciosEnCampo' in cambios) permitido.serviciosEnCampo = cambios.serviciosEnCampo === true;
  if ('saludSinAsignarMin' in cambios) permitido.saludSinAsignarMin = Number(cambios.saludSinAsignarMin);
  if ('toleranciaPuntualidadMin' in cambios) permitido.toleranciaPuntualidadMin = Number(cambios.toleranciaPuntualidadMin);
  if ('limiteCargaTecnico' in cambios) permitido.limiteCargaTecnico = Number(cambios.limiteCargaTecnico);
  if ('pasosOmitidos' in cambios) permitido.pasosOmitidos = [...new Set(Array.isArray(cambios.pasosOmitidos) ? cambios.pasosOmitidos : [])].filter((paso) => typeof paso === 'string').slice(0, 4);
  return conLimiteDeTiempo(setDoc(doc(db, COLECCIONES.CUENTAS, idCuenta), permitido, { merge: true }));
};

/** Nombre visible de la persona: perfil de la cuenta y perfil de autenticación. */
export const actualizarNombrePerfil = async (uid, nombre) => {
  const limpio = sanearTexto(nombre, 80);
  await conLimiteDeTiempo(updateDoc(doc(db, COLECCIONES.USUARIOS, uid), { nombre: limpio }));
  if (auth.currentUser?.uid === uid) {
    await updateProfile(auth.currentUser, { displayName: limpio }).catch((error) =>
      console.error('[Fixent][Perfil] No se pudo actualizar el nombre de autenticación:', error),
    );
  }
};

/** Envía al correo de la propia persona el enlace para elegir una contraseña nueva. */
export const solicitarCambioDeClave = (correo) => conLimiteDeTiempo(sendPasswordResetEmail(auth, correo));

export const actualizarEstadoTurnoPerfil = (uid, estadoTurno) =>
  conLimiteDeTiempo(
    setDoc(doc(db, COLECCIONES.USUARIOS, uid), { estadoTurno, estadoTurnoDesde: Date.now() }, { merge: true }),
  );

/** Guarda preferencias de interfaz de la propia persona (p. ej. { animaciones: false }) en su perfil. */
export const actualizarPreferenciasPerfil = (uid, preferencias) =>
  conLimiteDeTiempo(setDoc(doc(db, COLECCIONES.USUARIOS, uid), preferencias, { merge: true }));

export const asegurarPerfilFundador = async (usuario) => {
  const uid = usuario.uid;
  const correo = usuario.email || '';
  const nombre = sanearTexto(usuario.displayName || correo.split('@')[0] || 'Administrador', 80);

  await conLimiteDeTiempo(
    setDoc(doc(db, COLECCIONES.CUENTAS, uid), {
      nombreEmpresa: sanearTexto(usuario.displayName || 'Cuenta corporativa', 80),
      emailAdmin: correo,
      uidFundador: uid,
      fechaCreacion: serverTimestamp(),
    }, { merge: true }),
  );

  await conLimiteDeTiempo(
    setDoc(doc(db, COLECCIONES.USUARIOS, uid), {
      idCuenta: uid,
      nombre,
      email: correo,
      rol: 'socio',
      estadoTurno: 'inactivo',
      fechaCreacion: serverTimestamp(),
    }, { merge: true }),
  );
};

/**
 * Registro de una etiqueta física. El ID del documento ES el UUID impreso:
 * una colisión sobrescribiría una ubicación ya instalada en campo.
 */
export const registrarUbicacionQR = (idQR, datos) =>
  conLimiteDeTiempo(
    // El número consecutivo (QR-0001) sale del contador de la empresa en la misma transacción
    // que crea la etiqueta: sin saltos ni repetidos aunque dos socios generen a la vez.
    runTransaction(db, async (transaccion) => {
      const refCuenta = doc(db, COLECCIONES.CUENTAS, datos.idCuenta);
      const cuenta = await transaccion.get(refCuenta);
      const numero = (cuenta.data()?.contadores?.QR ?? 0) + 1;
      transaccion.update(refCuenta, { 'contadores.QR': numero });
      transaccion.set(doc(db, COLECCIONES.UBICACIONES_QR, idQR), {
        ...datos,
        ID_QR: idQR,
        Numero: numero,
        Creado_En: serverTimestamp(),
      });
      return numero;
    }),
  );

/**
 * Asigna el número consecutivo (TK / QR) a un documento que aún no lo tiene. Es idempotente:
 * si otra sesión ya lo numeró, no hace nada. Las reglas exigen que el número sea exactamente
 * el siguiente del contador de la empresa.
 */
export const numerarDocumento = (idCuenta, clave, coleccion, idDocumento) =>
  conLimiteDeTiempo(
    runTransaction(db, async (transaccion) => {
      const refCuenta = doc(db, COLECCIONES.CUENTAS, idCuenta);
      const refDocumento = doc(db, coleccion, idDocumento);
      const [cuenta, documento] = await Promise.all([transaccion.get(refCuenta), transaccion.get(refDocumento)]);
      if (!documento.exists() || Number.isInteger(documento.data().Numero)) return null;
      const numero = (cuenta.data()?.contadores?.[clave] ?? 0) + 1;
      transaccion.update(refCuenta, { [`contadores.${clave}`]: numero });
      transaccion.update(refDocumento, { Numero: numero });
      return numero;
    }),
  );

/** RN-201: asignación automática. Las reglas validan técnico activo, empresa y especialidad. */
export const asignarTecnicoAutomatico = (idTicket, tecnico, uid, idCuenta) => {
  const lote = writeBatch(db);
  lote.update(doc(db, COLECCIONES.TICKETS, idTicket), {
    ID_Tecnico: tecnico.id,
    Tecnico_Nombre: tecnico.nombre,
    Asignado_En: serverTimestamp(),
    Asignado_Por: uid,
    Origen_Asignacion: 'AUTO',
  });
  // Bitácora: queda constancia de que la asignó el motor, no una persona.
  lote.set(doc(collection(db, COLECCIONES.AUDITORIA_TICKETS)), {
    idCuenta,
    ID_Ticket: idTicket,
    Tipo: 'ASIGNACION',
    Origen: 'AUTO',
    Actor_UID: uid,
    Tecnico_Nuevo_ID: tecnico.id,
    Tecnico_Nuevo_Nombre: tecnico.nombre,
    Creado_En: serverTimestamp(),
  });
  return conLimiteDeTiempo(lote.commit());
};

/**
 * Módulo 3 · «Iniciar Tarea». Pasa el ticket de «Abierto» a «En Progreso».
 * - RN-401: `Iniciado_En` (y la firma) usan la hora del servidor.
 * - RN-302: fuera de su especialidad, `firmaSST` es obligatoria; las reglas la exigen igual.
 * - Si el ticket no tenía técnico (Bandeja abierta), el técnico lo toma y queda como responsable.
 * Devuelve la promesa de la escritura: sin red, Firestore la encola y se confirma al reconectar.
 */
export const iniciarTarea = ({ ticket, tecnico, uid, firmaSST }) => {
  const sinResponsable = !ticket.ID_Tecnico;
  return updateDoc(doc(db, COLECCIONES.TICKETS, ticket.id), {
    Estado: 'En Progreso',
    Iniciado_En: serverTimestamp(),
    Iniciado_Por: uid,
    ...(firmaSST ? { Asuncion_Riesgo_SST: true, Firma_SST_En: serverTimestamp() } : {}),
    ...(sinResponsable ? {
      ID_Tecnico: tecnico.id,
      Tecnico_Nombre: sanearTexto(tecnico.nombre, 80),
      Asignado_En: serverTimestamp(),
      Asignado_Por: uid,
      Origen_Asignacion: 'TECNICO',
    } : {}),
  });
};

/**
 * Módulo 3 · Pausar o bloquear una tarea en curso. El estado del ticket no cambia: se marca con
 * `Suspension_*` y el contador `Num_Eventos` avanza uno. El registro inmutable `{ticket}_e{n}` de
 * la bitácora viaja en el mismo lote, y las reglas exigen que ambos coincidan (RN-401: hora del servidor).
 * `detalle` es obligatorio en todo bloqueo y en la pausa por «Otro» (las reglas lo validan igual).
 */
export const suspenderTarea = ({ ticket, tecnico, uid, tipo, motivo, detalle }) => {
  const numero = (ticket.Num_Eventos ?? 0) + 1;
  const texto = sanearTexto(detalle, 300);
  const lote = writeBatch(db);
  lote.update(doc(db, COLECCIONES.TICKETS, ticket.id), {
    Suspension_Tipo: tipo,
    Suspension_Motivo: motivo,
    ...(texto ? { Suspension_Detalle: texto } : {}),
    Suspension_Desde: serverTimestamp(),
    Suspension_Por: uid,
    Num_Eventos: numero,
  });
  lote.set(doc(db, COLECCIONES.AUDITORIA_TICKETS, `${ticket.id}_e${numero}`), {
    idCuenta: ticket.idCuenta,
    ID_Ticket: ticket.id,
    Tipo: tipo,
    Actor_UID: uid,
    Actor_Nombre: sanearTexto(tecnico.nombre, 80),
    Motivo_Codigo: motivo,
    ...(texto ? { Detalle: texto } : {}),
    Creado_En: serverTimestamp(),
  });
  return lote.commit();
};

/**
 * Servicio en campo · «En camino» (RD-095). El técnico avisa que salió hacia el cliente: el ticket guarda `En_Camino_En` (hora del
 * servidor, RN-401) y el contador `Num_Eventos` avanza uno; el registro inmutable `{ticket}_e{n}` de la bitácora viaja en el mismo
 * lote y las reglas exigen que ambos coincidan. Se usa solo con conexión: la hora de salida debe ser la real, y un lote encolado se
 * confirmaría horas después. La interfaz lo impide sin conexión.
 */
export const marcarEnCamino = ({ ticket, tecnico, uid }) => {
  const { cambios, idRegistro, registro } = armarEnCamino({ ticket, tecnico, uid }, { ahora: () => serverTimestamp() });
  const lote = writeBatch(db);
  lote.update(doc(db, COLECCIONES.TICKETS, ticket.id), cambios);
  lote.set(doc(db, COLECCIONES.AUDITORIA_TICKETS, idRegistro), registro);
  return lote.commit();
};

/** Módulo 3 · Reanudar una tarea pausada o bloqueada: limpia la marca y deja su registro. */
export const reanudarTarea = ({ ticket, tecnico, uid }) => {
  const numero = (ticket.Num_Eventos ?? 0) + 1;
  const lote = writeBatch(db);
  lote.update(doc(db, COLECCIONES.TICKETS, ticket.id), {
    Suspension_Tipo: deleteField(),
    Suspension_Motivo: deleteField(),
    Suspension_Detalle: deleteField(),
    Suspension_Desde: deleteField(),
    Suspension_Por: deleteField(),
    Num_Eventos: numero,
    // Si el bloqueo detenía el SLA, se guarda la parada con horas del servidor (RD-110); con otra suspensión no se añade nada.
    ...paradaDeSlaAlReanudar(ticket, numero, serverTimestamp()),
  });
  lote.set(doc(db, COLECCIONES.AUDITORIA_TICKETS, `${ticket.id}_e${numero}`), {
    idCuenta: ticket.idCuenta,
    ID_Ticket: ticket.id,
    Tipo: 'REANUDACION',
    Actor_UID: uid,
    Actor_Nombre: sanearTexto(tecnico.nombre, 80),
    Motivo_Codigo: ticket.Suspension_Motivo,
    Creado_En: serverTimestamp(),
  });
  return lote.commit();
};

/**
 * Capa de evidencia intercambiable (RD-020). Cada controlador recibe la imagen ya reducida y devuelve:
 *  · `referencia`: lo que se guarda en `Evidencia_Foto_Final` del ticket (RN-301);
 *  · `escribirEn(lote)`: lo que el controlador añade al lote del cierre (nada, si el archivo ya se subió).
 * El de piloto guarda la imagen en `evidencias_tickets/{ticket}` (Spark, sin costo). El de Storage
 * (plan Blaze) se añade aquí en el Paso 3.3 · 1D sin tocar `cerrarTarea` ni la interfaz.
 */
const controladoresEvidencia = {
  firestore: {
    preparar: async ({ ticket, evidencia, uid }) => ({
      referencia: {
        Controlador: 'firestore',
        Ruta: `${COLECCIONES.EVIDENCIAS_TICKETS}/${ticket.id}`,
        Mime: evidencia.mime,
        Bytes: evidencia.bytes,
        ...(Number.isInteger(evidencia.ancho) ? { Ancho: evidencia.ancho } : {}),
        ...(Number.isInteger(evidencia.alto) ? { Alto: evidencia.alto } : {}),
      },
      escribirEn: (lote) => lote.set(doc(db, COLECCIONES.EVIDENCIAS_TICKETS, ticket.id), {
        idCuenta: ticket.idCuenta,
        ID_Ticket: ticket.id,
        Tipo: 'FINAL',
        Mime: evidencia.mime,
        Datos: evidencia.datos,
        Bytes: evidencia.bytes,
        ...(Number.isInteger(evidencia.ancho) ? { Ancho: evidencia.ancho } : {}),
        ...(Number.isInteger(evidencia.alto) ? { Alto: evidencia.alto } : {}),
        Subido_Por: uid,
        Subido_En: serverTimestamp(),
      }),
    }),
  },
};

/**
 * Lectura de la foto del cierre, por controlador (solo administradores de la cuenta, lo exigen las reglas).
 * Devuelve `{ mime, datos }` (base64 sin prefijo) o `null` si no existe. Un controlador aún no disponible
 * lanza un error con código `controlador-no-disponible`.
 */
const lectoresEvidencia = {
  firestore: async (referencia) => {
    const instantanea = await getDoc(doc(db, referencia.Ruta));
    if (!instantanea.exists()) return null;
    const { Mime: mime, Datos: datos } = instantanea.data();
    return mime && datos ? { mime, datos } : null;
  },
};

export const leerEvidenciaFinal = async (referencia) => {
  if (!referencia?.Ruta) return null;
  const lector = lectoresEvidencia[referencia.Controlador];
  if (!lector) {
    const error = new Error('CONTROLADOR_NO_DISPONIBLE');
    error.code = 'controlador-no-disponible';
    throw error;
  }
  return lector(referencia);
};

/** Controlador activo: `VITE_EVIDENCIA_CONTROLADOR` (por defecto el de piloto, que funciona en Spark). */
const CONTROLADOR_EVIDENCIA = controladoresEvidencia[import.meta.env.VITE_EVIDENCIA_CONTROLADOR] ?? controladoresEvidencia.firestore;

/**
 * Servicio en campo (RD-083, RD-084): crea el ticket de un trabajo en las instalaciones de un cliente. Lo hace solo la
 * administración y solo si la empresa activó «Servicios en campo» (las reglas lo exigen igual). Puede nacer ya asignado
 * a un técnico (`tecnico: { id, nombre }`). Es una sola escritura; sin red queda en la cola local de Firestore.
 */
export const crearServicioEnCampo = (datos) => setDoc(
  doc(db, COLECCIONES.TICKETS, datos.idTicket),
  armarServicioCampo(datos, { ahora: serverTimestamp, aMarca: (fecha) => Timestamp.fromDate(fecha) }),
);

/**
 * Módulo 3 · «Cerrar tarea» (Paso 3.3, RN-301 y RN-401). Lote atómico:
 *  1. el ticket pasa a «Cerrado» con `Cerrado_En` (hora del servidor), `Cerrado_Por`, la referencia a la
 *     evidencia (obligatoria) y, si se indicó, la causa de la falla;
 *  2. el controlador de evidencia añade la imagen (piloto: documento aparte);
 *  3. `Num_Eventos` avanza uno y el registro inmutable `{ticket}_e{n}` de tipo CIERRE viaja en el mismo lote;
 *  4. si el ticket tiene etiqueta QR, se libera el cerrojo RN-101.
 * Las reglas exigen que todo coincida. `declaradoEn` (opcional) es la hora del dispositivo y se envía solo si
 * el cierre se hizo sin conexión: el servidor sella `Cerrado_En` al sincronizar y esa es la hora oficial.
 * Sin red, Firestore deja el lote en su cola local y lo envía al reconectar (cola persistente, ver `db`).
 */
export const cerrarTarea = async ({ ticket, tecnico, uid, causa, evidencia, declaradoEn }) => {
  const numero = (ticket.Num_Eventos ?? 0) + 1;
  const { referencia, escribirEn } = await CONTROLADOR_EVIDENCIA.preparar({ ticket, evidencia, uid });
  const lote = writeBatch(db);
  lote.update(doc(db, COLECCIONES.TICKETS, ticket.id), {
    Estado: 'Cerrado',
    Cerrado_En: serverTimestamp(),
    Cerrado_Por: uid,
    ...(declaradoEn ? { Cerrado_Declarado_En: Timestamp.fromDate(declaradoEn) } : {}),
    Evidencia_Foto_Final: referencia,
    ...(causa ? { Causa_Falla: causa } : {}),
    Num_Eventos: numero,
  });
  escribirEn(lote);
  lote.set(doc(db, COLECCIONES.AUDITORIA_TICKETS, `${ticket.id}_e${numero}`), {
    idCuenta: ticket.idCuenta,
    ID_Ticket: ticket.id,
    Tipo: 'CIERRE',
    Actor_UID: uid,
    Actor_Nombre: sanearTexto(tecnico.nombre, 80),
    Motivo_Codigo: causa || 'NO_INDICADA',
    Creado_En: serverTimestamp(),
  });
  // Un ticket sin etiqueta no tiene cerrojo que liberar.
  if (ticket.ID_QR) lote.delete(doc(db, COLECCIONES.TICKETS_ACTIVOS, ticket.ID_QR));
  return lote.commit();
};

/**
 * Prioridad · La administración cambia el impacto de un ticket (abierto o en curso). Quien reporta no
 * lo elige: todo reporte nace «Medio». El contador `Num_Cambios_Impacto` avanza uno y el registro
 * inmutable `{ticket}_i{n}` (quién, cuándo, de qué a qué) viaja en el mismo lote; las reglas exigen
 * que ambos coincidan y que la hora sea la del servidor (RN-401).
 */
export const cambiarImpactoTicket = ({ ticket, impacto, uid, nombre }) => {
  const numero = (ticket.Num_Cambios_Impacto ?? 0) + 1;
  const lote = writeBatch(db);
  lote.update(doc(db, COLECCIONES.TICKETS, ticket.id), { Impacto: impacto, Num_Cambios_Impacto: numero });
  lote.set(doc(db, COLECCIONES.AUDITORIA_TICKETS, `${ticket.id}_i${numero}`), {
    idCuenta: ticket.idCuenta,
    ID_Ticket: ticket.id,
    Tipo: 'IMPACTO',
    Actor_UID: uid,
    Actor_Nombre: sanearTexto(nombre, 80),
    Impacto_Anterior: ticket.Impacto,
    Impacto_Nuevo: impacto,
    Creado_En: serverTimestamp(),
  });
  return lote.commit();
};

/** Enlaza a un técnico anterior (que solo guardaba el nombre) con su especialidad por ID (queda como la principal). */
export const vincularEspecialidadTecnico = (idTecnico, idEspecialidad) =>
  conLimiteDeTiempo(updateDoc(doc(db, COLECCIONES.PERSONAL, idTecnico), {
    ID_Especialidad: idEspecialidad,
    ID_Especialidades: [idEspecialidad],
  }));

/**
 * Corrige los datos de ubicación de una etiqueta. El identificador (y por tanto el código
 * impreso) no cambia; las reglas del servidor impiden tocar cualquier otro campo.
 */
export const actualizarUbicacionQR = (idQR, datos) =>
  conLimiteDeTiempo(
    updateDoc(doc(db, COLECCIONES.UBICACIONES_QR, idQR), {
      ...datos,
      Actualizado_En: serverTimestamp(),
    }),
  );

/**
 * Elimina una etiqueta. Las reglas rechazan la baja si el QR tiene un reporte activo
 * (RN-101): primero hay que cerrar o cancelar ese ticket.
 */
export const eliminarUbicacionQR = (idQR) =>
  conLimiteDeTiempo(deleteDoc(doc(db, COLECCIONES.UBICACIONES_QR, idQR)));

/**
 * Cierre de sesión seguro. La caché offline (IndexedDB) y los borradores locales
 * contienen datos operativos de la cuenta: en un equipo compartido no pueden
 * sobrevivir al cierre. Tras purgar se recarga en /login para reiniciar el SDK.
 */
export const cerrarSesionSegura = async () => {
  // Marca el cierre como voluntario: el Login no debe mostrar el aviso de
  // sesión expirada (RN-001) a quien acaba de salir por decisión propia.
  try {
    sessionStorage.setItem('fixent_cierre_voluntario', '1');
  } catch (error) {
    console.error('[Fixent][Sesión] No se pudo registrar el cierre voluntario:', error);
  }

  await signOut(auth);

  try {
    localStorage.removeItem('fixent_draft_tecnico');
  } catch (error) {
    console.error('[Fixent][Sesión] No se pudo limpiar el borrador local:', error);
  }

  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch (error) {
    console.error('[Fixent][Sesión] No se pudo purgar la caché offline:', error);
  }

  window.location.replace('/login');
};
