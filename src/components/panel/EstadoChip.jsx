// Etiqueta de estado Activo / Inactivo, la misma en tablas y en ventanas de detalle.
export default function EstadoChip({ estado, idioma }) {
  const activo = estado === 'Activo' || estado === 'Active';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${activo ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${activo ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {activo ? (idioma === 'es' ? 'Activo' : 'Active') : (idioma === 'es' ? 'Inactivo' : 'Inactive')}
    </span>
  );
}
