import { ArrowDown, ArrowUp } from 'lucide-react';

// Control único para invertir el orden de una lista por fecha (RD-064). Por defecto lo más reciente va primero;
// la flecha indica hacia dónde se lee la lista y el texto dice, sin adivinar, qué orden está activo.

const TEXTOS = {
  es: { reciente: 'Más recientes primero', antiguo: 'Más antiguos primero', cambiar: 'Cambiar el orden', orden: 'Orden de la lista' },
  en: { reciente: 'Newest first', antiguo: 'Oldest first', cambiar: 'Change the order', orden: 'List order' },
};

/** @param {{ orden: 'reciente'|'antiguo', alCambiar: (orden: 'reciente'|'antiguo') => void, idioma: string, className?: string }} props */
export default function ControlOrden({ orden, alCambiar, idioma, className = '' }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const reciente = orden !== 'antiguo';
  const Flecha = reciente ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      onClick={() => alCambiar(reciente ? 'antiguo' : 'reciente')}
      aria-label={`${t.orden}: ${reciente ? t.reciente : t.antiguo}. ${t.cambiar}`}
      className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-50 ${className}`}
    >
      <Flecha className="h-3.5 w-3.5" aria-hidden="true" />{reciente ? t.reciente : t.antiguo}
    </button>
  );
}
