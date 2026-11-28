import { useId } from 'react';
import { motion } from 'framer-motion';

/**
 * Pestañas de segundo nivel de Fixent (subrayado cian con indicador animado).
 * Es la única definición de este patrón: Equipo, Bandejas y QR la comparten para
 * que colores, tipografía y comportamiento sean idénticos en toda la plataforma.
 *
 * @param {Array<{clave: string, etiqueta: string, icono?: import('react').ElementType, total?: number}>} pestanas
 */
export default function PestanasSeccion({ pestanas, activa, onCambiar, ariaLabel }) {
  // Identificador propio por instancia: el indicador solo se desliza entre las pestañas de
  // ESTE grupo. Con un id compartido, al cambiar de sección framer-motion animaba la línea
  // desde la posición de la sección anterior y el resultado variaba según la pantalla.
  const idIndicador = useId();

  return (
    <div role="tablist" aria-label={ariaLabel} className="flex space-x-8 border-b border-slate-200 overflow-x-auto custom-scrollbar">
      {pestanas.map(({ clave, etiqueta, icono: Icono, total }) => {
        const esActiva = activa === clave;

        return (
          <button
            key={clave}
            type="button"
            role="tab"
            aria-selected={esActiva}
            onClick={() => onCambiar(clave)}
            className={`group flex items-center gap-2 pb-4 px-1 text-sm font-bold transition-all duration-300 relative whitespace-nowrap ${esActiva ? 'text-cyan-600' : 'text-slate-500 hover:text-slate-800'}`}
          >
            {Icono && <Icono className={`h-4.5 w-4.5 transition-colors ${esActiva ? 'text-cyan-500' : 'text-slate-400 group-hover:text-slate-500'}`} />}
            {etiqueta}
            {total != null && (
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${esActiva ? 'bg-cyan-50 text-cyan-700' : 'bg-slate-100 text-slate-500'}`}>{total}</span>
            )}
            {esActiva && (
              <motion.div layoutId={idIndicador} initial={false} className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-500 rounded-t-full" transition={{ type: 'spring', stiffness: 500, damping: 38, mass: 0.8 }} />
            )}
          </button>
        );
      })}
    </div>
  );
}
