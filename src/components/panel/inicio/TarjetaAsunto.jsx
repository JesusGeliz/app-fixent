import { AlertTriangle, ArrowRight, Ban, CalendarClock, Clock, PauseCircle, Repeat, UserX, Users, Wrench } from 'lucide-react';
import { CLASE_BOTON_SECUNDARIO } from '../estilosBoton';
import { codigoEspecialidad, codigoTicket, idCortoPersonal } from '../../../utils/idCorto';
import { codigoUbicacion, ubicacionDeTicket } from '../../../utils/ubicacionTicket';
import { formatearMinutos } from '../../../utils/metricasTickets';
import { motivoLegible } from '../../../utils/suspension';

const TEXTOS = {
  es: {
    espera: 'Espera', sinEspera: 'Sin tickets pendientes',
    motivos: { sla: 'Plazo vencido', horaVencida: 'Hora vencida sin iniciar', proximoSinTecnico: 'Servicio próximo sin técnico', sinTecnico: 'Sin técnico', bloqueo: 'Bloqueado', pausa: 'En pausa' },
    reincidencia: (n) => `${n} tickets del mismo activo en 90 días`,
    especialidadMotivo: (n) => (n > 0 ? `Sin técnicos activos · ${n} ${n === 1 ? 'ticket abierto' : 'tickets abiertos'}` : 'Sin técnicos activos'),
    libreMotivo: 'En jornada sin tickets, con tickets sin técnico',
    acciones: { asignar: 'Asignar técnico', atender: 'Atender ticket', bloqueo: 'Revisar bloqueo', pausa: 'Revisar pausa', anadir: 'Añadir técnico', trabajo: 'Asignar trabajo' },
  },
  en: {
    espera: 'Waiting', sinEspera: 'No pending tickets',
    motivos: { sla: 'Past deadline', horaVencida: 'Scheduled time passed, not started', proximoSinTecnico: 'Upcoming service without technician', sinTecnico: 'No technician', bloqueo: 'Blocked', pausa: 'Paused' },
    reincidencia: (n) => `${n} tickets for the same asset in 90 days`,
    especialidadMotivo: (n) => (n > 0 ? `No active technicians · ${n} open ${n === 1 ? 'ticket' : 'tickets'}` : 'No active technicians'),
    libreMotivo: 'On shift with no tickets, while tickets lack a technician',
    acciones: { asignar: 'Assign technician', atender: 'Handle ticket', bloqueo: 'Review block', pausa: 'Review pause', anadir: 'Add technician', trabajo: 'Assign work' },
  },
};

const ICONO_MOTIVO = { sla: AlertTriangle, horaVencida: Clock, proximoSinTecnico: CalendarClock, sinTecnico: UserX, bloqueo: Ban, pausa: PauseCircle, reincidencia: Repeat };
const TONO = {
  critico: 'bg-rose-50 text-rose-700',
  atencion: 'bg-amber-50 text-amber-700',
};

/** Describe un asunto en sus cuatro partes: qué es, motivo, cuánto lleva esperando y la acción que lo resuelve. */
const describir = (asunto, { idioma, ubicaciones }) => {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  if (asunto.tipo === 'ticket') {
    const { ticket, motivos } = asunto;
    const ubicacion = ubicacionDeTicket(ticket, ubicaciones);
    const grave = motivos.includes('sla') || motivos.includes('horaVencida') || motivos.includes('bloqueo');
    const detalleSuspension = motivoLegible(ticket.Suspension_Motivo, idioma);
    const motivo = motivos
      .map((m) => {
        if (m === 'reincidencia') return t.reincidencia(asunto.repeticiones);
        return (m === 'bloqueo' || m === 'pausa') && detalleSuspension ? `${t.motivos[m]} · ${detalleSuspension}` : t.motivos[m];
      })
      .join(' · ');
    const accion = motivos.includes('bloqueo') ? t.acciones.bloqueo : motivos.includes('pausa') ? t.acciones.pausa : (ticket.ID_Tecnico ? t.acciones.atender : t.acciones.asignar);
    return {
      Icono: ICONO_MOTIVO[motivos[0]],
      tono: grave ? TONO.critico : TONO.atencion,
      titulo: ubicacion?.Equipo ?? ticket.Titulo_Autogenerado,
      referencia: `${codigoTicket(ticket)}${ubicacion ? ` · ${codigoUbicacion(ubicacion, idioma)} · ${ubicacion.Sede}` : ''}`,
      motivo,
      accion,
    };
  }
  if (asunto.tipo === 'especialidad') {
    return {
      Icono: Wrench,
      tono: TONO.atencion,
      titulo: asunto.especialidad.nombre,
      referencia: codigoEspecialidad(asunto.especialidad),
      motivo: t.especialidadMotivo(asunto.abiertos),
      accion: t.acciones.anadir,
    };
  }
  return {
    Icono: Users,
    tono: TONO.atencion,
    titulo: asunto.tecnico.nombre,
    referencia: idCortoPersonal(asunto.tecnico),
    motivo: t.libreMotivo,
    accion: t.acciones.trabajo,
  };
};

/**
 * Tarjeta de un asunto de «Requieren atención ahora»: qué es, motivo (frase corta), cuánto lleva esperando
 * y un botón con verbo que lleva directo adonde se resuelve. No muestra IDs largos ni columnas fijas.
 */
export default function TarjetaAsunto({ asunto, idioma, ubicaciones, alAccion }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const { Icono, tono, titulo, referencia, motivo, accion } = describir(asunto, { idioma, ubicaciones });
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-slate-200 bg-white px-4 py-4">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tono}`}><Icono className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1 basis-48 space-y-1">
        <p className="fx-texto text-sm font-bold text-slate-900">{titulo}</p>
        <p className="fx-texto text-xs font-semibold text-slate-700">{motivo}</p>
        <p className="fx-texto text-[11px] font-medium text-slate-400">{referencia}</p>
      </div>
      <div className="shrink-0 space-y-1 text-right">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t.espera}</p>
        <p className="whitespace-nowrap text-sm font-bold tabular-nums text-slate-800">
          {asunto.esperaMs === null ? <span className="text-xs font-semibold text-slate-500">{t.sinEspera}</span> : formatearMinutos(asunto.esperaMs / 60000)}
        </p>
      </div>
      <button type="button" data-fila onClick={() => alAccion(asunto)} className={`${CLASE_BOTON_SECUNDARIO} shrink-0 !px-4 !py-2 !text-xs max-sm:w-full`}>
        {accion} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </li>
  );
}
