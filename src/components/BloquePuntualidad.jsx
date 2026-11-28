import { CalendarClock } from 'lucide-react';
import { IconoInfo } from './panel/GloboInfo';
import { formatearDuracion } from '../utils/duracionTurno';
import { formatearFecha } from '../utils/presentacionTicket';
import { programadoPara } from '../utils/metricasTickets';
import { etiquetaPuntualidad, puntualidadDeVisita } from '../utils/puntualidad';

// Puntualidad de un servicio en campo en su detalle (RD-097): ocupa el lugar del bloque de SLA, que no aplica a un servicio
// agendado. Mismo estilo sobrio que `BloqueSla`: tinta normal, y solo el texto de un retraso va en rojo suave. Antes de iniciar
// cuenta hacia la hora programada; al iniciar dice cómo llegó el técnico («Llegó a tiempo», «Llegó 20 min tarde»).

const TEXTOS = {
  es: {
    titulo: 'Puntualidad', info: 'Qué es la puntualidad',
    queEs: (tolerancia) => `Un técnico llega a tiempo si inicia la tarea hasta ${tolerancia} min después de la hora programada. Llegar antes no cuenta como tarde.`,
    sinHora: 'Este servicio no tiene hora programada, así que no se mide la puntualidad.',
    programado: (cuando) => `Programado para ${cuando}`,
    faltan: (duracion) => `Faltan ${duracion}`,
    enTolerancia: (duracion) => `En tolerancia: quedan ${duracion}`,
    retraso: (duracion) => `Retraso de ${duracion}`,
  },
  en: {
    titulo: 'Punctuality', info: 'What punctuality means',
    queEs: (tolerancia) => `A technician arrives on time if they start the task within ${tolerancia} min after the scheduled time. Arriving early is never counted as late.`,
    sinHora: 'This service has no scheduled time, so punctuality is not measured.',
    programado: (cuando) => `Scheduled for ${cuando}`,
    faltan: (duracion) => `Starts in ${duracion}`,
    enTolerancia: (duracion) => `Within tolerance: ${duracion} left`,
    retraso: (duracion) => `${duracion} late`,
  },
};

/** `ticket`: el servicio en campo; `toleranciaMin`: la tolerancia de la empresa; `ahora`: instante actual (ms). */
export default function BloquePuntualidad({ idioma, ticket, toleranciaMin, ahora }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const programado = programadoPara(ticket);
  const llegada = puntualidadDeVisita(ticket, toleranciaMin);

  let texto = '';
  let atrasado = false;
  if (llegada) {
    texto = etiquetaPuntualidad(llegada, idioma);
    atrasado = !llegada.puntual;
  } else if (programado > 0) {
    const limite = programado + toleranciaMin * 60000;
    if (ahora < programado) texto = t.faltan(formatearDuracion(programado - ahora, idioma));
    else if (ahora <= limite) texto = t.enTolerancia(formatearDuracion(limite - ahora, idioma));
    else {
      texto = t.retraso(formatearDuracion(ahora - programado, idioma));
      atrasado = true;
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.titulo}</h4>
        <IconoInfo texto={t.queEs(toleranciaMin)} etiqueta={t.info} />
      </div>
      {programado > 0 ? (
        <>
          <p className={`inline-flex items-center gap-1.5 text-sm font-bold ${atrasado ? 'text-rose-700' : 'text-slate-900'}`}>
            <CalendarClock className={`h-4 w-4 shrink-0 ${atrasado ? '' : 'text-slate-400'}`} aria-hidden="true" />
            {texto}
          </p>
          <p className="mt-0.5 text-xs font-medium text-slate-500">{t.programado(formatearFecha({ toMillis: () => programado }, idioma, ''))}</p>
        </>
      ) : (
        <p className="text-xs font-medium text-slate-500">{t.sinHora}</p>
      )}
    </div>
  );
}
