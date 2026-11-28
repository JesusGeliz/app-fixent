// Notificaciones de la campana (RD-067): siempre de la más reciente a la más antigua, y los avisos del mismo tipo
// (hoy, «ticket sin técnico disponible») se juntan en uno solo que dice cuántos son; al tocarlo se ven cuáles.
// La urgencia se ve por la marca visual del aviso, nunca por reordenarlo: el orden es siempre el del tiempo.
// Funciones puras: no tocan Firebase ni guardan nada; cada aviso sigue existiendo por separado en la base.

/** Marca de tiempo en milisegundos de un aviso (número, Timestamp de Firestore o ausente). */
export const marcaDeAviso = (aviso) => {
  const valor = aviso?.timestamp;
  if (!valor) return 0;
  if (typeof valor === 'number') return valor;
  if (typeof valor.toMillis === 'function') return valor.toMillis();
  return 0;
};

/** Más reciente primero. Con la misma marca decide el identificador, para que el orden nunca cambie solo. */
export const ordenarRecientesPrimero = (lista) =>
  [...lista].sort((a, b) => marcaDeAviso(b) - marcaDeAviso(a) || String(b.id).localeCompare(String(a.id)));

// Tipos de aviso que se agrupan. `reconoce` mira el identificador del documento (`<cuenta>_sinTecnico_<ticket>`).
const GRUPOS = [
  {
    clave: 'sinTecnico',
    reconoce: (aviso) => /_sinTecnico_/.test(String(aviso.id)),
    titulo: (n) => ({ es: `${n} tickets sin técnico disponible`, en: `${n} tickets with no technician available` }),
    mensaje: (n) => ({ es: `${n} tickets no encontraron técnicos activos. Toque para ver cuáles.`, en: `${n} tickets found no active technicians. Tap to see which.` }),
    destino: { estado: 'sinTecnico' },
  },
];

/**
 * Devuelve la lista lista para mostrar: ordenada y con los grupos de 2 o más avisos reemplazados por un solo aviso
 * `{ grupo: true, miembros, … }` que ocupa el lugar del más reciente de ellos. Un grupo está leído solo si todos lo están.
 */
export const agruparNotificaciones = (lista) => {
  const ordenada = ordenarRecientesPrimero(lista);
  const porClave = new Map();
  ordenada.forEach((aviso) => {
    const grupo = GRUPOS.find((g) => g.reconoce(aviso));
    if (grupo) porClave.set(grupo.clave, [...(porClave.get(grupo.clave) ?? []), aviso]);
  });
  const resultado = [];
  const yaPuestos = new Set();
  ordenada.forEach((aviso) => {
    const grupo = GRUPOS.find((g) => g.reconoce(aviso));
    const miembros = grupo ? porClave.get(grupo.clave) : null;
    if (!grupo || miembros.length < 2) { resultado.push(aviso); return; }
    if (yaPuestos.has(grupo.clave)) return;
    yaPuestos.add(grupo.clave);
    resultado.push({
      id: `grupo:${grupo.clave}`,
      grupo: true,
      clave: grupo.clave,
      miembros,
      tipo: miembros[0].tipo,
      titulo: grupo.titulo(miembros.length),
      mensaje: grupo.mensaje(miembros.length),
      timestamp: marcaDeAviso(miembros[0]),
      leido: miembros.every((m) => m.leido),
      snoozed: miembros.every((m) => m.snoozed),
      expandido: false,
      destino: grupo.destino,
    });
  });
  return resultado;
};

/** Cuántos avisos distintos hay sin leer (un grupo cuenta como uno), sin contar los pospuestos. */
export const contarSinLeer = (lista) => lista.filter((aviso) => !aviso.leido && !aviso.snoozed).length;
