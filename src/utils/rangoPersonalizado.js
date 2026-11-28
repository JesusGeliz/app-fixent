// Periodo «Personalizado» de Estadísticas y Exportación (RD-067): un rango de días elegido en un calendario. Funciones puras
// (sin React ni reloj): trabajan con el inicio local de cada día en milisegundos, que es como el resto de las métricas
// (`utils/metricasTickets.js`) mide los periodos. Un rango es `{ desde, hasta }`, ambos días INCLUIDOS.

export const MS_DIA = 86400000;

/** Tope del periodo personalizado en Estadísticas, propuesto por Claude (por confirmar): con más días, las barras del gráfico diario quedan ilegibles. */
export const MAXIMO_DIAS_ESTADISTICAS = 180;

/** Inicio (00:00 local) del día al que pertenece `ms`. */
export const inicioDeDia = (ms) => {
  const fecha = new Date(ms);
  fecha.setHours(0, 0, 0, 0);
  return fecha.getTime();
};

/** Inicio del día que está `n` días después (o antes, si es negativo) del día de `ms`; correcto también en cambios de hora. */
export const sumarDias = (ms, n) => {
  const fecha = new Date(ms);
  fecha.setDate(fecha.getDate() + n);
  fecha.setHours(0, 0, 0, 0);
  return fecha.getTime();
};

/** Primer día del mes que está `n` meses después (o antes) del mes de `ms`. */
export const sumarMeses = (ms, n) => {
  const fecha = new Date(ms);
  return new Date(fecha.getFullYear(), fecha.getMonth() + n, 1).getTime();
};

/** Cuántos días abarca el rango (un solo día vale 1). */
export const diasDelRango = ({ desde, hasta }) => Math.round((inicioDeDia(hasta) - inicioDeDia(desde)) / MS_DIA) + 1;

/** Deja el rango en orden (el día más antiguo primero) y en inicios de día, sin importar en qué orden se tocaron las dos fechas. */
export const ordenarRango = (a, b) => {
  const [x, y] = [inicioDeDia(a), inicioDeDia(b)];
  return x <= y ? { desde: x, hasta: y } : { desde: y, hasta: x };
};

/**
 * Ajusta un rango a los límites permitidos: nunca después de `maximo` (hoy) y, si se pide, nunca de más de `maximoDias`
 * (se recorta el inicio, así que el día de fin que la persona eligió se conserva).
 */
export const limitarRango = (rango, { maximo = null, maximoDias = null } = {}) => {
  let { desde, hasta } = rango;
  if (maximo !== null && hasta > inicioDeDia(maximo)) hasta = inicioDeDia(maximo);
  if (maximo !== null && desde > hasta) desde = hasta;
  if (maximoDias !== null && diasDelRango({ desde, hasta }) > maximoDias) desde = sumarDias(hasta, -(maximoDias - 1));
  return { desde, hasta };
};

/**
 * Las 42 celdas (6 semanas × 7 días) del mes de `mesMs`, con la semana empezando en lunes. Cada celda:
 * `{ ms, dia, delMes }`; `delMes` es false en los días de los meses vecinos que completan la primera y la última semana.
 */
export const celdasDelMes = (mesMs) => {
  const base = new Date(mesMs);
  const anio = base.getFullYear();
  const mes = base.getMonth();
  const desplazamiento = (new Date(anio, mes, 1).getDay() + 6) % 7; // 0 = lunes
  return Array.from({ length: 42 }, (_, i) => {
    const fecha = new Date(anio, mes, 1 - desplazamiento + i);
    return { ms: fecha.getTime(), dia: fecha.getDate(), delMes: fecha.getMonth() === mes };
  });
};

const lugarDe = (idioma) => (idioma === 'en' ? 'en-US' : 'es-CO');
const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Nombres cortos de los días de la semana, de lunes a domingo («lu», «ma», «mi»… / «Mo», «Tu», «We»…). */
export const nombresDeDias = (idioma) => {
  const formato = new Intl.DateTimeFormat(lugarDe(idioma), { weekday: 'short' });
  const lunes = new Date(2024, 0, 1); // el 1 de enero de 2024 fue lunes
  return Array.from({ length: 7 }, (_, i) => {
    const texto = formato.format(new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i)).replace('.', '');
    return idioma === 'en' ? texto.slice(0, 2) : texto.slice(0, 2).toLowerCase();
  });
};

/** «Noviembre 2026». */
export const tituloDeMes = (mesMs, idioma) => {
  const fecha = new Date(mesMs);
  const mes = new Intl.DateTimeFormat(lugarDe(idioma), { month: 'long' }).format(fecha);
  return `${mayuscula(mes)} ${fecha.getFullYear()}`;
};

/** «Noviembre» / «Nov», para la vista de meses. */
export const nombreDeMes = (indice, idioma, largo = false) => {
  const texto = new Intl.DateTimeFormat(lugarDe(idioma), { month: largo ? 'long' : 'short' }).format(new Date(2024, indice, 1));
  return mayuscula(texto.replace('.', ''));
};

/** «3 nov» o «3 nov 2026» (en inglés «Nov 3» / «Nov 3, 2026»). */
const textoDeDia = (ms, idioma, conAnio) => {
  const fecha = new Date(ms);
  if (idioma === 'en') return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(conAnio ? { year: 'numeric' } : {}) }).format(fecha);
  const mes = new Intl.DateTimeFormat('es-CO', { month: 'short' }).format(fecha).replace('.', '');
  return `${fecha.getDate()} ${mes}${conAnio ? ` ${fecha.getFullYear()}` : ''}`;
};

/**
 * Texto corto del rango para el selector y los títulos: «3 nov – 17 nov» o, si algún extremo no es del año actual,
 * «28 dic 2025 – 3 ene 2026». Un solo día se escribe «3 nov».
 */
export const etiquetaRango = ({ desde, hasta }, idioma, ahora) => {
  const anioActual = new Date(ahora).getFullYear();
  const conAnio = new Date(desde).getFullYear() !== anioActual || new Date(hasta).getFullYear() !== anioActual;
  if (inicioDeDia(desde) === inicioDeDia(hasta)) return textoDeDia(desde, idioma, conAnio);
  return `${textoDeDia(desde, idioma, conAnio)} – ${textoDeDia(hasta, idioma, conAnio)}`;
};

/**
 * Cómo se nombra el rango dentro de una frase («Entre el 3 nov y el 17 nov tuvo…», «El 3 nov tuvo…»). Con mayúscula
 * inicial la pone quien la use.
 */
export const ventanaRango = ({ desde, hasta }, idioma, ahora) => {
  const anioActual = new Date(ahora).getFullYear();
  const conAnio = new Date(desde).getFullYear() !== anioActual || new Date(hasta).getFullYear() !== anioActual;
  const unDia = inicioDeDia(desde) === inicioDeDia(hasta);
  if (idioma === 'en') return unDia ? `on ${textoDeDia(desde, 'en', conAnio)}` : `between ${textoDeDia(desde, 'en', conAnio)} and ${textoDeDia(hasta, 'en', conAnio)}`;
  return unDia ? `el ${textoDeDia(desde, 'es', conAnio)}` : `entre el ${textoDeDia(desde, 'es', conAnio)} y el ${textoDeDia(hasta, 'es', conAnio)}`;
};

/** Texto largo de un día para lectores de pantalla y para el pie del calendario: «martes, 3 de noviembre de 2026». */
export const textoLargoDeDia = (ms, idioma) =>
  new Intl.DateTimeFormat(lugarDe(idioma), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ms));
