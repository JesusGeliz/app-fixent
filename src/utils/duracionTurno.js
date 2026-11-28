// Formatea una duración en milisegundos como "2 h 15 min" / "15 min" / "<1 min".
export function formatearDuracion(milisegundos, idioma = 'es') {
  const minutosTotales = Math.max(0, Math.floor(milisegundos / 60000));
  if (minutosTotales < 1) return idioma === 'es' ? 'menos de 1 min' : 'under 1 min';
  const horas = Math.floor(minutosTotales / 60);
  const minutos = minutosTotales % 60;
  if (horas === 0) return `${minutos} min`;
  return minutos === 0 ? `${horas} h` : `${horas} h ${minutos} min`;
}

export function formatearHora(marcaDeTiempo, idioma = 'es') {
  return new Date(marcaDeTiempo).toLocaleTimeString(idioma === 'es' ? 'es-CO' : 'en-US', { hour: '2-digit', minute: '2-digit' });
}

// El rol guardado como 'socio' es el «Administrador principal» (ver permisosRol.js).
const ROLES = {
  socio: { es: 'Administrador principal', en: 'Principal administrator' },
  administrador: { es: 'Administrador', en: 'Administrator' },
  empleado: { es: 'Empleado base', en: 'Base employee' },
  tecnico: { es: 'Técnico', en: 'Technician' },
};

/** Etiqueta visible del rol; un rol desconocido no se disfraza de otro (devuelve «—»). */
export const etiquetaDeRol = (rol, idioma = 'es') => ROLES[rol]?.[idioma] ?? ROLES[rol]?.es ?? '—';
