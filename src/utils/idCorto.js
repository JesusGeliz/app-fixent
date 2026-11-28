// Identificadores legibles para la interfaz (RD-031).
//
// Regla única: toda persona ve un código corto con la forma PREFIJO-NÚMERO, donde el número es
// el consecutivo de la empresa con un mínimo de tres dígitos (TCK-001, TEC-001, EMP-001, ADM-001,
// ESP-001, QR-001). Pasado el 999 el número simplemente crece (TCK-1000).
//
// Los documentos conservan su identificador real (UUID v4 por RN-102 o ID automático de
// Firestore): no se tocan ni se muestran, salvo en un recuadro informativo al pasar el cursor.
// La «referencia pública» TK-XXXXXX es otra cosa: se deriva del ID real, la recibe quien reporta
// sin sesión y sirve para encontrar el ticket mientras el panel aún no le asigna su número.

export const ANCHO_MINIMO = 3;

const conRelleno = (numero, ancho = ANCHO_MINIMO) => String(numero).padStart(ancho, '0');
const esNumeroValido = (numero) => Number.isInteger(numero) && numero > 0;

/** Referencia derivada del ID real: prefijo + 6 caracteres, p. ej. `TK-9F3A1C`. */
export const idCorto = (prefijo, id, largo = 6) =>
  `${prefijo}-${String(id ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, largo).toUpperCase()}`;

/** Referencia pública del ticket (la que recibe quien reporta): TK-XXXXXX. */
export const referenciaPublicaTicket = (ticket) => idCorto('TK', ticket?.ID_Ticket || ticket?.id);

// Los dos niveles de administración se muestran como ADM-001 y comparten el contador histórico 'SOC'.
const PREFIJO_PERSONAL = { tecnico: 'TEC', empleado: 'EMP', socio: 'ADM', administrador: 'ADM' };

// Un registro de personal sin rol se trata como técnico (misma regla que el Panel).
// Con numeración consecutiva de la empresa: TEC-001, EMP-001, ADM-001, ESP-001 (ver RD-013).
export const idCortoPersonal = (persona) => {
  const prefijo = PREFIJO_PERSONAL[persona?.rol || 'tecnico'] ?? 'USR';
  return esNumeroValido(persona?.Numero)
    ? `${prefijo}-${conRelleno(persona.Numero)}`
    : idCorto(prefijo, persona?.id);
};

export const codigoEspecialidad = (especialidad) =>
  esNumeroValido(especialidad?.Numero)
    ? `ESP-${conRelleno(especialidad.Numero)}`
    : idCorto('ESP', especialidad?.id);

// Código visible con la numeración consecutiva de la empresa. Mientras un documento no tiene
// número asignado (el panel lo numera en segundos al abrir una sesión de administración) se
// muestra la referencia corta derivada del ID real, que sigue siendo válida para buscarlo.
export const codigoConNumero = (prefijo, numero, id) =>
  esNumeroValido(numero) ? `${prefijo}-${conRelleno(numero)}` : idCorto(prefijo, id);

/** Ticket: TCK-001. Sin número aún, muestra su referencia pública TK-XXXXXX. */
export const codigoTicket = (ticket) =>
  esNumeroValido(ticket?.Numero) ? `TCK-${conRelleno(ticket.Numero)}` : referenciaPublicaTicket(ticket);

/** Etiqueta QR: QR-001. */
export const codigoQR = (etiqueta) => codigoConNumero('QR', etiqueta?.Numero, etiqueta?.id);

// ---- Búsqueda: aceptar también los códigos con el formato anterior -----------------------------
// Hubo etiquetas impresas como QR-0001 y tickets mostrados como TK-000014; quien los tenga anotados
// debe poder encontrarlos igual. Estas funciones devuelven todas las formas de un mismo registro.

/** Todas las formas con las que se puede encontrar un ticket (código nuevo, anterior y referencia pública). */
export const textoBuscableTicket = (ticket) => {
  const formas = [codigoTicket(ticket), referenciaPublicaTicket(ticket)];
  if (esNumeroValido(ticket?.Numero)) formas.push(`TK-${conRelleno(ticket.Numero, 6)}`);
  return formas.join(' ');
};

/** Todas las formas con las que se puede encontrar una etiqueta QR (código nuevo, anterior de 4 dígitos y ID corto). */
export const textoBuscableQR = (etiqueta) => {
  const formas = [codigoQR(etiqueta), idCorto('QR', etiqueta?.id)];
  if (esNumeroValido(etiqueta?.Numero)) formas.push(`QR-${conRelleno(etiqueta.Numero, 4)}`);
  return formas.join(' ');
};
