// Exportación a Excel real (.xlsx). La librería se carga solo al descargar, para no
// pesar en el arranque del Panel. Los textos se escriben como celdas de texto, así que
// una celda que empiece por = + - @ nunca se interpreta como fórmula.

const ANCHO_MAXIMO = 60;
const ANCHO_MINIMO = 10;

const texto = (valor) => (valor === null || valor === undefined ? '' : String(valor));
const esNumero = (valor) => typeof valor === 'number' && Number.isFinite(valor);

/**
 * Celdas del archivo: `textos` (lo que se ve, para calcular anchos) y `datos` (las celdas que recibe la librería). Los textos
 * siguen siendo celdas de texto; solo un valor numérico de verdad (por ejemplo, minutos de viaje) se escribe como número, para
 * que Excel pueda sumarlo y promediarlo en lugar de mostrar «número almacenado como texto». Un número no puede empezar fórmula.
 */
export const celdasDeFilas = (columnas, filas) => {
  const crudos = filas.map((fila) => columnas.map((c) => c.valor(fila)));
  const textos = crudos.map((fila) => fila.map(texto));
  const datos = crudos.map((fila, f) => fila.map((valor, i) => {
    if (textos[f][i] === '') return null;
    return esNumero(valor) ? { value: valor, type: Number } : { value: textos[f][i], type: String };
  }));
  return { textos, datos };
};

/** columnas: [{ etiqueta, valor: (fila) => any }] */
export const descargarXlsx = async (nombreArchivo, nombreHoja, columnas, filas) => {
  const { default: escribirExcel } = await import('write-excel-file/browser');
  const { textos: matriz, datos } = celdasDeFilas(columnas, filas);

  const encabezado = columnas.map((c) => ({
    value: c.etiqueta,
    fontWeight: 'bold',
    textColor: '#FFFFFF',
    backgroundColor: '#0891B2',
    alignVertical: 'center',
  }));

  const anchos = columnas.map((c, i) => ({
    width: Math.min(ANCHO_MAXIMO, Math.max(ANCHO_MINIMO, c.etiqueta.length + 2, ...matriz.slice(0, 200).map((fila) => fila[i].length + 2))),
  }));

  await escribirExcel([encabezado, ...datos], {
    sheet: nombreHoja.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '),
    columns: anchos,
    stickyRowsCount: 1,
  }).toFile(nombreArchivo);
};
