// Plan de la asignación automática (RN-201 y RD-104). Función pura: recibe lo que hay en la empresa y devuelve, en orden de
// llegada, qué pasaría con cada ticket que espera técnico. El motor (`useMotorTickets`) solo ejecuta este plan: así lo que se
// prueba aquí es lo que ocurre en la aplicación.
//
// Un ticket entra al plan si está abierto, sin técnico, sin origen de asignación (nadie lo asignó ni lo tomó), con categoría, no
// es un servicio en campo (esos los agenda y asigna la administración) y su especialidad tiene ruteo automático.

import { aMilis } from './metricasTickets.js';
import { idsDeEspecialidad } from './especialidadesTecnico.js';
import { esServicioEnCampo } from './servicioCampo.js';
import { ubicacionDeTicket } from './ubicacionTicket.js';
import { cargasDeTecnicos, elegirTecnico, tecnicosActivos } from './asignacionPorSede.js';

const porLlegada = (a, b) => aMilis(a.Creado_En) - aMilis(b.Creado_En);

/** ¿Está el ticket esperando que el motor le asigne técnico? */
export const esperaAsignacionAutomatica = (ticket) =>
  ticket.Estado === 'Abierto' && !ticket.ID_Tecnico && !ticket.Origen_Asignacion && Boolean(ticket.ID_Categoria_Falla) && !esServicioEnCampo(ticket);

/**
 * Qué hacer con cada ticket que espera técnico, en orden de llegada. Cada elemento es
 * `{ ticket, especialidad, tecnico, motivo }`: `tecnico` es null cuando nadie puede recibirlo y `motivo` dice por qué
 * (`MOTIVO_ASIGNACION`: sin técnicos que cubran la especialidad o todos en el límite de carga).
 * La carga de cada técnico sube con cada asignación del plan: el segundo ticket ya ve que el primero lo tomó.
 */
export const planificarAsignaciones = ({ tickets = [], ubicaciones = [], personal = [], especialidades = [], limiteCarga = Infinity }) => {
  const cargas = cargasDeTecnicos(tickets);
  const activos = tecnicosActivos(personal);
  const plan = [];

  [...tickets].sort(porLlegada).filter(esperaAsignacionAutomatica).forEach((ticket) => {
    const especialidad = especialidades.find((e) => e.id === ticket.ID_Categoria_Falla);
    if (!especialidad || (especialidad.tipo_ruteo ?? 'automatico') !== 'automatico') return;

    const candidatos = activos.filter((p) => idsDeEspecialidad(p).includes(ticket.ID_Categoria_Falla));
    const sedeTicket = ubicacionDeTicket(ticket, ubicaciones)?.Sede ?? '';
    const { tecnico, motivo } = elegirTecnico({ candidatos, sedeTicket, cargas, limite: limiteCarga });
    if (tecnico) cargas.set(tecnico.id, (cargas.get(tecnico.id) ?? 0) + 1);
    plan.push({ ticket, especialidad, tecnico, motivo });
  });

  return plan;
};
