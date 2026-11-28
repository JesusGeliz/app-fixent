import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineString } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { obtenerProveedorCorreo, secretosDeCorreo } from './correo/proveedor.js';
import { ErrorCorreo } from './correo/errores.js';
import { OPCIONES_BASE } from './opciones.js';
import { plantillaInvitacion, normalizarIdioma } from './correo/plantillas.js';

if (!getApps().length) initializeApp();

const URL_APP = defineString('URL_APP', { default: 'http://localhost:5173' });
const MAIL_FROM = defineString('MAIL_FROM', { default: 'Fixent <onboarding@resend.dev>' });

// Contrato de colecciones (espejo de COLECCIONES en src/firebase.js).
const COL = {
  CUENTAS: 'cuentas',
  USUARIOS: 'usuarios',
  PERSONAL: 'tecnicos',
  REGISTRO_CORREOS: 'registro_correos',
  LIMITES: 'limites_invitacion',
};

const ROLES_ADMIN = ['administrador', 'socio'];
// «Administrador principal» = rol 'socio' (código histórico): se crea al fundar la empresa, nunca se invita.
const ROLES_INVITABLES = ['tecnico', 'empleado', 'administrador'];
const ESTADOS = ['Activo', 'Inactivo'];
const MAX_INVITACIONES_POR_HORA = 20;
// Un técnico puede tener varias especialidades (espejo de MAX_ESPECIALIDADES_TECNICO en src/utils/especialidadesTecnico.js
// y del tope de firestore.rules).
const MAX_ESPECIALIDADES_TECNICO = 5;
// Sede base del técnico (RD-104): texto de hasta 40 caracteres, como la sede de una etiqueta (espejo de SEDE_BASE_MAX en
// src/utils/asignacionPorSede.js y del tope de firestore.rules). Opcional: vacía significa «todas las sedes».
const MAX_SEDE_BASE = 40;
const REGEX_CORREO = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const sanear = (valor, limite) =>
  String(valor ?? '').replace(/\p{Cc}/gu, '').replace(/\s+/g, ' ').trim().slice(0, limite);

// Identificadores de especialidad recibidos: texto corto, sin repetidos y sin pasar el máximo.
const normalizarIdsEspecialidad = (lista) => {
  const ids = [...new Set((Array.isArray(lista) ? lista : []).map((id) => sanear(id, 40)).filter(Boolean))];
  if (ids.length > MAX_ESPECIALIDADES_TECNICO) {
    throw new HttpsError('invalid-argument', 'Demasiadas especialidades.', { codigo: 'especialidades-demasiadas' });
  }
  return ids;
};

const nombreSeguroEncabezado = (valor) => sanear(valor, 60).replace(/["<>\\,;:@]/g, '');

const direccionDeRemitente = (remitente) => remitente.match(/<([^>]+)>/)?.[1] ?? remitente.trim();

const construirRemitente = (empresa) => {
  const visible = nombreSeguroEncabezado(empresa) || 'Fixent';
  return `"${visible} vía Fixent" <${direccionDeRemitente(MAIL_FROM.value())}>`;
};

const validarEntrada = (datos) => {
  const nombre = sanear(datos?.nombre, 80);
  const email = sanear(datos?.email, 120).toLowerCase();
  const rol = datos?.rol ?? 'tecnico';
  const estado = datos?.estado ?? 'Activo';

  if (nombre.length < 2) throw new HttpsError('invalid-argument', 'Nombre inválido.', { codigo: 'nombre-invalido' });
  if (!REGEX_CORREO.test(email)) throw new HttpsError('invalid-argument', 'Correo inválido.', { codigo: 'correo-invalido' });
  if (!ROLES_INVITABLES.includes(rol)) throw new HttpsError('invalid-argument', 'Rol no permitido.', { codigo: 'rol-invalido' });
  if (!ESTADOS.includes(estado)) throw new HttpsError('invalid-argument', 'Estado no permitido.', { codigo: 'estado-invalido' });

  return {
    nombre,
    email,
    rol,
    estado,
    idsEspecialidad: rol === 'tecnico' ? normalizarIdsEspecialidad(datos?.ID_Especialidades) : [],
    sedeBase: rol === 'tecnico' ? sanear(datos?.sedeBase, MAX_SEDE_BASE) : '',
    departamento: rol === 'empleado' ? sanear(datos?.departamento, 60) : '',
    idioma: normalizarIdioma(datos?.idioma),
  };
};

/**
 * Límite de invitaciones por cuenta y hora. Protege contra abuso de una
 * sesión comprometida y contra costos de envío; la ventana es un documento
 * por (cuenta, hora UTC) incrementado dentro de una transacción.
 */
const consumirCupoDeInvitaciones = async (db, idCuenta) => {
  const ventana = new Date().toISOString().slice(0, 13).replace(/\D/g, '');
  const ref = db.collection(COL.LIMITES).doc(`${idCuenta}_${ventana}`);

  await db.runTransaction(async (tx) => {
    const instantanea = await tx.get(ref);
    const usadas = instantanea.exists ? instantanea.data().usadas : 0;
    if (usadas >= MAX_INVITACIONES_POR_HORA) {
      throw new HttpsError(
        'resource-exhausted',
        'Se alcanzó el límite de invitaciones por hora para esta cuenta.',
        { codigo: 'limite-invitaciones' },
      );
    }
    tx.set(ref, { idCuenta, usadas: usadas + 1, actualizadoEn: FieldValue.serverTimestamp() }, { merge: true });
  });
};

const buscarUsuarioAuth = async (auth, email) => {
  try {
    return await auth.getUserByEmail(email);
  } catch (error) {
    if (error.code === 'auth/user-not-found') return null;
    throw error;
  }
};

/**
 * Alta de personal desde el servidor (Admin SDK).
 *
 *  1. Verifica que quien llama es administrador (principal o no) de la cuenta.
 *  2. Crea la identidad en Auth (sin contraseña) y fija los custom claims.
 *  3. Persiste perfil de sesión y registro del equipo en un lote atómico.
 *  4. Genera el enlace de definición de clave y envía la invitación dedicada.
 *
 * Si el correo ya tiene una invitación pendiente de ESTA cuenta (nunca inició
 * sesión) se reenvía; si ya está activo o pertenece a otra organización se
 * rechaza. Un fallo de envío no deshace el alta: queda registrado y el mismo
 * flujo permite reintentar.
 */
export const invitarPersonal = onCall(
  { ...OPCIONES_BASE, secrets: secretosDeCorreo, timeoutSeconds: 60 },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Se requiere sesión activa.', { codigo: 'sin-sesion' });
    }

    const auth = getAuth();
    const db = getFirestore();
    const uidLlamador = request.auth.uid;

    const perfilSnap = await db.collection(COL.USUARIOS).doc(uidLlamador).get();
    const perfil = perfilSnap.exists ? perfilSnap.data() : null;

    if (!perfil?.idCuenta || !ROLES_ADMIN.includes(perfil.rol)) {
      throw new HttpsError('permission-denied', 'Solo un administrador puede invitar personal.', { codigo: 'sin-permiso' });
    }

    const entrada = validarEntrada(request.data);

    if (entrada.rol === 'administrador' && perfil.rol !== 'socio') {
      throw new HttpsError('permission-denied', 'Solo el administrador principal puede registrar administradores.', { codigo: 'sin-permiso' });
    }

    const idCuenta = perfil.idCuenta;
    const cuentaSnap = await db.collection(COL.CUENTAS).doc(idCuenta).get();
    const empresa = cuentaSnap.exists ? cuentaSnap.data().nombreEmpresa || 'Fixent' : 'Fixent';

    await consumirCupoDeInvitaciones(db, idCuenta);

    // RN-201: cada especialidad enlazada debe existir y pertenecer a la misma empresa (el Admin SDK no pasa por las
    // reglas de Firestore). El nombre que se guarda sale de la matriz, no de lo que mande el navegador.
    const nombresEspecialidad = [];
    for (const idEspecialidad of entrada.idsEspecialidad) {
      const especialidad = await db.collection('matriz_especialidades').doc(idEspecialidad).get();
      if (!especialidad.exists || especialidad.data().idCuenta !== idCuenta) {
        throw new HttpsError('invalid-argument', 'Especialidad no válida.', { codigo: 'especialidad-invalida' });
      }
      nombresEspecialidad.push(especialidad.data().nombre);
    }

    // ------------------------------------------------------------ identidad
    const existente = await buscarUsuarioAuth(auth, entrada.email);
    let uidDestino;
    let idPersonal;
    let reenvio = false;

    if (existente) {
      const registro = await db
        .collection(COL.PERSONAL)
        .where('idCuenta', '==', idCuenta)
        .where('email', '==', entrada.email)
        .limit(1)
        .get();

      const mismaCuenta = !registro.empty && registro.docs[0].data().uidAuth === existente.uid;
      const nuncaInicioSesion = !existente.metadata.lastSignInTime;

      if (!mismaCuenta) {
        throw new HttpsError(
          'already-exists',
          'Ese correo ya está registrado en Fixent y no puede asociarse a esta cuenta.',
          { codigo: 'correo-en-uso' },
        );
      }
      if (!nuncaInicioSesion) {
        throw new HttpsError('already-exists', 'Esta persona ya activó su acceso.', { codigo: 'ya-activo' });
      }

      uidDestino = existente.uid;
      idPersonal = registro.docs[0].id;
      reenvio = true;
    } else {
      const creado = await auth.createUser({
        email: entrada.email,
        displayName: entrada.nombre,
        emailVerified: false,
      });
      uidDestino = creado.uid;

      try {
        await auth.setCustomUserClaims(uidDestino, { rol: entrada.rol, idCuenta });

        const refPersonal = db.collection(COL.PERSONAL).doc();
        idPersonal = refPersonal.id;

        const lote = db.batch();
        lote.set(db.collection(COL.USUARIOS).doc(uidDestino), {
          idCuenta,
          nombre: entrada.nombre,
          email: entrada.email,
          rol: entrada.rol,
          estadoTurno: 'inactivo',
          fechaCreacion: FieldValue.serverTimestamp(),
        });
        lote.set(refPersonal, {
          nombre: entrada.nombre,
          email: entrada.email,
          rol: entrada.rol,
          especialidad: entrada.rol === 'tecnico' ? nombresEspecialidad.join(', ') : 'N/A',
          ID_Especialidades: entrada.idsEspecialidad,
          ID_Especialidad: entrada.idsEspecialidad[0] ?? null,
          sedeBase: entrada.sedeBase,
          departamento: entrada.departamento,
          estado: entrada.estado,
          tickets: 0,
          idCuenta,
          uidAuth: uidDestino,
          invitacionEnviada: false,
          creadoPor: uidLlamador,
          fechaCreacion: FieldValue.serverTimestamp(),
        });
        await lote.commit();
      } catch (error) {
        // Compensación: no dejar una identidad huérfana sin perfil.
        await auth.deleteUser(uidDestino).catch((fallo) =>
          logger.error('[Fixent][Invitación] No se pudo revertir la identidad creada', { uidDestino, fallo: fallo.message }),
        );
        logger.error('[Fixent][Invitación] Fallo al persistir el alta', { idCuenta, error: error.message });
        throw new HttpsError('internal', 'No se pudo completar el alta del colaborador.', { codigo: 'alta-fallida' });
      }
    }

    // ------------------------------------------------------------- correo
    const refRegistro = db.collection(COL.REGISTRO_CORREOS).doc();
    const base = {
      idCuenta,
      tipo: 'invitacion_personal',
      uidDestino,
      idPersonal,
      enviadoPor: uidLlamador,
      reenvio,
      creadoEn: FieldValue.serverTimestamp(),
    };

    let invitacionEnviada = false;
    let motivo = null;
    let detalle = null;

    try {
      const enlace = await auth.generatePasswordResetLink(entrada.email, {
        url: `${URL_APP.value().replace(/\/$/, '')}/login`,
      });

      const { asunto, html, texto } = plantillaInvitacion({
        idioma: entrada.idioma,
        nombre: entrada.nombre,
        empresa,
        rol: entrada.rol,
        enlace,
      });

      const resultado = await obtenerProveedorCorreo().enviar({
        para: entrada.email,
        asunto,
        html,
        texto,
        remitente: construirRemitente(empresa),
        responderA: perfil.email || request.auth.token.email || undefined,
        claveIdempotencia: `invitacion-${refRegistro.id}`,
      });

      invitacionEnviada = true;
      await refRegistro.set({ ...base, estado: 'enviado', proveedor: resultado.proveedor, idMensaje: resultado.idMensaje });
    } catch (error) {
      const esCorreo = error instanceof ErrorCorreo;
      motivo = esCorreo ? error.codigo : 'envio-fallido';
      detalle = sanear(error.message, 200);
      logger.error('[Fixent][Invitación] Fallo de envío', { idCuenta, uidDestino, motivo, estado: esCorreo ? error.estado : null });
      await refRegistro
        .set({ ...base, estado: 'fallido', error: detalle, codigoError: motivo })
        .catch((fallo) => logger.error('[Fixent][Invitación] No se pudo registrar el fallo', { fallo: fallo.message }));
    }

    await db.collection(COL.PERSONAL).doc(idPersonal).update({
      invitacionEnviada,
      ultimaInvitacion: FieldValue.serverTimestamp(),
    });

    return { idPersonal, uidAuth: uidDestino, reenvio, invitacionEnviada, motivo, detalle };
  },
);
