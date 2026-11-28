// Cierre de una tarea (Módulo 3 · Paso 3.3). Reglas que la interfaz necesita para guiar al técnico; el
// blindaje real vive en firestore.rules (`cierreTecnicoValido`), que repite estas mismas listas.

/**
 * Causa de la falla (opcional al cerrar). Es distinta de la categoría (el síntoma) y alimenta la
 * reincidencia. Lista inicial propuesta en RD-085 (b6); no es un estándar y se ajusta con clientes.
 */
export const CAUSAS_FALLA = [
  'DESGASTE_NORMAL',
  'MAL_USO',
  'INSTALACION_DISENO',
  'FALTA_MANTENIMIENTO',
  'CAUSA_EXTERNA',
  'GOLPE_VANDALISMO',
  'NO_DETERMINADA',
  'OTRA',
];

/** Código que la bitácora guarda cuando el técnico no indica causa. */
export const CAUSA_NO_INDICADA = 'NO_INDICADA';

export const esCausaValida = (causa) => CAUSAS_FALLA.includes(causa);

/**
 * ¿Se puede cerrar este ticket ahora? Devuelve `null` si sí, o el motivo:
 *  · `noEnCurso`: solo se cierra una tarea «En Progreso»;
 *  · `suspendida`: una tarea pausada o bloqueada se reanuda primero (igual que en las reglas).
 */
export const motivoNoCerrable = (ticket) => {
  if (!ticket || ticket.Estado !== 'En Progreso') return 'noEnCurso';
  if (ticket.Suspension_Tipo) return 'suspendida';
  return null;
};

/** Texto visible de cada causa, en español e inglés (misma lista que `CAUSAS_FALLA`; lo verifica una prueba). */
export const ETIQUETAS_CAUSA = {
  es: {
    DESGASTE_NORMAL: 'Desgaste normal',
    MAL_USO: 'Mal uso',
    INSTALACION_DISENO: 'Instalación o diseño',
    FALTA_MANTENIMIENTO: 'Falta de mantenimiento',
    CAUSA_EXTERNA: 'Causa externa',
    GOLPE_VANDALISMO: 'Golpe o vandalismo',
    NO_DETERMINADA: 'No determinada',
    OTRA: 'Otra',
    [CAUSA_NO_INDICADA]: 'Sin indicar',
  },
  en: {
    DESGASTE_NORMAL: 'Normal wear',
    MAL_USO: 'Misuse',
    INSTALACION_DISENO: 'Installation or design',
    FALTA_MANTENIMIENTO: 'Lack of maintenance',
    CAUSA_EXTERNA: 'External cause',
    GOLPE_VANDALISMO: 'Impact or vandalism',
    NO_DETERMINADA: 'Undetermined',
    OTRA: 'Other',
    [CAUSA_NO_INDICADA]: 'Not specified',
  },
};

/** Etiqueta de una causa en el idioma pedido; un código desconocido se muestra tal cual. */
export const etiquetaCausa = (codigo, idioma) => (ETIQUETAS_CAUSA[idioma] ?? ETIQUETAS_CAUSA.es)[codigo] ?? codigo;
