import { Clock } from 'lucide-react';
import { EstadoVacio, PeriodoTitulo, TarjetaPanel } from '../PiezasAnalitica';
import { CLASE_BOTON_SECUNDARIO } from '../estilosBoton';
import { ICONO_EVENTO, TONO_EVENTO, textoDeEvento } from './eventos';
import { codigoTicket } from '../../../utils/idCorto';
import { ubicacionDeTicket } from '../../../utils/ubicacionTicket';
import { formatearMinutos, rangoDeDia } from '../../../utils/metricasTickets';
import { novedadesEnVentana } from '../../../utils/novedadesInicio';

const TEXTOS = {
  es: {
    titulo: 'Novedades', dias: { hoy: 'hoy', ayer: 'ayer' },
    info: 'Lo que ha pasado con los tickets del día elegido, lo más reciente primero.',
    etiquetaInfo: 'Qué contiene este bloque',
    vacio: { hoy: 'Aún no hay novedades.', ayer: 'No hubo novedades.' },
    sinMas: 'Sin más novedades', verTodo: (n) => `Ver todo (${n})`, ahoraMismo: 'ahora mismo', hace: (texto) => `hace ${texto}`,
  },
  en: {
    titulo: 'Latest news', dias: { hoy: 'today', ayer: 'yesterday' },
    info: 'What has happened with the tickets of the chosen day, latest first.',
    etiquetaInfo: 'What this block contains',
    vacio: { hoy: 'No news yet.', ayer: 'There was no news.' },
    sinMas: 'No more news', verTodo: (n) => `View all (${n})`, ahoraMismo: 'just now', hace: (texto) => `${texto} ago`,
  },
};

export const MAXIMO_NOVEDADES = 3;

/**
 * «Qué me perdí» del día elegido en Inicio (Hoy o Ayer), lo más reciente primero y en tres espacios fijos (la misma
 * altura que «Requieren atención» cuando van lado a lado). No tiene selector propio: obedece al de Inicio.
 * Cada novedad dice qué pasó y quién (cuando se sabe), en qué ticket y hace cuánto; sin puntos de color (RD-067).
 */
export default function BloqueNovedades({ idioma, tickets, ubicaciones, ahora, dia, irAlTicket, alVerTodo, className = '' }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const { desde, hasta } = rangoDeDia(dia, ahora);
  const { items, total } = novedadesEnVentana(tickets, { desde, hasta: dia === 'hoy' ? ahora : hasta - 1 }, MAXIMO_NOVEDADES);

  const tiempoDesde = (marca) => {
    const minutos = (ahora - marca) / 60000;
    return minutos < 1 ? t.ahoraMismo : t.hace(formatearMinutos(minutos));
  };

  return (
    <TarjetaPanel
      className={className}
      titulo={<>{t.titulo}<PeriodoTitulo>{t.dias[dia]}</PeriodoTitulo></>}
      info={t.info}
      etiquetaInfo={t.etiquetaInfo}
    >
      {items.length === 0 ? (
        <EstadoVacio icono={Clock} texto={t.vacio[dia]} />
      ) : (
        <>
          <ul data-lista className="grid flex-1 grid-cols-1 grid-rows-[repeat(3,minmax(min-content,1fr))] divide-y divide-slate-100">
            {Array.from({ length: MAXIMO_NOVEDADES }, (_, i) => {
              const evento = items[i];
              if (!evento) {
                return <li key={`vacio-${i}`} className="flex items-center px-2 text-xs font-medium text-slate-300">{t.sinMas}</li>;
              }
              const Icono = ICONO_EVENTO[evento.tipo];
              const ubicacion = ubicacionDeTicket(evento.ticket, ubicaciones);
              return (
                <li key={evento.clave} className="flex min-h-0">
                  <button type="button" data-fila onClick={() => irAlTicket(evento.ticket.id)} className="group flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-slate-50">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONO_EVENTO[evento.tipo]}`}><Icono className="h-4 w-4" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block fx-texto text-sm font-bold text-slate-800 transition-colors group-hover:text-cyan-700 group-focus-visible:text-cyan-700">{textoDeEvento(evento, idioma, { conActor: true })}</span>
                      <span className="block fx-texto text-xs font-medium text-slate-500">{codigoTicket(evento.ticket)} · {ubicacion?.Equipo ?? evento.ticket.Titulo_Autogenerado}</span>
                      <span className="block fx-texto text-[11px] font-semibold text-slate-400">{tiempoDesde(evento.ts)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {total > MAXIMO_NOVEDADES && (
            <button type="button" onClick={alVerTodo} className={`${CLASE_BOTON_SECUNDARIO} mt-4 w-full !py-2 !text-xs`}>{t.verTodo(total)}</button>
          )}
        </>
      )}
    </TarjetaPanel>
  );
}
