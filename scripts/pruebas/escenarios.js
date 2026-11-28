// Escenarios de tickets para revisar a mano cómo se ve y se comporta la aplicación en casos límite (RD-068). Es un
// catálogo de casos para el mismo plan de `planPruebas.js`: cada ticket lleva un rótulo `[Exx]` al inicio de su descripción
// que dice qué se está probando. Se siembra con `scripts/sembrarEscenarios.js`, solo en el proyecto de desarrollo, con su
// propia marca de lote (se limpia sin tocar los datos de `sembrarPruebas.js`).
//
// Qué cubre: los cuatro impactos; el tiempo de respuesta (SLA) en plazo, vencido hace horas y vencido hace días, y sin
// especialidad (sin SLA); abiertos sin técnico y con técnico (asignación manual y automática); en progreso; pausas y
// bloqueos con todos sus motivos y con detalles cortos y de 300 caracteres; seguimientos con pocos y con muchos eventos
// (más de tres, para ver «Ver seguimiento completo» y su lista con scroll); textos muy cortos y muy largos (con una
// palabra de 70 letras sin espacios); cancelados con justificación corta y de 300 caracteres; y tickets de otros días,
// meses y años (hasta 450 días atrás). Los tickets «Cerrado» no se generan: hasta el Paso 3.3 nada los escribe.

import { A, C, P, dia, hoy } from './planPruebas.js';

export const MARCA_ESCENARIOS = 'sembrarEscenarios-v1';
/** El proyecto de producción: nunca se escribe desde este script, ni con opciones. */
export const PROYECTO_PRODUCCION = 'fixent-b6102';

const repetir = (texto, longitud) => texto.repeat(Math.ceil(longitud / texto.length)).slice(0, longitud);
const PALABRA_LARGA = 'x'.repeat(70);
const DETALLE_300 = repetir('El proveedor confirmó la entrega del repuesto para la próxima semana y el acceso al área sigue restringido. ', 300).trim();
const DESCRIPCION_LARGA = `${repetir('La unidad presenta una falla repetida que se ve en toda la zona y afecta a varias personas durante el turno. ', 330).trim()} ${PALABRA_LARGA} ${repetir('Se pide revisión completa del equipo y de sus conexiones. ', 80).trim()}`;
const JUSTIFICACION_300 = repetir('Se confirmó con el área que el reporte corresponde a otro equipo y que ya fue atendido por el proveedor. ', 300).trim();

export const CASOS_ESCENARIOS = [
  // ---- Impacto y tiempo de respuesta (General = 24 h, Incendios = 4 h).
  hoy(25, A({ escenario: 'E01 impacto Bajo, SLA en plazo, sin técnico', impacto: 'Bajo', especialidad: 'General', origen: 'QR_PUBLICO' })),
  hoy(30, A({ escenario: 'E02 impacto Medio, SLA en plazo', impacto: 'Medio', especialidad: 'Incendios', origen: 'QR_PUBLICO' })),
  hoy(15, A({ escenario: 'E03 impacto Alto, sin técnico', impacto: 'Alto', especialidad: 'Incendios', origen: 'MANUAL' })),
  hoy(340, A({ escenario: 'E04 impacto Crítico, SLA vencido hace horas', impacto: 'Crítico', especialidad: 'Incendios', origen: 'QR_PUBLICO' })),
  dia(4, 9, A({ escenario: 'E05 SLA vencido hace días', impacto: 'Alto', especialidad: 'General', origen: 'QR_PUBLICO' })),
  hoy(45, A({ escenario: 'E06 sin especialidad: sin tiempo de respuesta', impacto: 'Medio', espec: 'sin', origen: 'QR_PUBLICO' })),
  // ---- Asignación.
  hoy(120, A({ escenario: 'E07 abierto con técnico, asignación manual', impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'MANUAL', asig: 20 })),
  hoy(90, A({ escenario: 'E08 abierto con técnico, asignación automática', impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 2 })),
  // ---- En progreso.
  hoy(200, P({ escenario: 'E09 en progreso al día', impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30 })),
  dia(1, 8, P({ escenario: 'E10 en progreso con muchos eventos (5 pausas reanudadas)', impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 3, ini: 20, ciclos: 5 })),
  // ---- Pausas.
  hoy(300, P({ escenario: 'E11 pausa por descanso', impacto: 'Bajo', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30, suspension: 'PAUSA', motivo: 'DESCANSO', susp: 120 })),
  hoy(310, P({ escenario: 'E12 pausa por cambio de turno', impacto: 'Medio', espec: 'cubierta', origen: 'MANUAL', asignacion: 'MANUAL', asig: 5, ini: 30, suspension: 'PAUSA', motivo: 'CAMBIO_TURNO', susp: 150 })),
  hoy(320, P({ escenario: 'E13 pausa por otra urgencia', impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30, suspension: 'PAUSA', motivo: 'OTRA_URGENCIA', susp: 160 })),
  hoy(330, P({ escenario: 'E14 pausa «otro motivo» con detalle corto', impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30, suspension: 'PAUSA', motivo: 'OTRO', detalle: 'Regreso en media hora.', susp: 170 })),
  dia(1, 9, P({ escenario: 'E15 pausa «otro motivo» con detalle de 300 caracteres', impacto: 'Bajo', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30, suspension: 'PAUSA', motivo: 'OTRO', detalle: DETALLE_300, susp: 200 })),
  // ---- Bloqueos.
  hoy(330, P({ escenario: 'E16 bloqueo por falta de repuesto', impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30, suspension: 'BLOQUEO', motivo: 'FALTA_REPUESTO', detalle: 'Falta la válvula de media pulgada; llega mañana.', susp: 100 })),
  hoy(335, P({ escenario: 'E17 bloqueo por acceso restringido', impacto: 'Medio', espec: 'cubierta', origen: 'MANUAL', asignacion: 'MANUAL', asig: 5, ini: 30, suspension: 'BLOQUEO', motivo: 'ACCESO_RESTRINGIDO', detalle: 'El área está cerrada hasta que llegue quien tiene la llave.', susp: 110 })),
  hoy(340, P({ escenario: 'E18 bloqueo por espera de un tercero', impacto: 'Crítico', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30, suspension: 'BLOQUEO', motivo: 'ESPERA_TERCERO', detalle: 'Se espera la visita del proveedor para revisar el equipo.', susp: 120 })),
  hoy(345, P({ escenario: 'E19 bloqueo por espera de aprobación', impacto: 'Bajo', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30, suspension: 'BLOQUEO', motivo: 'ESPERA_APROBACION', detalle: 'Esperando la aprobación de compra del repuesto.', susp: 130 })),
  hoy(350, P({ escenario: 'E20 bloqueo por condición insegura', impacto: 'Crítico', espec: 'cubierta', origen: 'MANUAL', asignacion: 'MANUAL', asig: 5, ini: 30, suspension: 'BLOQUEO', motivo: 'CONDICION_INSEGURA', detalle: 'Hay cables expuestos en el tablero; no se puede intervenir sin apagar la zona.', susp: 140 })),
  dia(1, 10, P({ escenario: 'E21 bloqueo con detalle de 300 caracteres', impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 5, ini: 30, suspension: 'BLOQUEO', motivo: 'ESPERA_TERCERO', detalle: DETALLE_300, susp: 220 })),
  dia(2, 8, P({ escenario: 'E22 bloqueo tras 3 pausas reanudadas (muchos eventos)', impacto: 'Crítico', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 3, ini: 20, ciclos: 3, suspension: 'BLOQUEO', motivo: 'FALTA_REPUESTO', detalle: 'Se agotó el repuesto de reserva; hay que pedirlo.', susp: 150 })),
  // ---- Cancelados.
  hoy(260, C({ escenario: 'E23 cancelado, justificación corta', impacto: 'Bajo', espec: 'cualquiera', origen: 'MANUAL', canc: 30, justificacion: 'Reporte duplicado.' })),
  dia(1, 12, C({ escenario: 'E24 cancelado, justificación de 300 caracteres', impacto: 'Medio', espec: 'cualquiera', origen: 'MANUAL', canc: 45, justificacion: JUSTIFICACION_300 })),
  // ---- Textos.
  hoy(60, A({ escenario: 'E25 textos muy largos', impacto: 'Medio', espec: 'cubierta', origen: 'MANUAL', equipo: `Equipo con un nombre larguísimo ${PALABRA_LARGA}`, descripcion: DESCRIPCION_LARGA })),
  hoy(70, A({ impacto: 'Bajo', espec: 'cubierta', origen: 'MANUAL', equipo: 'Bomba', descripcion: 'No enciende' })), // E26: textos muy cortos (sin rótulo para no alargarlos)
  hoy(80, A({ escenario: 'E27 equipo con etiqueta QR y nombre largo', impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', equipo: `Compresor ${PALABRA_LARGA}` })),
  // ---- Otros días, meses y años.
  dia(45, 10, A({ escenario: 'E28 abierto hace 45 días', impacto: 'Medio', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'MANUAL', asig: 60 })),
  dia(120, 9, P({ escenario: 'E29 en progreso hace 120 días', impacto: 'Alto', espec: 'cubierta', origen: 'QR_PUBLICO', asignacion: 'AUTO', asig: 4, ini: 80 })),
  dia(400, 14, A({ escenario: 'E30 abierto de hace más de un año', impacto: 'Bajo', espec: 'descubierta', origen: 'QR_PUBLICO' })),
  dia(450, 11, C({ escenario: 'E31 cancelado de hace más de un año', impacto: 'Medio', espec: 'cualquiera', origen: 'MANUAL', canc: 90, justificacion: 'Se resolvió fuera del sistema.' })),
];

/**
 * Proyecto sobre el que se puede sembrar escenarios: solo el de desarrollo (alias `desarrollo` de `.firebaserc`) o un
 * proyecto de emulador (`demo-…`). Rechaza producción aunque se pase su identificador o un alias que apunte a él, y no
 * existe opción para saltarse esto.
 */
export const resolverProyectoDeEscenarios = (valor, proyectos = {}) => {
  if (!valor) throw new Error(`Indica el proyecto con --proyecto desarrollo.${proyectos.desarrollo ? ` (desarrollo = ${proyectos.desarrollo})` : ''}`);
  const id = proyectos[valor] ?? valor;
  if (id === PROYECTO_PRODUCCION || id === proyectos.produccion || id === proyectos.default) {
    throw new Error(`«${valor}» es el proyecto de producción (${id}). Los escenarios de prueba solo se escriben en desarrollo y este script no tiene opción para saltarse la regla.`);
  }
  const esEmulador = id.startsWith('demo-');
  if (!esEmulador && proyectos.desarrollo && id !== proyectos.desarrollo) {
    throw new Error(`Solo se permite el proyecto de desarrollo (${proyectos.desarrollo}); «${valor}» (${id}) no lo es.`);
  }
  return { id };
};
