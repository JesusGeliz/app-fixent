// Pausas y bloqueos de una tarea en curso (Módulo 3). Una sola definición para toda la app:
// los códigos de motivo son los que valida `firestore.rules` (suspensionNuevaValida); las
// etiquetas viven aquí en español e inglés. El estado del ticket sigue siendo «En Progreso»
// (DOC2 no define estados nuevos): la suspensión se marca con los campos `Suspension_*`.

export const TIPOS_SUSPENSION = ['PAUSA', 'BLOQUEO'];

export const MOTIVOS_POR_TIPO = {
  PAUSA: ['DESCANSO', 'CAMBIO_TURNO', 'OTRA_URGENCIA', 'OTRO'],
  BLOQUEO: ['FALTA_REPUESTO', 'ACCESO_RESTRINGIDO', 'ESPERA_TERCERO', 'ESPERA_APROBACION', 'CONDICION_INSEGURA', 'OTRO'],
};

export const MINIMO_DETALLE = 10;
export const MAXIMO_DETALLE = 300;

/** El detalle es obligatorio en todo bloqueo y en cualquier pausa por «Otro» (igual que las reglas). */
export const exigeDetalle = (tipo, motivo) => tipo === 'BLOQUEO' || motivo === 'OTRO';

/** Texto como lo guardará el servidor (sin caracteres de control ni espacios repetidos). */
export const limpiarDetalle = (texto) =>
  String(texto || '').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, MAXIMO_DETALLE);

export const detalleValido = (tipo, motivo, texto) => {
  const limpio = limpiarDetalle(texto);
  return exigeDetalle(tipo, motivo) ? limpio.length >= MINIMO_DETALLE : true;
};

export const TEXTOS_SUSPENSION = {
  es: {
    tipos: { PAUSA: 'Pausada', BLOQUEO: 'Bloqueada' },
    tiposAccion: { PAUSA: 'Pausa', BLOQUEO: 'Bloqueo' },
    eventos: { PAUSA: 'Pausada', BLOQUEO: 'Bloqueada', REANUDACION: 'Reanudada' },
    motivos: {
      DESCANSO: 'Descanso o alimentación',
      CAMBIO_TURNO: 'Cambio de turno',
      OTRA_URGENCIA: 'Atiendo otra urgencia',
      FALTA_REPUESTO: 'Falta repuesto o material',
      ACCESO_RESTRINGIDO: 'Sin acceso al área o equipo',
      ESPERA_TERCERO: 'Espera de un tercero o proveedor',
      ESPERA_APROBACION: 'Espera de aprobación',
      CONDICION_INSEGURA: 'Condición insegura (SST)',
      OTRO: 'Otro motivo',
    },
    // Cómo se nombra el motivo cuando lo LEE otra persona (administración): sin la primera persona del formulario.
    motivosLectura: { OTRA_URGENCIA: 'Atención de otra urgencia' },
    // Título de lectura de cada pausa o bloqueo (Actividad, Novedades, Seguimiento y detalle del ticket).
    titulos: {
      PAUSA: {
        DESCANSO: 'Pausa por descanso', CAMBIO_TURNO: 'Pausa por cambio de turno', OTRA_URGENCIA: 'Pausa por atender otra urgencia', OTRO: 'Pausa por otro motivo',
      },
      BLOQUEO: {
        FALTA_REPUESTO: 'Bloqueo por falta de repuesto o material', ACCESO_RESTRINGIDO: 'Bloqueo por falta de acceso al área o equipo',
        ESPERA_TERCERO: 'Bloqueo por espera de un tercero o proveedor', ESPERA_APROBACION: 'Bloqueo por espera de aprobación',
        CONDICION_INSEGURA: 'Bloqueo por condición insegura (SST)', OTRO: 'Bloqueo por otro motivo',
      },
    },
  },
  en: {
    tipos: { PAUSA: 'Paused', BLOQUEO: 'Blocked' },
    tiposAccion: { PAUSA: 'Pause', BLOQUEO: 'Block' },
    eventos: { PAUSA: 'Paused', BLOQUEO: 'Blocked', REANUDACION: 'Resumed' },
    motivos: {
      DESCANSO: 'Break or meal',
      CAMBIO_TURNO: 'Shift change',
      OTRA_URGENCIA: 'Handling another emergency',
      FALTA_REPUESTO: 'Missing part or material',
      ACCESO_RESTRINGIDO: 'No access to the area or equipment',
      ESPERA_TERCERO: 'Waiting on a third party or supplier',
      ESPERA_APROBACION: 'Waiting for approval',
      CONDICION_INSEGURA: 'Unsafe condition (OHS)',
      OTRO: 'Other reason',
    },
    motivosLectura: {},
    titulos: {
      PAUSA: {
        DESCANSO: 'Paused for a break', CAMBIO_TURNO: 'Paused for a shift change', OTRA_URGENCIA: 'Paused to handle another emergency', OTRO: 'Paused for another reason',
      },
      BLOQUEO: {
        FALTA_REPUESTO: 'Blocked by a missing part or material', ACCESO_RESTRINGIDO: 'Blocked by no access to the area or equipment',
        ESPERA_TERCERO: 'Blocked waiting on a third party or supplier', ESPERA_APROBACION: 'Blocked waiting for approval',
        CONDICION_INSEGURA: 'Blocked by an unsafe condition (OHS)', OTRO: 'Blocked for another reason',
      },
    },
  },
};

/** Motivo tal como lo lee la administración («Atención de otra urgencia», no «Atiendo otra urgencia»). */
export const motivoLegible = (codigo, idioma = 'es') => {
  if (!codigo) return '';
  const textos = TEXTOS_SUSPENSION[idioma] ?? TEXTOS_SUSPENSION.es;
  return textos.motivosLectura[codigo] ?? textos.motivos[codigo] ?? codigo;
};

/** «Pausa por descanso», «Bloqueo por falta de repuesto o material»: qué pasó y por qué, en una sola línea. */
export const tituloSuspension = (tipo, codigo, idioma = 'es') => {
  const textos = TEXTOS_SUSPENSION[idioma] ?? TEXTOS_SUSPENSION.es;
  const porTipo = textos.titulos[tipo];
  if (!porTipo) return textos.tiposAccion[tipo] ?? '';
  if (!codigo) return textos.tiposAccion[tipo];
  return porTipo[codigo] ?? `${textos.tiposAccion[tipo]} · ${codigo}`;
};

/** Suspensión vigente del ticket, o null si no está pausado ni bloqueado. */
export const suspensionDe = (ticket) => {
  if (!ticket?.Suspension_Tipo) return null;
  return {
    tipo: ticket.Suspension_Tipo,
    motivo: ticket.Suspension_Motivo ?? 'OTRO',
    detalle: ticket.Suspension_Detalle ?? '',
    desde: ticket.Suspension_Desde ?? null,
  };
};

export const estaBloqueado = (ticket) => ticket?.Suspension_Tipo === 'BLOQUEO';

/**
 * Bloqueos que detienen el reloj del SLA (RD-110, RD-069): los que dependen de alguien ajeno al equipo técnico. Una pausa nunca lo
 * detiene, ni la condición insegura (SST: es una decisión de seguridad del propio técnico) ni «Otro» (no se puede juzgar de quién es).
 * Son los mismos códigos que valida `firestore.rules` en `reanudacionValida`: una prueba comprueba que no se desalineen.
 */
export const MOTIVOS_QUE_DETIENEN_SLA = ['ESPERA_TERCERO', 'FALTA_REPUESTO', 'ACCESO_RESTRINGIDO', 'ESPERA_APROBACION'];

/** ¿El reloj del SLA de este ticket está detenido ahora mismo? (hay un bloqueo vigente de los que lo detienen). */
export const detieneElSla = (ticket) =>
  ticket?.Suspension_Tipo === 'BLOQUEO' && MOTIVOS_QUE_DETIENEN_SLA.includes(ticket.Suspension_Motivo);

/**
 * Al reanudar un bloqueo que detenía el SLA, el ticket guarda la parada: `SLA_Paradas.p{n}` con la hora en que empezó (la
 * `Suspension_Desde` que el servidor selló al bloquear) y la hora en que termina (`hasta`, el sello del servidor). Son horas del
 * servidor y no un cálculo del dispositivo, porque un reloj mal puesto falsearía el plazo (RN-401). Con cualquier otra suspensión
 * devuelve `{}`: el SLA no se detuvo. `n` es el número de evento de la reanudación (`Num_Eventos` + 1), único por ticket.
 */
export const paradaDeSlaAlReanudar = (ticket, numero, hasta) =>
  detieneElSla(ticket) ? { [`SLA_Paradas.p${numero}`]: { Desde: ticket.Suspension_Desde, Hasta: hasta } } : {};

/** «Pausada · Descanso o alimentación» para listas, exportación y avisos. */
export const resumenSuspension = (ticket, idioma = 'es') => {
  const suspension = suspensionDe(ticket);
  if (!suspension) return '';
  const textos = TEXTOS_SUSPENSION[idioma] ?? TEXTOS_SUSPENSION.es;
  return `${textos.tipos[suspension.tipo] ?? suspension.tipo} · ${motivoLegible(suspension.motivo, idioma)}`;
};

export const TEXTO_SUSPENSION = {
  PAUSA: 'text-amber-700',
  BLOQUEO: 'text-rose-700',
};

export const ESTILO_SUSPENSION = {
  PAUSA: 'bg-amber-50 text-amber-700 border-amber-200',
  BLOQUEO: 'bg-rose-50 text-rose-700 border-rose-200',
};
