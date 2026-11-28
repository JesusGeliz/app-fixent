/**
 * Lleva a la persona adonde se resuelve cada tipo de asunto de «Requieren atención ahora». Regla de las acciones
 * rápidas (RD-040): si la acción ya tiene su ventana, esa misma ventana se abre encima de la pantalla actual y
 * quien trabaja no sale de Inicio. Tienen ventana: el detalle del ticket (asignar y atender), la ficha de una
 * pausa o un bloqueo y el alta de técnico. Solo lo que no tiene ventana navega.
 */
export const resolverAsunto = (asunto, { irAlTicket, irASeccion, irABandeja, abrirTicket, abrirSuspension, anadirTecnico }) => {
  if (asunto.tipo === 'ticket') {
    const suspendido = asunto.motivos.includes('bloqueo') || asunto.motivos.includes('pausa');
    if (suspendido && abrirSuspension) abrirSuspension(asunto.ticket.id);
    else (abrirTicket ?? irAlTicket)(asunto.ticket.id);
  } else if (asunto.tipo === 'especialidad') {
    if (anadirTecnico) anadirTecnico(asunto.especialidad);
    else irASeccion('equipo');
  } else irABandeja({ filtro: 'abierta' });
};
