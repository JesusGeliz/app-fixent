import { CalendarClock, CheckCircle2, Clock, Truck, Wrench } from 'lucide-react';
import { CLASE_TEXTO_TOCABLE } from '../estilosBoton';
import { codigoTicket } from '../../../utils/idCorto';
import { formatearHora } from '../../../utils/duracionTurno';
import { etiquetaPuntualidad } from '../../../utils/puntualidad';

// Una visita en la Agenda (RD-099). Es un botón: al tocarla se abre el ticket en su ventana, sin salir de la Agenda.
// La situación se dice con texto y con icono, nunca solo con color. `compacta` es la versión de la cuadrícula semanal
// (hora y cliente); la completa, de la vista de un día, añade la dirección, el código y, si ya se inició, la llegada.

const TEXTOS = {
  es: {
    situaciones: { programada: 'Programada', enCamino: 'En camino', enCurso: 'En progreso', vencida: 'Hora vencida', cerrada: 'Cerrada' },
    sinCliente: 'Sin nombre de cliente', abrir: 'Abrir el ticket',
  },
  en: {
    situaciones: { programada: 'Scheduled', enCamino: 'On the way', enCurso: 'In progress', vencida: 'Past its time', cerrada: 'Closed' },
    sinCliente: 'No client name', abrir: 'Open the ticket',
  },
};

const ESTILOS = {
  programada: { borde: 'border-l-cyan-400', chip: 'border-cyan-200 bg-cyan-50 text-cyan-700', icono: CalendarClock },
  enCamino: { borde: 'border-l-cyan-500', chip: 'border-cyan-200 bg-cyan-50 text-cyan-700', icono: Truck },
  enCurso: { borde: 'border-l-indigo-500', chip: 'border-indigo-200 bg-indigo-50 text-indigo-700', icono: Wrench },
  vencida: { borde: 'border-l-rose-500', chip: 'border-rose-200 bg-rose-50 text-rose-700', icono: Clock },
  cerrada: { borde: 'border-l-emerald-500', chip: 'border-emerald-200 bg-emerald-50 text-emerald-700', icono: CheckCircle2 },
};

export default function TarjetaVisita({ visita, idioma, compacta = false, alAbrir }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const { ticket, situacion, puntualidad, inicio } = visita;
  const estilo = ESTILOS[situacion] ?? ESTILOS.programada;
  const Icono = estilo.icono;
  const hora = formatearHora(inicio, idioma);
  const cliente = ticket.Cliente || ticket.Titulo_Autogenerado || t.sinCliente;
  const etiquetaSituacion = t.situaciones[situacion] ?? situacion;
  const etiquetaLlegada = etiquetaPuntualidad(puntualidad, idioma);

  if (compacta) {
    return (
      <button
        type="button"
        onClick={() => alAbrir(visita.id)}
        aria-label={`${t.abrir}: ${hora}, ${cliente}, ${etiquetaSituacion}`}
        className={`group block w-full min-w-0 rounded-lg border border-l-4 border-slate-200 ${estilo.borde} bg-white px-2 py-1.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50`}
      >
        <span className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
          <Icono className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">{hora}</span>
        </span>
        <span className={`block truncate text-xs font-semibold text-slate-900 ${CLASE_TEXTO_TOCABLE}`} title={cliente}>{cliente}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => alAbrir(visita.id)}
      aria-label={`${t.abrir}: ${hora}, ${cliente}, ${etiquetaSituacion}`}
      className={`group flex w-full min-w-0 items-start gap-3 rounded-xl border border-l-4 border-slate-200 ${estilo.borde} bg-white px-3 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50`}
    >
      <span className="w-20 shrink-0 whitespace-nowrap text-sm font-bold text-slate-900">{hora}</span>
      <span className="min-w-0 flex-1">
        <span className={`block fx-texto text-sm font-bold text-slate-900 ${CLASE_TEXTO_TOCABLE}`}>{cliente}</span>
        {ticket.Direccion && <span className="block fx-texto text-xs font-medium text-slate-500">{ticket.Direccion}</span>}
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${estilo.chip}`}>
            <Icono className="h-3 w-3" aria-hidden="true" /> {etiquetaSituacion}
          </span>
          {etiquetaLlegada && <span className={`text-[11px] font-bold ${puntualidad?.puntual ? 'text-slate-600' : 'text-rose-700'}`}>{etiquetaLlegada}</span>}
          <span className="text-[11px] font-semibold text-slate-400">{codigoTicket(ticket)}</span>
        </span>
      </span>
    </button>
  );
}
