// Servicio en campo (RD-083, RD-084): trabajo en las instalaciones de un cliente, no en una sede de la empresa.
// Es un ticket más, con `Tipo: 'SERVICIO_CAMPO'`, `Cliente`, `Direccion` y, si se agenda, `Programado_Para`; sin etiqueta QR
// ni ubicación manual. Este módulo reúne lo que la interfaz y la escritura comparten con `reporteServicioCampoValido`
// (firestore.rules), que repite los mismos límites: una prueba comprueba que no se separen. Sin Firebase ni navegador.

import { sanearTexto } from './ubicacionQR.js';
import { cubreEspecialidad } from './especialidadesTecnico.js';

export const TIPO_SERVICIO_CAMPO = 'SERVICIO_CAMPO';

export const LIMITES_SERVICIO = { cliente: 80, direccion: 160, descripcionMin: 10, descripcionMax: 500, reportante: 80 };

// Las reglas aceptan la hora programada de 1 día atrás a 365 días adelante (medidas con la hora del servidor). La interfaz es
// un poco más estricta (23 horas y 364 días) para que la diferencia entre el reloj del dispositivo y el del servidor no
// convierta un dato aceptado en pantalla en uno rechazado por las reglas.
export const MARGEN_ATRAS_MS = 23 * 3600000;
export const MARGEN_ADELANTE_MS = 364 * 86400000;

export const IMPACTOS_SERVICIO = ['Bajo', 'Medio', 'Alto', 'Crítico'];
export const IMPACTO_SERVICIO_INICIAL = 'Medio';

/** Errores de validación que la interfaz traduce (español e inglés). */
export const ERRORES_SERVICIO = ['sinCliente', 'sinDireccion', 'descripcionCorta', 'fechaInvalida', 'fechaFueraDeRango'];

export const esServicioEnCampo = (ticket) => ticket?.Tipo === TIPO_SERVICIO_CAMPO;

const esFechaValida = (valor) => valor instanceof Date && !Number.isNaN(valor.getTime());

/**
 * Valida los datos del formulario. `programadoPara` es opcional (null o undefined = sin hora). Devuelve la lista de errores;
 * vacía si todo está bien.
 */
export const validarServicio = ({ cliente, direccion, descripcion, programadoPara }, ahora = Date.now()) => {
  const errores = [];
  if (sanearTexto(String(cliente ?? ''), LIMITES_SERVICIO.cliente).length === 0) errores.push('sinCliente');
  if (sanearTexto(String(direccion ?? ''), LIMITES_SERVICIO.direccion).length === 0) errores.push('sinDireccion');
  if (String(descripcion ?? '').trim().length < LIMITES_SERVICIO.descripcionMin) errores.push('descripcionCorta');
  if (programadoPara !== null && programadoPara !== undefined) {
    if (!esFechaValida(programadoPara)) errores.push('fechaInvalida');
    else {
      const ms = programadoPara.getTime();
      if (ms < ahora - MARGEN_ATRAS_MS || ms > ahora + MARGEN_ADELANTE_MS) errores.push('fechaFueraDeRango');
    }
  }
  return errores;
};

/**
 * Arma el documento del ticket de servicio. `marcas` aporta lo que solo Firebase sabe hacer, para poder probar esto sin él:
 *  · `ahora()`: la marca de la hora del servidor (`serverTimestamp()`);
 *  · `aMarca(fecha)`: convierte una fecha en una marca de Firestore (`Timestamp.fromDate`).
 * `tecnico` (opcional) = `{ id, nombre }`; `categoria` (opcional) = `{ id, nombre }`; `uid` es quien crea (administración).
 */
export const armarServicioCampo = ({
  idTicket, idCuenta, uid, cliente, direccion, descripcion, programadoPara, impacto, categoria, tecnico, reportante,
}, marcas) => {
  const clienteLimpio = sanearTexto(String(cliente ?? ''), LIMITES_SERVICIO.cliente);
  const reportanteLimpio = sanearTexto(String(reportante ?? ''), LIMITES_SERVICIO.reportante);
  return {
    ID_Ticket: idTicket,
    Titulo_Autogenerado: clienteLimpio,
    Estado: 'Abierto',
    Impacto: IMPACTOS_SERVICIO.includes(impacto) ? impacto : IMPACTO_SERVICIO_INICIAL,
    Descripcion: String(descripcion ?? '').trim().slice(0, LIMITES_SERVICIO.descripcionMax),
    Origen: 'MANUAL',
    idCuenta,
    Creado_En: marcas.ahora(),
    Tipo: TIPO_SERVICIO_CAMPO,
    Cliente: clienteLimpio,
    Direccion: sanearTexto(String(direccion ?? ''), LIMITES_SERVICIO.direccion),
    ...(reportanteLimpio ? { Reportante_Nombre: reportanteLimpio } : {}),
    ...(esFechaValida(programadoPara) ? { Programado_Para: marcas.aMarca(programadoPara) } : {}),
    ...(categoria?.id ? { ID_Categoria_Falla: categoria.id, Categoria_Nombre: categoria.nombre } : {}),
    ...(tecnico?.id ? {
      ID_Tecnico: tecnico.id,
      Tecnico_Nombre: sanearTexto(String(tecnico.nombre ?? ''), 80),
      Asignado_En: marcas.ahora(),
      Asignado_Por: uid,
      Origen_Asignacion: 'MANUAL',
    } : {}),
  };
};

/**
 * Lee la fecha y la hora que escribe la persona (los valores de `<input type="date">` y `<input type="time">`:
 * «2026-12-03» y «14:30», en la hora local del dispositivo). Devuelve el estado y, si está completa y existe, la fecha:
 *  · `vacio`: no escribió ninguna de las dos (el servicio queda sin hora);
 *  · `sinHora` / `sinFecha`: escribió solo una;
 *  · `invalido`: no existe (por ejemplo, 30 de febrero);
 *  · `ok`: `fecha` es un Date.
 */
export const leerProgramado = (fecha, hora) => {
  const dia = String(fecha ?? '').trim();
  const momento = String(hora ?? '').trim();
  if (!dia && !momento) return { estado: 'vacio', fecha: null };
  if (!momento) return { estado: 'sinHora', fecha: null };
  if (!dia) return { estado: 'sinFecha', fecha: null };
  const partesDia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  const partesHora = /^(\d{2}):(\d{2})$/.exec(momento);
  if (!partesDia || !partesHora) return { estado: 'invalido', fecha: null };
  const [anio, mes, diaMes] = partesDia.slice(1).map(Number);
  const [horas, minutos] = partesHora.slice(1).map(Number);
  const resultado = new Date(anio, mes - 1, diaMes, horas, minutos, 0, 0);
  const coincide = resultado.getFullYear() === anio && resultado.getMonth() === mes - 1 && resultado.getDate() === diaMes
    && resultado.getHours() === horas && resultado.getMinutes() === minutos;
  return coincide ? { estado: 'ok', fecha: resultado } : { estado: 'invalido', fecha: null };
};

/**
 * Técnicos a quienes la administración puede dar un servicio: solo los activos. Con una especialidad elegida, primero van
 * quienes la trabajan (`propios`) y después el resto (`otros`: firmarán el descargo SST al iniciar, RN-302); sin ella, todos
 * son `propios`. Cada grupo va ordenado por nombre.
 */
export const tecnicosParaServicio = (personal, especialidad = null) => {
  const porNombre = (a, b) => String(a.nombre ?? '').localeCompare(String(b.nombre ?? ''));
  const activos = (Array.isArray(personal) ? personal : []).filter((p) => (p.rol || 'tecnico') === 'tecnico' && p.estado === 'Activo');
  if (!especialidad) return { propios: [...activos].sort(porNombre), otros: [] };
  return {
    propios: activos.filter((p) => cubreEspecialidad(p, especialidad)).sort(porNombre),
    otros: activos.filter((p) => !cubreEspecialidad(p, especialidad)).sort(porNombre),
  };
};

/**
 * ¿Puede este técnico marcar «En camino»? (RD-095). Solo en un servicio en campo suyo, todavía «Abierto» y sin marca previa: la marca
 * se hace una vez, antes de llegar. `firestore.rules` (`enCaminoTecnicoValido`) exige lo mismo; esta función solo evita ofrecer
 * un botón que la escritura rechazaría.
 */
export const puedeMarcarEnCamino = (ticket, tecnico) => Boolean(
  tecnico?.id
  && esServicioEnCampo(ticket)
  && ticket.Estado === 'Abierto'
  && ticket.ID_Tecnico === tecnico.id
  && !ticket.En_Camino_En,
);

/** ¿Es un servicio abierto cuyo técnico ya avisó que salió? Es el estado «En camino» que se muestra (no es un estado del ticket). */
export const estaEnCamino = (ticket) => esServicioEnCampo(ticket) && ticket.Estado === 'Abierto' && Boolean(ticket.En_Camino_En);

/** Tipo y código del evento «En camino» en la bitácora `auditoria_tickets` (lo reconocen `eventoEjecucionValido` y `actividadInicio`). */
export const EVENTO_EN_CAMINO = 'EN_CAMINO';

/**
 * Documentos de la marca «En camino»: el cambio del ticket y el registro inmutable `{ticket}_e{n}` de la bitácora, que viajan en
 * un solo lote. `Num_Eventos` avanza uno, como en las pausas y los bloqueos. Las horas las pone el servidor (RN-401): `marcas.ahora()`.
 * Devuelve `{ cambios, idRegistro, registro }`.
 */
export const armarEnCamino = ({ ticket, tecnico, uid }, marcas) => {
  const numero = (ticket.Num_Eventos ?? 0) + 1;
  return {
    cambios: { En_Camino_En: marcas.ahora(), Num_Eventos: numero },
    idRegistro: `${ticket.id}_e${numero}`,
    registro: {
      idCuenta: ticket.idCuenta,
      ID_Ticket: ticket.id,
      Tipo: EVENTO_EN_CAMINO,
      Actor_UID: uid,
      Actor_Nombre: sanearTexto(String(tecnico?.nombre ?? ''), 80),
      Motivo_Codigo: EVENTO_EN_CAMINO,
      Creado_En: marcas.ahora(),
    },
  };
};
