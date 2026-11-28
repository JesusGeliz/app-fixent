// Jornada del equipo técnico: une cada técnico del equipo con el estado de turno que guarda su cuenta
// de acceso (`usuarios/{uid}`: estadoTurno + estadoTurnoDesde). Funciones puras.

/** Map idTecnico → { estado: 'activo'|'pausado'|'inactivo', desde } para los técnicos con cuenta de acceso. */
export const jornadaPorTecnico = (personal, cuentas) => {
  const porUid = new Map((cuentas ?? []).map((c) => [c.uid, c]));
  const mapa = new Map();
  personal
    .filter((p) => (p.rol || 'tecnico') === 'tecnico' && p.uidAuth)
    .forEach((p) => {
      const cuenta = porUid.get(p.uidAuth);
      if (cuenta) mapa.set(p.id, { estado: cuenta.estadoTurno, desde: cuenta.desde });
    });
  return mapa;
};

/** Conteo de técnicos activos del equipo por estado de jornada; un técnico sin estado cuenta como fuera de jornada. */
export const contarJornadas = (personal, mapa) => {
  const conteo = { activo: 0, pausado: 0, inactivo: 0 };
  personal
    .filter((p) => (p.rol || 'tecnico') === 'tecnico' && p.estado === 'Activo')
    .forEach((p) => {
      const estado = mapa.get(p.id)?.estado;
      conteo[estado === 'activo' || estado === 'pausado' ? estado : 'inactivo'] += 1;
    });
  return conteo;
};
