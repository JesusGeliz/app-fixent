import { Search, XCircle } from 'lucide-react';
import Desplegable from './Desplegable';
import BotonIcono from './panel/BotonIcono';

/**
 * Piezas únicas de filtrado de listas en Fixent (tickets, etiquetas QR y búsqueda global).
 * Orden fijo: primero el buscador (con "Limpiar filtros" y el contador a su derecha) y debajo
 * los filtros en una cuadrícula de columnas iguales, cada uno con su etiqueta visible.
 */

export function BuscadorLista({ valor, onChange, placeholder, ariaLabel, textoLimpiar }) {
  return (
    <div className="group relative w-full md:max-w-md md:flex-1">
      <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-cyan-600" />
      <input
        type="text"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        autoComplete="off"
        className={`w-full rounded-full border border-slate-200 bg-slate-50 py-2.5 pl-10 ${valor ? 'pr-10' : 'pr-4'} text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-1 focus:ring-cyan-500/50`}
      />
      {valor && (
        <BotonIcono etiqueta={textoLimpiar} claseRaiz="absolute right-3.5 top-1/2 -translate-y-1/2" onClick={() => onChange('')} className="text-slate-400 transition-colors hover:text-red-500">
          <XCircle className="h-4 w-4" aria-hidden="true" />
        </BotonIcono>
      )}
    </div>
  );
}

export function FiltroLista({ etiqueta, valor, onChange, opciones }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{etiqueta}</p>
      <Desplegable variante="filtro" className="w-full" ariaLabel={etiqueta} valor={valor} onChange={onChange} opciones={opciones} resaltado={valor !== (opciones[0]?.valor ?? '')} />
    </div>
  );
}

export default function BarraFiltros({ buscador, children, hayFiltros = false, onLimpiar, textoLimpiar, resumen = null, className = '' }) {
  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {buscador}
        <div className="flex items-center gap-3 md:ml-auto">
          {resumen && <p className="text-xs font-semibold text-slate-500" aria-live="polite">{resumen}</p>}
          {hayFiltros && (
            <button type="button" onClick={onLimpiar} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold text-cyan-700 transition-colors hover:bg-cyan-50">
              <XCircle className="h-4 w-4" /> {textoLimpiar}
            </button>
          )}
        </div>
      </div>
      {children && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>}
    </div>
  );
}
