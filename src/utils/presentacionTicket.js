// Presentación común de tickets (bandeja del administrador y bandeja del técnico):
// colores de impacto y estado, y formato de fechas. Una sola definición para toda la app.

export const ESTILO_IMPACTO = {
  Bajo: 'bg-slate-100 text-slate-700 border-slate-200',
  Medio: 'bg-amber-50 text-amber-700 border-amber-200',
  Alto: 'bg-orange-50 text-orange-700 border-orange-200',
  'Crítico': 'bg-rose-50 text-rose-700 border-rose-200',
};

export const ESTILO_ESTADO = {
  Abierto: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  'En Progreso': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Cerrado: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Cancelado: 'bg-slate-100 text-slate-500 border-slate-200',
};

// Detalle del ticket (RD-064): el estado va como etiqueta y solo el estado y el impacto llevan un punto de color.
export const TEXTO_ESTADO = {
  Abierto: 'text-cyan-700', 'En Progreso': 'text-indigo-700', Cerrado: 'text-emerald-700', Cancelado: 'text-slate-500',
};
export const PUNTO_ESTADO = {
  Abierto: 'bg-cyan-500', 'En Progreso': 'bg-indigo-500', Cerrado: 'bg-emerald-500', Cancelado: 'bg-slate-400',
};
export const PUNTO_IMPACTO = {
  Bajo: 'bg-slate-400', Medio: 'bg-amber-500', Alto: 'bg-orange-500', 'Crítico': 'bg-rose-500',
};

export const aMilisegundos = (valor) => (valor && typeof valor.toMillis === 'function' ? valor.toMillis() : null);

export const formatearFecha = (valor, idioma, textoVacio) => {
  const ms = aMilisegundos(valor);
  if (!ms) return textoVacio;
  return new Intl.DateTimeFormat(idioma === 'es' ? 'es-CO' : 'en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(ms));
};
