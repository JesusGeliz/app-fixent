// Exportación a CSV compatible con Excel: BOM UTF-8 (tildes y ñ correctas), fin de línea CRLF y
// protección contra inyección de fórmulas (una celda que empieza por = + - @ se neutraliza).

const PELIGROSO = /^[=+\-@\t\r]/;

export const celdaCsv = (valor, separador) => {
  if (valor === null || valor === undefined) return '';
  let texto = typeof valor === 'string' ? valor : String(valor);
  if (typeof valor === 'string' && PELIGROSO.test(texto)) texto = `'${texto}`;
  return texto.includes(separador) || /["\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
};

/** columnas: [{ etiqueta, valor: (fila) => any }] */
export const aCsv = (columnas, filas, separador = ';') =>
  [columnas.map((c) => celdaCsv(c.etiqueta, separador)).join(separador),
    ...filas.map((fila) => columnas.map((c) => celdaCsv(c.valor(fila), separador)).join(separador))].join('\r\n');

export const descargarCsv = (nombreArchivo, contenido) => {
  const blob = new Blob(['﻿', contenido], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const dos = (n) => String(n).padStart(2, '0');
export const fechaHoraLocal = (ms) => {
  if (!ms) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
};
export const fechaLocal = (ms) => (ms ? fechaHoraLocal(ms).slice(0, 10) : '');
