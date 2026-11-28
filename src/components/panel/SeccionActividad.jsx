import { useState } from 'react';
import { ArrowLeft, History } from 'lucide-react';
import EncabezadoSeccion from './EncabezadoSeccion';
import CambioSuave from './CambioSuave';
import ConEsqueleto, { Bloque, EsqueletoLista } from './Esqueletos';
import ControlOrden from './ControlOrden';
import { EstadoVacio } from './PiezasAnalitica';
import { CLASE_BOTON_SECUNDARIO } from './estilosBoton';
import { ICONO_EVENTO, TONO_EVENTO, etiquetaMotivo, motivoDeEvento, quienDeEvento, textoDeEvento } from './inicio/eventos';
import { useAhora } from '../../hooks/useAhora';
import { useColeccionDeCuenta } from '../../hooks/useColeccionDeCuenta';
import { useEsqueleto } from '../../hooks/useEsqueleto';
import { COLECCIONES } from '../../firebase';
import { codigoTicket } from '../../utils/idCorto';
import { ubicacionDeTicket } from '../../utils/ubicacionTicket';
import { lineaDeTiempo } from '../../utils/actividadInicio';
import { ventanaDeTiempo } from '../../utils/novedadesInicio';

const TEXTOS = {
  es: {
    titulo: 'Actividad', volver: 'Inicio',
    descripcion: (n, ventana, orden) => (n === 0 ? `Sin novedades ${ventana}.` : `${n} ${n === 1 ? 'novedad' : 'novedades'} ${ventana}, ${orden === 'antiguo' ? 'de la más antigua a la más reciente' : 'de la más reciente a la más antigua'}.`),
    ventanas: { visita: 'Desde tu última visita', hora: 'Última hora', hoy: 'Hoy', ayer: 'Ayer', 7: '7 días', 30: '30 días' },
    enVentana: { visita: 'desde tu última visita', hora: 'en la última hora', hoy: 'hoy', ayer: 'ayer', 7: 'en los últimos 7 días', 30: 'en los últimos 30 días' },
    filtros: 'Periodo', mas: (n) => `Mostrar más (${n})`,
    vacio: 'No hay novedades en este periodo.',
    sinAuditoria: 'El historial detallado de cambios no está disponible ahora: se muestran los eventos que constan en cada ticket.',
  },
  en: {
    titulo: 'Activity', volver: 'Home',
    descripcion: (n, ventana, orden) => (n === 0 ? `No news ${ventana}.` : `${n} news ${n === 1 ? 'item' : 'items'} ${ventana}, ${orden === 'antiguo' ? 'oldest first' : 'newest first'}.`),
    ventanas: { visita: 'Since your last visit', hora: 'Last hour', hoy: 'Today', ayer: 'Yesterday', 7: '7 days', 30: '30 days' },
    enVentana: { visita: 'since your last visit', hora: 'in the last hour', hoy: 'today', ayer: 'yesterday', 7: 'in the last 7 days', 30: 'in the last 30 days' },
    filtros: 'Period', mas: (n) => `Show more (${n})`,
    vacio: 'No news in this period.',
    sinAuditoria: 'The detailed change history is unavailable right now: showing the events recorded on each ticket.',
  },
};

const TAMANO_PAGINA = 50;
// Orden fijo de los filtros (las claves numéricas de un objeto JS se listarían siempre primero).
const ORDEN_VENTANAS = ['visita', 'hora', 'hoy', 'ayer', '7', '30'];

/**
 * Línea de tiempo de todo lo que pasó con los tickets: tickets nuevos, asignaciones, inicios, pausas, bloqueos,
 * cierres, cancelaciones, cambios de impacto y reasignaciones. Cada novedad dice qué pasó, en qué ticket, quién y,
 * debajo, el motivo tal como lo escribió la persona.
 * Se abre en el periodo que se miraba en Inicio (`periodoInicial`); «Desde tu última visita» es su propio filtro.
 * No duplica las notificaciones: estas son hechos que requieren acción; esto es el registro.
 */
export default function SeccionActividad({ idioma, cargando: cargandoDatos = false, idCuenta, tickets, personal = [], ubicaciones, ultimaVisita, periodoInicial = null, irASeccion, irAlTicket }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const ahora = useAhora();
  const [clave, setClave] = useState(periodoInicial && Object.hasOwn(t.ventanas, periodoInicial) ? periodoInicial : 'visita');
  const [orden, setOrden] = useState('reciente');
  const [visibles, setVisibles] = useState(TAMANO_PAGINA);
  const [fallo, setFallo] = useState(false);
  // La bitácora se lee solo mientras esta página está abierta (un solo listener, filtrado por empresa).
  const { datos: auditoria, cargando: cargandoAuditoria } = useColeccionDeCuenta({ coleccion: COLECCIONES.AUDITORIA_TICKETS, idCuenta, alError: () => setFallo(true) });

  // Esqueleto de carga (RD-066): la lista espera a los tickets, a las personas y a la bitácora.
  const fase = useEsqueleto(cargandoDatos || cargandoAuditoria);
  const { desde, hasta } = ventanaDeTiempo(clave, { ahora, ultimaVisita });
  const eventos = lineaDeTiempo({ tickets, auditoria: fallo ? null : auditoria, desde, hasta, personal, orden });
  const formatoHora = new Intl.DateTimeFormat(idioma === 'es' ? 'es-CO' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  const formatoDia = new Intl.DateTimeFormat(idioma === 'es' ? 'es-CO' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' });

  const cambiarVentana = (nueva) => { setClave(nueva); setVisibles(TAMANO_PAGINA); };
  const cambiarOrden = (nuevo) => { setOrden(nuevo); setVisibles(TAMANO_PAGINA); };
  const mostrados = eventos.slice(0, visibles);

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <EncabezadoSeccion
        titulo={t.titulo}
        descripcion={fase === 'listo' ? t.descripcion(eventos.length, t.enVentana[clave], orden) : <div className="flex h-6 items-center">{fase === 'esqueleto' && <Bloque className="h-4 w-56 max-w-full" />}</div>}
        accion={<button type="button" onClick={() => irASeccion('inicio')} className={`${CLASE_BOTON_SECUNDARIO} !px-3 !py-1.5 !text-xs`}><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />{t.volver}</button>}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div role="group" aria-label={t.filtros} className="flex flex-wrap gap-2">
            {ORDEN_VENTANAS.map((valor) => (
              <button
                key={valor}
                type="button"
                aria-pressed={clave === valor}
                onClick={() => cambiarVentana(valor)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${clave === valor ? 'border-cyan-500 bg-cyan-50 text-cyan-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
              >
                {t.ventanas[valor]}
              </button>
            ))}
          </div>
          <ControlOrden orden={orden} alCambiar={cambiarOrden} idioma={idioma} />
        </div>
      </EncabezadoSeccion>

      {fallo && <p role="status" className="max-w-5xl rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{t.sinAuditoria}</p>}

      <ConEsqueleto fase={fase} idioma={idioma} esqueleto={<EsqueletoLista filas={7} />} className="flex flex-1 flex-col">
      <CambioSuave clave={`${clave}:${orden}`} className="flex flex-1 flex-col space-y-4">
        {eventos.length === 0 ? (
          <EstadoVacio icono={History} texto={t.vacio} />
        ) : (
          <>
            <ol data-lista className="max-w-5xl space-y-1">
              {mostrados.map((evento, indice) => {
                // Encabezado de día: solo cuando cambia respecto al evento anterior.
                const dia = formatoDia.format(evento.ts);
                const encabezado = indice === 0 || dia !== formatoDia.format(mostrados[indice - 1].ts) ? dia : null;
                const Icono = ICONO_EVENTO[evento.tipo];
                const ticket = evento.ticket;
                const ubicacion = ticket ? ubicacionDeTicket(ticket, ubicaciones) : null;
                const quien = quienDeEvento(evento, idioma);
                const motivo = motivoDeEvento(evento);
                return (
                  <li key={evento.clave}>
                    {encabezado && <p className="mb-1 mt-4 text-[11px] font-bold uppercase tracking-wider text-slate-500 first:mt-0">{encabezado}</p>}
                    <button
                      type="button"
                      data-fila
                      disabled={!ticket}
                      onClick={() => ticket && irAlTicket(ticket.id)}
                      className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition-colors hover:bg-slate-50 disabled:cursor-default disabled:hover:bg-white"
                    >
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONO_EVENTO[evento.tipo]}`}><Icono className="h-4 w-4" aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="block fx-texto text-sm font-bold text-slate-900">{textoDeEvento(evento, idioma)}</span>
                        <span className="block fx-texto text-xs font-medium text-slate-500">{ticket ? `${codigoTicket(ticket)} · ${ubicacion?.Equipo ?? ticket.Titulo_Autogenerado}` : '—'}</span>
                        {quien && <span className="block fx-texto text-xs font-medium text-slate-500">{quien}</span>}
                        {motivo && <span className="block fx-texto text-xs font-medium text-slate-700"><span className="font-bold text-slate-500">{etiquetaMotivo(idioma)}:</span> {motivo}</span>}
                      </span>
                      <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-500">{formatoHora.format(evento.ts)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {eventos.length > visibles && (
              <button type="button" onClick={() => setVisibles(visibles + TAMANO_PAGINA)} className={`${CLASE_BOTON_SECUNDARIO} self-start !py-2 !text-xs`}>{t.mas(eventos.length - visibles)}</button>
            )}
          </>
        )}
      </CambioSuave>
      </ConEsqueleto>
    </div>
  );
}
