import { forwardRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { codigoQR } from '../utils/idCorto';

// Lienzo 620×800 ≈ 62×80 mm. Una sola definición SVG alimenta pantalla e impresión.
// Solo lleva lo necesario para quien escanea en el sitio: ubicación, código e instrucción.
const LIENZO = { ancho: 620, alto: 800 };

const TIPOGRAFIA = 'Inter, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const MONO = 'Consolas, "SF Mono", Menlo, monospace';
const TINTA = '#0F172A';
const CIAN = '#0891B2';
const GRIS = '#64748B';

const TEXTOS = {
  es: {
    division: 'MANTENIMIENTO TÉCNICO',
    instruccion: 'Escanea este código para reportar una incidencia',
  },
  en: {
    division: 'TECHNICAL MAINTENANCE',
    instruccion: 'Scan this code to report an incident',
  },
};

const recortar = (texto, maximo) => {
  const valor = String(texto || '').trim();
  return valor.length > maximo ? `${valor.slice(0, maximo - 1)}…` : valor;
};

/**
 * `identidad` ({ nombre, logo }) es opcional: la empresa decide en Configuración si su
 * nombre y logo reemplazan a la marca Fixent en el encabezado de la etiqueta impresa.
 */
const EtiquetaQR = forwardRef(function EtiquetaQR({ etiqueta, idioma = 'es', identidad = null, className = '' }, ref) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const nombreMarca = identidad?.nombre ? recortar(identidad.nombre, 30) : 'Fixent';

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${LIENZO.ancho} ${LIENZO.alto}`}
      width={LIENZO.ancho}
      height={LIENZO.alto}
      className={className}
      role="img"
      aria-label={`${etiqueta.Sede} ${etiqueta.Piso} ${etiqueta.Zona} ${etiqueta.Equipo}`}
    >
      <defs>
        <linearGradient id="marcaFixentEtiqueta" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#0891B2" />
        </linearGradient>
      </defs>

      <rect width={LIENZO.ancho} height={LIENZO.alto} fill="#FFFFFF" />
      <rect x="10" y="10" width={LIENZO.ancho - 20} height={LIENZO.alto - 20} rx="20" fill="none" stroke="#CBD5E1" strokeWidth="2" />

      <path d="M10 30 A20 20 0 0 1 30 10 H590 A20 20 0 0 1 610 30 V118 H10 Z" fill={TINTA} />
      {identidad?.logo ? (
        <>
          <rect x="34" y="30" width="68" height="68" rx="12" fill="#FFFFFF" />
          <image href={identidad.logo} x="40" y="36" width="56" height="56" preserveAspectRatio="xMidYMid meet" />
        </>
      ) : (
        <g transform="translate(38, 40) scale(1.75)">
          <path d="M12 2L21 7V17L12 22L3 17V7L12 2Z" fill="url(#marcaFixentEtiqueta)" />
          <line x1="-2" y1="13" x2="26" y2="4" stroke={TINTA} strokeWidth="3.2" strokeLinecap="square" />
          <line x1="-2" y1="20" x2="26" y2="11" stroke={TINTA} strokeWidth="3.2" strokeLinecap="square" />
        </g>
      )}
      <text x="118" y="60" fill="#FFFFFF" fontFamily={TIPOGRAFIA} fontSize={nombreMarca.length > 22 ? 22 : nombreMarca.length > 14 ? 28 : 34} fontWeight="700">{nombreMarca}</text>
      <text x="118" y="88" fill="#67E8F9" fontFamily={TIPOGRAFIA} fontSize="15" fontWeight="600" letterSpacing="1.8">{t.division}</text>

      <text x={LIENZO.ancho / 2} y="168" textAnchor="middle" fill={CIAN} fontFamily={TIPOGRAFIA} fontSize="20" fontWeight="700" letterSpacing="2">
        {recortar(String(etiqueta.Sede).toUpperCase(), 34)}
      </text>

      {/* Nivel Q: tolera ~25 % de módulos dañados (polvo, roce, humedad). */}
      <rect x="105" y="196" width="410" height="410" rx="12" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="2" />
      <g transform="translate(125, 216)">
        <QRCodeSVG value={etiqueta.url} size={370} level="Q" bgColor="#FFFFFF" fgColor={TINTA} marginSize={0} />
      </g>

      <text x={LIENZO.ancho / 2} y="638" textAnchor="middle" fill={GRIS} fontFamily={TIPOGRAFIA} fontSize="17" fontWeight="500">
        {t.instruccion}
      </text>

      <line x1="60" y1="664" x2={LIENZO.ancho - 60} y2="664" stroke="#E2E8F0" strokeWidth="2" />

      <text x={LIENZO.ancho / 2} y="702" textAnchor="middle" fill={TINTA} fontFamily={TIPOGRAFIA} fontSize="26" fontWeight="700">
        {recortar(`${etiqueta.Piso} · ${etiqueta.Zona}`, 32)}
      </text>
      <text x={LIENZO.ancho / 2} y="740" textAnchor="middle" fill="#334155" fontFamily={TIPOGRAFIA} fontSize="22" fontWeight="500">
        {recortar(etiqueta.Equipo, 36)}
      </text>
      <text x={LIENZO.ancho / 2} y="768" textAnchor="middle" fill="#94A3B8" fontFamily={MONO} fontSize="13">
        {codigoQR(etiqueta)}
      </text>
    </svg>
  );
});

export default EtiquetaQR;
