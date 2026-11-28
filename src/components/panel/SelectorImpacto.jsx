import { IMPACTOS } from '../../utils/metricasTickets';

// Selector de impacto de «Nuevo ticket» (trabajo en las sedes y servicio en campo): una sola pieza para los dos formularios,
// de modo que se vean y se comporten igual. Solo lo ve la administración.

const ESTILO_IMPACTO = {
  Bajo: 'border-slate-200 bg-slate-100 text-slate-700',
  Medio: 'border-amber-200 bg-amber-50 text-amber-700',
  Alto: 'border-orange-200 bg-orange-50 text-orange-700',
  'Crítico': 'border-rose-200 bg-rose-50 text-rose-700',
};

/** `nombre`: nombre del grupo de opciones (único en la pantalla); `etiquetas`: texto de cada nivel en el idioma activo. */
export default function SelectorImpacto({ valor, onChange, titulo, ayuda, etiquetas, nombre = 'impacto' }) {
  return (
    <fieldset>
      <legend className="mb-1 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
        {titulo}{ayuda && <span className="font-semibold normal-case tracking-normal text-slate-400"> · {ayuda}</span>}
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[...IMPACTOS].reverse().map((nivel) => (
          <label key={nivel} className="cursor-pointer">
            <input type="radio" name={nombre} value={nivel} checked={valor === nivel} onChange={() => onChange(nivel)} className="peer sr-only" />
            <span className={`flex items-center justify-center rounded-xl border px-3 py-2 text-sm font-bold transition-all peer-checked:ring-2 peer-checked:ring-cyan-500 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-500 ${ESTILO_IMPACTO[nivel]} ${valor === nivel ? '' : 'opacity-70 hover:opacity-100'}`}>{etiquetas[nivel]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
