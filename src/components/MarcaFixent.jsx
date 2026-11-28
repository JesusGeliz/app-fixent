import FixentLogo from './FixentLogo';

// Firma del fabricante: "Nexus Dynamics" es la empresa que crea Fixent y es fija para todos los
// clientes. No confundir con el nombre de la empresa cliente, que vive en el encabezado del Panel.
export const FABRICANTE = 'Nexus Dynamics';

const TONOS = {
  oscuro: { nombre: 'text-white', firma: 'text-slate-400', marca: 'text-slate-300' },
  claro: { nombre: 'text-slate-900', firma: 'text-slate-500', marca: 'text-slate-700' },
};

const TAMANOS = {
  compacto: { logo: 'h-7 w-7', nombre: 'text-lg', firma: 'text-[9px]' },
  normal: { logo: 'h-8 w-8', nombre: 'text-xl', firma: 'text-[10px]' },
  grande: { logo: 'h-9 w-9', nombre: 'text-xl', firma: 'text-[10px]' },
};

/** «by Nexus Dynamics», en pequeño; se usa solo o debajo del nombre Fixent. */
export function FirmaNexus({ tono = 'claro', className = '' }) {
  const colores = TONOS[tono] ?? TONOS.claro;
  return (
    <span className={`block whitespace-nowrap font-medium leading-none tracking-wide ${colores.firma} ${className}`}>
      by <span className={`font-semibold ${colores.marca}`}>{FABRICANTE}</span>
    </span>
  );
}

/** Logo + «Fixent» con la firma «by Nexus Dynamics» justo debajo del nombre. */
export default function MarcaFixent({ tono = 'claro', tamano = 'normal', className = '' }) {
  const colores = TONOS[tono] ?? TONOS.claro;
  const medidas = TAMANOS[tamano] ?? TAMANOS.normal;
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <span className={`${medidas.logo} shrink-0`}><FixentLogo className="h-full w-full" /></span>
      <span className="flex flex-col gap-1">
        <span className={`${medidas.nombre} font-bold leading-none tracking-tight ${colores.nombre}`}>Fixent</span>
        <FirmaNexus tono={tono} className={medidas.firma} />
      </span>
    </span>
  );
}
