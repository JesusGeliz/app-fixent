const CARACTERES_INVALIDOS = /[<>:"/\\|?*]/g;

export const construirNombreArchivo = (etiqueta) =>
  `Fixent_QR_${etiqueta.Sede}_${etiqueta.Piso}_${etiqueta.Zona}_${etiqueta.Equipo}`
    .replace(CARACTERES_INVALIDOS, '')
    .replace(/\s+/g, '_')
    .slice(0, 120);

const descargarBlob = (blob, nombre) => {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
};

export const exportarSVG = (nodoSvg, etiqueta) => {
  if (!nodoSvg) return;
  const serializado = new XMLSerializer().serializeToString(nodoSvg);
  const blob = new Blob([serializado], { type: 'image/svg+xml;charset=utf-8' });
  descargarBlob(blob, `${construirNombreArchivo(etiqueta)}.svg`);
};

export const exportarPNG = (nodoSvg, etiqueta) => {
  if (!nodoSvg) return Promise.resolve();

  const serializado = new XMLSerializer().serializeToString(nodoSvg);
  const svgUrl = URL.createObjectURL(new Blob([serializado], { type: 'image/svg+xml;charset=utf-8' }));

  return new Promise((resolver, rechazar) => {
    const imagen = new Image();
    imagen.onload = () => {
      const lienzo = document.createElement('canvas');
      const escala = 3;
      lienzo.width = (nodoSvg.viewBox.baseVal.width || 620) * escala;
      lienzo.height = (nodoSvg.viewBox.baseVal.height || 860) * escala;
      const ctx = lienzo.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      URL.revokeObjectURL(svgUrl);
      lienzo.toBlob((blob) => {
        if (!blob) {
          rechazar(new Error('PNG_FALLIDO'));
          return;
        }
        descargarBlob(blob, `${construirNombreArchivo(etiqueta)}.png`);
        resolver();
      }, 'image/png');
    };
    imagen.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      rechazar(new Error('SVG_NO_RASTERIZABLE'));
    };
    imagen.src = svgUrl;
  });
};
