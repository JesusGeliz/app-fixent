// Especialidades de un técnico y si cubre la de un ticket (RN-201).
// Un técnico puede tener varias (`ID_Especialidades`, hasta MAX_ESPECIALIDADES_TECNICO). `ID_Especialidad` guarda la
// primera (la principal) y se conserva por compatibilidad: así las cuentas anteriores, que guardan una sola, siguen
// funcionando; y antes de eso solo se guardaba el nombre (`especialidad`). Todo el código pregunta por aquí, así
// los formatos conviven sin que cada pantalla tenga que conocerlos.
// «General» es una especialidad como cualquier otra: la crea la administración en la matriz y se asigna por ID.
// Solo las cuentas antiguas guardaban el texto «General» como valor por defecto para decir «sin especialidad»;
// ese texto, sin ID, se sigue leyendo como «sin especialidad».

/** Cuántas especialidades puede tener un técnico (lo valida también firestore.rules). */
export const MAX_ESPECIALIDADES_TECNICO = 5;

const TEXTO_ANTIGUO_SIN_ESPECIALIDAD = 'General';

/** Identificadores de las especialidades del técnico (vacío si solo se conoce el nombre). */
export const idsDeEspecialidad = (persona) => {
  if (Array.isArray(persona?.ID_Especialidades) && persona.ID_Especialidades.length) return persona.ID_Especialidades;
  return persona?.ID_Especialidad ? [persona.ID_Especialidad] : [];
};

/** ¿El técnico trabaja la especialidad dada ({ id, nombre })? Los registros antiguos sin ID se comparan por nombre. */
export const cubreEspecialidad = (persona, especialidad) => {
  if (!persona || !especialidad) return false;
  const ids = idsDeEspecialidad(persona);
  if (ids.length) return ids.includes(especialidad.id);
  return Boolean(persona.especialidad) && persona.especialidad !== TEXTO_ANTIGUO_SIN_ESPECIALIDAD && persona.especialidad === especialidad.nombre;
};

/**
 * Nombres de las especialidades del técnico para mostrarlos («Eléctrico, General»); vacío si no tiene ninguna.
 * Sale de la matriz vigente (renombrar una especialidad se refleja); sin ella, del texto guardado en su ficha.
 */
export const nombresDeEspecialidad = (persona, especialidades = []) => {
  const ids = idsDeEspecialidad(persona);
  const nombres = ids.map((id) => especialidades.find((e) => e.id === id)?.nombre).filter(Boolean);
  if (nombres.length) return nombres.join(', ');
  if (ids.length) return persona?.especialidad ?? '';
  return persona?.especialidad && persona.especialidad !== TEXTO_ANTIGUO_SIN_ESPECIALIDAD ? persona.especialidad : '';
};

/**
 * Campos que se guardan en la ficha del técnico para una lista de especialidades elegidas: descarta duplicados e IDs
 * que ya no existen en la matriz, respeta el máximo y deja la primera como principal.
 */
export const camposDeEspecialidades = (ids, especialidades) => {
  const validos = [...new Set(Array.isArray(ids) ? ids : [])]
    .filter((id) => especialidades.some((e) => e.id === id))
    .slice(0, MAX_ESPECIALIDADES_TECNICO);
  return {
    ID_Especialidades: validos,
    ID_Especialidad: validos[0] ?? null,
    especialidad: validos.map((id) => especialidades.find((e) => e.id === id).nombre).join(', '),
  };
};
