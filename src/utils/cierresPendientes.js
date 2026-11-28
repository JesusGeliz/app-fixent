// Cierres de tarea en cola (Paso 3.3 · 1C). Un cierre hecho sin red, o con red lenta, queda en la cola local de Firestore y
// se envía al reconectar. Mientras tanto el ticket aparece «Cerrado» en este dispositivo (`_pendiente`: tiene escrituras sin
// confirmar). Dos preguntas que la interfaz debe poder responder:
//  · ¿qué cierres siguen por enviar? → `esCierrePendiente`;
//  · ¿el servidor ya los aceptó o los rechazó? → `conciliarCierres`. Si lo rechaza (p. ej. la tarea cambió mientras tanto),
//    Firestore revierte el ticket en silencio y, si la aplicación se recargó, ya no existe ninguna promesa a la que avisar.
// Por eso los cierres vistos en cola se anotan en el almacenamiento local del dispositivo y, al cambiar el ticket, se comparan.
// Todo es puro (sin Firebase ni navegador): el almacén se inyecta, igual que en las pruebas.

import { codigoTicket } from './idCorto.js';

/** Un registro más viejo que esto se descarta: ya no hay nada que confirmar. */
export const MS_VIGENCIA = 7 * 24 * 3600 * 1000;

const clave = (uid) => `fixent:cierres-pendientes:${uid}`;

/** ¿Es un cierre de esta persona que aún no confirmó el servidor? */
export const esCierrePendiente = (ticket, uid) =>
  ticket?._pendiente === true && ticket.Estado === 'Cerrado' && Boolean(uid) && ticket.Cerrado_Por === uid;

/** Lee los registros guardados; ante cualquier fallo del almacén (privado, lleno, corrupto) devuelve una lista vacía. */
export const leerRegistrados = (almacen, uid) => {
  try {
    const datos = JSON.parse(almacen?.getItem(clave(uid)) ?? '[]');
    return Array.isArray(datos) ? datos.filter((r) => r && typeof r.id === 'string' && typeof r.ts === 'number') : [];
  } catch {
    return [];
  }
};

/** Guarda los registros; si el almacén falla se sigue sin ellos (el aviso tras recargar es una ayuda, no una garantía). */
export const guardarRegistrados = (almacen, uid, registros) => {
  try {
    if (registros.length === 0) almacen?.removeItem(clave(uid));
    else almacen?.setItem(clave(uid), JSON.stringify(registros));
  } catch {
    // sin almacenamiento local: no hay nada más que hacer
  }
};

/**
 * Compara lo anotado con el estado actual de los tickets.
 *  · en cola (`_pendiente`) o ausente de la lista → sigue anotado;
 *  · ya sin cola y «Cerrado» por esta persona → confirmado (se borra);
 *  · ya sin cola y con otro estado → rechazado (se borra y se avisa).
 * Los cierres vistos en cola que aún no estaban anotados se anotan ahora.
 * @returns {{ registrados: object[], confirmados: object[], rechazados: object[], pendientes: object[] }}
 */
export const conciliarCierres = ({ registrados, tickets, uid, ahora }) => {
  const porId = new Map(tickets.map((t) => [t.id, t]));
  const pendientes = tickets.filter((t) => esCierrePendiente(t, uid));
  const siguen = new Map();
  const confirmados = [];
  const rechazados = [];
  for (const registro of registrados) {
    if (ahora - registro.ts > MS_VIGENCIA) continue;
    const ticket = porId.get(registro.id);
    if (!ticket || ticket._pendiente === true) siguen.set(registro.id, registro);
    else if (ticket.Estado === 'Cerrado' && ticket.Cerrado_Por === uid) confirmados.push(registro);
    else rechazados.push(registro);
  }
  for (const ticket of pendientes) {
    if (!siguen.has(ticket.id)) siguen.set(ticket.id, { id: ticket.id, codigo: codigoTicket(ticket), ts: ahora });
  }
  return { registrados: [...siguen.values()], confirmados, rechazados, pendientes };
};

const TEXTOS = {
  es: {
    okUno: 'Cierre enviado', okVarios: 'Cierres enviados',
    okMensajeUno: (c) => `La tarea ${c} quedó registrada con la hora del servidor.`,
    okMensajeVarios: (n) => `${n} tareas quedaron registradas con la hora del servidor.`,
    errUno: 'No se pudo enviar el cierre', errVarios: 'No se pudieron enviar los cierres',
    errMensajeUno: (c) => `La tarea ${c} no quedó cerrada. Revisa la lista y ciérrala de nuevo si sigue en progreso.`,
    errMensajeVarios: (lista) => `Estas tareas no quedaron cerradas: ${lista}. Revisa la lista y ciérralas de nuevo si siguen en progreso.`,
    ahora: 'Justo ahora',
  },
  en: {
    okUno: 'Closing sent', okVarios: 'Closings sent',
    okMensajeUno: (c) => `Task ${c} was recorded with the server time.`,
    okMensajeVarios: (n) => `${n} tasks were recorded with the server time.`,
    errUno: 'The closing could not be sent', errVarios: 'The closings could not be sent',
    errMensajeUno: (c) => `Task ${c} was not closed. Check the list and close it again if it is still in progress.`,
    errMensajeVarios: (lista) => `These tasks were not closed: ${lista}. Check the list and close them again if they are still in progress.`,
    ahora: 'Just now',
  },
};

/** Avisos (español e inglés) para el resultado de `conciliarCierres`: uno por grupo, con el mismo formato de los toasts del panel. */
export const avisosDeConciliacion = ({ confirmados, rechazados }) => {
  const en = (idioma, ...claves) => claves.map((k) => TEXTOS[idioma][k]);
  const aviso = (tipo, titulo, mensaje) => ({
    tipo,
    titulo: { es: titulo.es, en: titulo.en },
    mensaje: { es: mensaje.es, en: mensaje.en },
    tiempo: { es: TEXTOS.es.ahora, en: TEXTOS.en.ahora },
  });
  const avisos = [];
  if (confirmados.length > 0) {
    const uno = confirmados.length === 1;
    const [tEs, mEs] = en('es', uno ? 'okUno' : 'okVarios', uno ? 'okMensajeUno' : 'okMensajeVarios');
    const [tEn, mEn] = en('en', uno ? 'okUno' : 'okVarios', uno ? 'okMensajeUno' : 'okMensajeVarios');
    const arg = uno ? confirmados[0].codigo : confirmados.length;
    avisos.push(aviso('sistema', { es: tEs, en: tEn }, { es: mEs(arg), en: mEn(arg) }));
  }
  if (rechazados.length > 0) {
    const uno = rechazados.length === 1;
    const [tEs, mEs] = en('es', uno ? 'errUno' : 'errVarios', uno ? 'errMensajeUno' : 'errMensajeVarios');
    const [tEn, mEn] = en('en', uno ? 'errUno' : 'errVarios', uno ? 'errMensajeUno' : 'errMensajeVarios');
    const arg = uno ? rechazados[0].codigo : rechazados.map((r) => r.codigo).join(', ');
    avisos.push(aviso('alerta', { es: tEs, en: tEn }, { es: mEs(arg), en: mEn(arg) }));
  }
  return avisos;
};
