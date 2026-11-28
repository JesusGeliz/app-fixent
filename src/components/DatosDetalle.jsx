/**
 * Estructura única de las ventanas de detalle de Fixent: secciones con título y filas
 * «etiqueta · valor» con el mismo ritmo, para leer cualquier registro de la misma forma.
 */

export function SeccionDetalle({ titulo, children, className = '' }) {
  return (
    <section className={className}>
      <h4 className="mb-1 text-[11px] font-bold uppercase tracking-wider text-cyan-700">{titulo}</h4>
      <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 px-4">{children}</dl>
    </section>
  );
}

export function FilaDato({ etiqueta, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 pt-0.5 text-xs font-bold uppercase tracking-wider text-slate-500">{etiqueta}</dt>
      <dd className="min-w-0 text-right text-sm font-semibold text-slate-800 fx-texto">{children}</dd>
    </div>
  );
}
