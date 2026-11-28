// Saludo según la hora del dispositivo del usuario (no la del servidor): cada persona ve el
// saludo correcto en su zona horaria. Cortes: 05:00–11:59 mañana, 12:00–17:59 tarde, resto noche.

export const momentoDelDia = (marcaDeTiempo) => {
  const hora = new Date(marcaDeTiempo).getHours();
  if (hora >= 5 && hora < 12) return 'manana';
  if (hora >= 12 && hora < 18) return 'tarde';
  return 'noche';
};

export const SALUDOS = {
  es: { manana: 'Buenos días', tarde: 'Buenas tardes', noche: 'Buenas noches' },
  en: { manana: 'Good morning', tarde: 'Good afternoon', noche: 'Good evening' },
};

/**
 * Primer nombre de la persona, para saludarla siempre igual sea cual sea su rol: «Jesús Geliz Nuñez» → «Jesús».
 * Si lo único que hay es un correo, no se usa (un saludo con «juan.perez@empresa.com» sería peor que ninguno);
 * un nombre escrito todo en mayúsculas o todo en minúsculas se normaliza a «Jesús».
 */
export const primerNombre = (nombreCompleto) => {
  const palabra = String(nombreCompleto || '').trim().split(/\s+/)[0] ?? '';
  if (!palabra || palabra.includes('@')) return '';
  const hayMezcla = palabra !== palabra.toUpperCase() && palabra !== palabra.toLowerCase();
  return hayMezcla ? palabra : palabra.charAt(0).toUpperCase() + palabra.slice(1).toLowerCase();
};

/** «Buenas tardes, Jesús» (solo el primer nombre). */
export const saludoPara = (marcaDeTiempo, nombreCompleto, idioma = 'es') => {
  const textos = SALUDOS[idioma] ?? SALUDOS.es;
  const nombre = primerNombre(nombreCompleto);
  return `${textos[momentoDelDia(marcaDeTiempo)]}${nombre ? `, ${nombre}` : ''}`;
};
