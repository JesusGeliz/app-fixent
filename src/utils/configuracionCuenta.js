// Configuración de la cuenta (empresa). Los límites replican los de firestore.rules
// (`configuracionCuentaValida`): lo que el navegador no valide, el servidor lo rechaza.

export const SLA_OPCIONES = ['2', '4', '12', '24', '48'];
export const SLA_POR_DEFECTO = '24';

// Umbrales de la «salud de la empresa» (frase de Inicio): ajustables por la administración.
export const SALUD_SIN_ASIGNAR_OPCIONES = ['30', '60', '120', '240']; // minutos sin técnico
export const SALUD_SIN_ASIGNAR_DEFECTO = '60';

// Tolerancia de puntualidad de los servicios en campo (RD-097): minutos después de la hora programada en que iniciar la
// tarea todavía cuenta como llegar a tiempo.
export const TOLERANCIA_PUNTUALIDAD_OPCIONES = ['15', '30', '60'];
export const TOLERANCIA_PUNTUALIDAD_DEFECTO = '15';

// Límite de carga (RD-104): tareas abiertas (abiertas o en progreso) que un técnico puede tener a la vez. Al llegar a este número,
// la asignación automática pasa al siguiente técnico disponible. El 8 es una estimación sin fuente: se ajusta con técnicos reales.
export const LIMITE_CARGA_OPCIONES = ['4', '6', '8', '10', '15', '20'];
export const LIMITE_CARGA_DEFECTO = '8';

// Pasos opcionales de «Puesta en marcha» (RD-106): la administración puede descartarlos y dejan de contar como pendientes. La
// cuenta guarda la lista de los descartados (`pasosOmitidos`); firestore.rules solo admite las claves de esta lista.
export const PASO_SEDE_BASE = 'sedeBase';
export const PASOS_OPCIONALES = [PASO_SEDE_BASE];

// El logo se guarda como imagen en el propio documento de la cuenta (sin Storage):
// por eso se reduce y se limita su peso.
export const LOGO_MAX_CARACTERES = 60000;
export const LOGO_LADOS = [240, 180, 120];
export const LOGO_ENTRADA_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_TIPOS = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

export const NOMBRE_EMPRESA_MAX = 80;

/** Lee la configuración con valores por defecto para cuentas anteriores a esta pantalla. */
export const leerConfiguracion = (cuenta) => ({
  nombreEmpresa: cuenta?.nombreEmpresa ?? '',
  etiquetaMostrarEmpresa: cuenta?.etiquetaMostrarEmpresa === true,
  etiquetaLogo: typeof cuenta?.etiquetaLogo === 'string' ? cuenta.etiquetaLogo : '',
  // RN-201: el ruteo automático viene activo salvo que la empresa lo apague.
  autoAsignacion: cuenta?.autoAsignacion !== false,
  // RD-085: los servicios en campo vienen apagados; la empresa que los necesita los enciende.
  serviciosEnCampo: cuenta?.serviciosEnCampo === true,
  slaBaseHoras: SLA_OPCIONES.includes(String(cuenta?.slaBaseHoras)) ? String(cuenta.slaBaseHoras) : SLA_POR_DEFECTO,
  saludSinAsignarMin: SALUD_SIN_ASIGNAR_OPCIONES.includes(String(cuenta?.saludSinAsignarMin)) ? String(cuenta.saludSinAsignarMin) : SALUD_SIN_ASIGNAR_DEFECTO,
  toleranciaPuntualidadMin: TOLERANCIA_PUNTUALIDAD_OPCIONES.includes(String(cuenta?.toleranciaPuntualidadMin)) ? String(cuenta.toleranciaPuntualidadMin) : TOLERANCIA_PUNTUALIDAD_DEFECTO,
  limiteCargaTecnico: LIMITE_CARGA_OPCIONES.includes(String(cuenta?.limiteCargaTecnico)) ? String(cuenta.limiteCargaTecnico) : LIMITE_CARGA_DEFECTO,
  pasosOmitidos: Array.isArray(cuenta?.pasosOmitidos) ? PASOS_OPCIONALES.filter((paso) => cuenta.pasosOmitidos.includes(paso)) : [],
});

/** Umbrales numéricos para `evaluarSalud` y Atención: `toleranciaMin` es la tolerancia de puntualidad de los servicios en campo. */
export const umbralesDeSalud = (configuracion) => ({
  sinAsignarMin: Number(configuracion.saludSinAsignarMin),
  toleranciaMin: Number(configuracion.toleranciaPuntualidadMin),
});

/** Identidad que se imprime en la etiqueta, o null si la empresa no la activó. */
export const identidadDeEtiqueta = (cuenta) => {
  const { etiquetaMostrarEmpresa, nombreEmpresa, etiquetaLogo } = leerConfiguracion(cuenta);
  if (!etiquetaMostrarEmpresa || (!nombreEmpresa && !etiquetaLogo)) return null;
  return { nombre: nombreEmpresa, logo: etiquetaLogo || null };
};

const cargarImagen = (url) =>
  new Promise((resolver, rechazar) => {
    const imagen = new Image();
    imagen.onload = () => resolver(imagen);
    imagen.onerror = () => rechazar(new Error('LOGO_ILEGIBLE'));
    imagen.src = url;
  });

/**
 * Convierte el archivo elegido en un PNG reducido (conserva la transparencia). Un SVG se
 * rasteriza: así nunca se guarda ni se imprime código de terceros.
 * Lanza Error con `message`: LOGO_TIPO | LOGO_PESO | LOGO_ILEGIBLE | LOGO_GRANDE.
 */
export const procesarLogo = async (archivo) => {
  if (!archivo || !LOGO_TIPOS.includes(archivo.type)) throw new Error('LOGO_TIPO');
  if (archivo.size > LOGO_ENTRADA_MAX_BYTES) throw new Error('LOGO_PESO');

  const urlTemporal = URL.createObjectURL(archivo);
  try {
    const imagen = await cargarImagen(urlTemporal);
    const anchoOrigen = imagen.naturalWidth || imagen.width;
    const altoOrigen = imagen.naturalHeight || imagen.height;
    if (!anchoOrigen || !altoOrigen) throw new Error('LOGO_ILEGIBLE');

    for (const lado of LOGO_LADOS) {
      const escala = Math.min(1, lado / Math.max(anchoOrigen, altoOrigen));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.max(1, Math.round(anchoOrigen * escala));
      lienzo.height = Math.max(1, Math.round(altoOrigen * escala));
      lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      const resultado = lienzo.toDataURL('image/png');
      if (resultado.length <= LOGO_MAX_CARACTERES) return resultado;
    }
    throw new Error('LOGO_GRANDE');
  } finally {
    URL.revokeObjectURL(urlTemporal);
  }
};
