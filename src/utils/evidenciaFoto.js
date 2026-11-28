// Evidencia fotográfica del cierre (RN-301). La imagen se reduce en el dispositivo antes de enviarla:
// una foto de cámara pesa varios MB y el controlador de piloto (Firestore, plan Spark) la guarda en un
// documento con tope de 1 MiB. Aquí viven las reglas puras (validación y dimensiones, con pruebas) y el
// bucle de ajuste; la decodificación y la codificación reales usan el navegador (canvas) y se inyectan,
// así la lógica se prueba sin navegador.

/** Archivo de entrada: más grande que esto ni se intenta decodificar (protege la memoria del teléfono). */
export const MAX_BYTES_ENTRADA = 25 * 1024 * 1024;
/** Lado mayor de la imagen guardada (px). Suficiente para ver el trabajo hecho; no es una foto de archivo. */
export const MAX_LADO = 1280;
/** Tope de la imagen ya reducida (bytes). Debe coincidir con `evidencias_tickets` en firestore.rules (≤ 150.000). */
export const MAX_BYTES_SALIDA = 150000;
/** Calidades JPEG que se prueban, de mayor a menor, antes de reducir las dimensiones. */
export const CALIDADES = [0.72, 0.6, 0.5, 0.4];
/** Cuántas veces se reduce un 25 % el tamaño si ninguna calidad alcanza el tope. */
export const MAX_REDUCCIONES = 3;
export const MIME_SALIDA = 'image/jpeg';

/** Códigos de error de la evidencia. La interfaz los traduce (español e inglés). */
export const ERRORES_EVIDENCIA = ['sinArchivo', 'noEsImagen', 'muyGrande', 'ilegible', 'noReduce'];

/** Valida el archivo elegido antes de decodificarlo. Devuelve un código de error o `null`. */
export const validarArchivoImagen = (archivo) => {
  if (!archivo || typeof archivo.size !== 'number') return 'sinArchivo';
  if (typeof archivo.type !== 'string' || !archivo.type.startsWith('image/')) return 'noEsImagen';
  if (archivo.size > MAX_BYTES_ENTRADA) return 'muyGrande';
  return null;
};

/** Escala para que el lado mayor no pase de `maxLado`; nunca amplía. Devuelve enteros ≥ 1. */
export const calcularDimensiones = (ancho, alto, maxLado = MAX_LADO) => {
  if (!(ancho > 0) || !(alto > 0)) return { ancho: 1, alto: 1 };
  const factor = Math.min(1, maxLado / Math.max(ancho, alto));
  return { ancho: Math.max(1, Math.round(ancho * factor)), alto: Math.max(1, Math.round(alto * factor)) };
};

/** Bytes reales que representa un texto base64 (sin el prefijo `data:`). */
export const bytesDeBase64 = (base64) => {
  if (typeof base64 !== 'string' || base64.length === 0) return 0;
  const relleno = base64.endsWith('==') ? 2 : (base64.endsWith('=') ? 1 : 0);
  return Math.floor((base64.length * 3) / 4) - relleno;
};

/** Dirección de datos que entiende `<img>`: el documento guarda el base64 sin prefijo y el tipo aparte. */
export const urlDeEvidencia = (mime, datos) => `data:${mime};base64,${datos}`;

/**
 * Reduce una imagen hasta que quepa en `maxBytes`: primero baja la calidad y, si no alcanza, el tamaño.
 * `codec` aporta lo que solo el navegador sabe hacer:
 *  · `decodificar(archivo)` → `{ ancho, alto, liberar() }` (aplica la orientación de la cámara);
 *  · `codificar(imagen, ancho, alto, calidad)` → `{ datos (base64 sin prefijo), bytes }`.
 * Devuelve `{ datos, mime, bytes, ancho, alto }` o lanza `Error` con un código de ERRORES_EVIDENCIA.
 */
export const reducirImagen = async (archivo, codec, { maxLado = MAX_LADO, maxBytes = MAX_BYTES_SALIDA } = {}) => {
  const invalido = validarArchivoImagen(archivo);
  if (invalido) throw new Error(invalido);

  let imagen;
  try { imagen = await codec.decodificar(archivo); } catch { throw new Error('ilegible'); }
  try {
    let { ancho, alto } = calcularDimensiones(imagen.ancho, imagen.alto, maxLado);
    for (let reduccion = 0; reduccion <= MAX_REDUCCIONES; reduccion += 1) {
      for (const calidad of CALIDADES) {
        const salida = await codec.codificar(imagen, ancho, alto, calidad);
        if (salida.bytes > 0 && salida.bytes <= maxBytes) {
          return { datos: salida.datos, mime: MIME_SALIDA, bytes: salida.bytes, ancho, alto };
        }
      }
      ancho = Math.max(1, Math.round(ancho * 0.75));
      alto = Math.max(1, Math.round(alto * 0.75));
    }
    throw new Error('noReduce');
  } finally {
    imagen.liberar?.();
  }
};

// --------------------------------------------------------------------------------------------
// Códec del navegador. No se prueba en Node (necesita canvas); se verifica a mano en el teléfono.
// --------------------------------------------------------------------------------------------

const aBase64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let texto = '';
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(texto);
};

export const codecNavegador = {
  decodificar: async (archivo) => {
    // `imageOrientation: 'from-image'` respeta la orientación EXIF: una foto vertical no sale girada.
    const mapa = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    return { ancho: mapa.width, alto: mapa.height, mapa, liberar: () => mapa.close() };
  },
  codificar: async (imagen, ancho, alto, calidad) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    const contexto = lienzo.getContext('2d');
    // Fondo blanco: un PNG con transparencia saldría negro al pasar a JPEG.
    contexto.fillStyle = '#ffffff';
    contexto.fillRect(0, 0, ancho, alto);
    contexto.drawImage(imagen.mapa, 0, 0, ancho, alto);
    const blob = await new Promise((resolver) => lienzo.toBlob(resolver, MIME_SALIDA, calidad));
    if (!blob) throw new Error('ilegible');
    return { datos: await aBase64(blob), bytes: blob.size };
  },
};

/** Punto de entrada de la interfaz: reduce el archivo elegido con el códec del navegador. */
export const prepararEvidencia = (archivo) => reducirImagen(archivo, codecNavegador);
