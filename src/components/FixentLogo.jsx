import { useId } from 'react';

// Silueta del hexágono corporativo expresada en porcentajes del viewBox (24x24).
// Permite recortar efectos superpuestos (destellos) a la forma real de la marca,
// sin recurrir a cajas con fondo ni a contenedores con overflow.
export const RECORTE_HEXAGONO =
  'polygon(50% 8.33%, 87.5% 29.17%, 87.5% 70.83%, 50% 91.67%, 12.5% 70.83%, 12.5% 29.17%)';

export default function FixentLogo({ className = '' }) {
  const uniqueId = useId();

  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={`gradNavFixent-${uniqueId}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop stopColor="#0891b2" offset="0%" />
          <stop stopColor="#22d3ee" offset="100%" />
        </linearGradient>
        <mask id={`maskNavFixent-${uniqueId}`}>
          <rect width="24" height="24" fill="white" />
          <line x1="-2" y1="13" x2="26" y2="4" stroke="black" strokeWidth="3.2" strokeLinecap="square" />
          <line x1="-2" y1="20" x2="26" y2="11" stroke="black" strokeWidth="3.2" strokeLinecap="square" />
        </mask>
      </defs>
      <path d="M12 2L21 7V17L12 22L3 17V7L12 2Z" fill={`url(#gradNavFixent-${uniqueId})`} mask={`url(#maskNavFixent-${uniqueId})`} />
    </svg>
  );
}
