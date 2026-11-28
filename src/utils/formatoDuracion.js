// Duración legible en minutos: «45 min», «2 h», «1 h 30 min», «3 d 4 h». La comparten Inicio, Configuración y la puntualidad
// de los servicios en campo, para que un mismo plazo se lea igual en todas las pantallas. Sin Firebase ni navegador.

export const duracionCorta = (minutos) => {
  const total = Math.round(minutos);
  if (total < 60) return `${total} min`;
  if (total % 60 === 0 && total < 1440) return `${total / 60} h`;
  const horas = Math.floor(total / 60);
  if (horas < 24) return `${horas} h ${total % 60} min`;
  return `${Math.floor(horas / 24)} d ${horas % 24} h`;
};
