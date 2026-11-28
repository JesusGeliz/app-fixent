import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Franja que se despliega al pulsarla y empuja hacia abajo el contenido que sigue. Nace cerrada: el detalle
 * largo (ubicación, datos del ticket…) no estorba hasta que se pide. El contenido son filas <FilaDato>.
 */
export default function TiraPlegable({ titulo, icono: Icono, children }) {
  const [abierta, setAbierta] = useState(false);
  const id = useId();
  return (
    <section className="rounded-xl border border-slate-100 bg-white">
      <button
        type="button"
        aria-expanded={abierta}
        aria-controls={id}
        onClick={() => setAbierta((valor) => !valor)}
        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
      >
        {Icono && <Icono className="h-4 w-4 shrink-0 text-cyan-600" aria-hidden="true" />}
        <span className="min-w-0 flex-1 fx-texto">{titulo}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${abierta ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {abierta && (
        <dl id={id} className="animate-in fade-in slide-in-from-top-1 divide-y divide-slate-100 border-t border-slate-100 px-4 duration-150">{children}</dl>
      )}
    </section>
  );
}
