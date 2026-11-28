import { useState } from 'react';
import { ArrowLeft, Clock, ListChecks } from 'lucide-react';
import { formatearFecha } from '../utils/presentacionTicket';
import { CLASE_BOTON_SECUNDARIO, CLASE_TEXTO_TOCABLE_SOLO } from './panel/estilosBoton';
import ControlOrden from './panel/ControlOrden';
import { avisoSinConexion, causaDeEvento, etiquetaMotivo, motivoDeEvento, quienDeEvento, textoDeEvento } from './panel/inicio/eventos';

// Seguimiento unificado de un ticket (reemplaza al antiguo «Historial»): un solo recorrido con qué pasó, cuándo y quién.
// En el detalle se ven los tres últimos movimientos, con más aire entre ellos, y el acceso a todos solo cuando hay más de
// tres (RD-067). La vista completa tiene el título, el orden y el botón de volver fijos arriba, y solo la lista hace scroll.
// El orden por defecto es el más reciente primero y el control para invertirlo aparece con dos o más movimientos. Los puntos de
// la línea son neutros (sin color por tipo). Los textos de cada movimiento son los mismos que usan Novedades y Actividad
// (`inicio/eventos.js`): qué pasó arriba y, debajo, «fecha · quién» (o «Automático»).

const EN_RESUMEN = 3;

const TEXTOS = {
  es: {
    titulo: 'Seguimiento', completo: 'Seguimiento completo', verCompleto: 'Ver seguimiento completo', volver: 'Volver al detalle',
    resumenEventos: (n, orden) => `${n} ${n === 1 ? 'movimiento' : 'movimientos'}${n > 1 ? `, ${orden === 'antiguo' ? 'del más antiguo al más reciente' : 'del más reciente al más antiguo'}` : ''}`,
    vacio: 'Aún no hay movimientos.',
    transcurrido: 'Tiempo transcurrido',
    limitado: 'Se muestra lo registrado en el ticket: el historial detallado de cambios no está disponible en este momento.',
  },
  en: {
    titulo: 'Follow-up', completo: 'Full follow-up', verCompleto: 'View full follow-up', volver: 'Back to details',
    resumenEventos: (n, orden) => `${n} ${n === 1 ? 'event' : 'events'}${n > 1 ? `, ${orden === 'antiguo' ? 'oldest first' : 'newest first'}` : ''}`,
    vacio: 'No activity yet.',
    transcurrido: 'Elapsed time',
    limitado: 'Showing what the ticket itself records: the detailed change history is not available right now.',
  },
};

const textosDe = (idioma) => TEXTOS[idioma] ?? TEXTOS.es;

function Linea({ eventos, idioma, completo, espacioso = false }) {
  return (
    <ol className={`border-l-2 border-slate-100 pl-5 ${espacioso ? 'space-y-5' : 'space-y-3.5'}`}>
      {eventos.map((e) => {
        const quien = quienDeEvento(e, idioma);
        const motivo = completo ? motivoDeEvento(e) : null;
        const causa = completo ? causaDeEvento(e, idioma) : null;
        const sinRed = completo && e.declaradoMs ? avisoSinConexion(e, idioma, formatearFecha({ toMillis: () => e.declaradoMs }, idioma, '')) : null;
        return (
          <li key={e.clave} className="relative">
            <span className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-300" aria-hidden="true" />
            <p className="break-words text-sm font-bold text-slate-800">{textoDeEvento(e, idioma)}</p>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              {formatearFecha({ toMillis: () => e.ts }, idioma, '')}{quien ? ` · ${quien}` : ''}
            </p>
            {motivo && <p className="mt-1 break-words text-xs font-medium text-slate-600"><span className="font-bold text-slate-500">{etiquetaMotivo(idioma)}:</span> {motivo}</p>}
            {causa && <p className="mt-1 break-words text-xs font-medium text-slate-600"><span className="font-bold text-slate-500">{causa.etiqueta}:</span> {causa.texto}</p>}
            {sinRed && <p className="mt-1 break-words text-xs font-medium text-slate-600">{sinRed}</p>}
          </li>
        );
      })}
    </ol>
  );
}

/** Resumen para el detalle: los tres últimos movimientos, el tiempo transcurrido y, solo si hay más de tres, el acceso a todos. */
export function SeguimientoResumen({ eventos, idioma, transcurrido, alVerCompleto }) {
  const t = textosDe(idioma);
  return (
    <div>
      <h4 className="mb-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.titulo}</h4>
      {eventos.length === 0 ? (
        <p className="text-xs font-medium text-slate-500">{t.vacio}</p>
      ) : (
        <Linea eventos={eventos.slice(0, EN_RESUMEN)} idioma={idioma} completo={false} espacioso />
      )}
      {transcurrido && (
        <p className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> {t.transcurrido}: {transcurrido}</p>
      )}
      {eventos.length > EN_RESUMEN && (
        <button
          type="button"
          onClick={alVerCompleto}
          className={`mt-3 flex items-center gap-1.5 rounded text-xs font-bold text-slate-600 ${CLASE_TEXTO_TOCABLE_SOLO}`}
        >
          <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />{t.verCompleto} ({eventos.length})
        </button>
      )}
    </div>
  );
}

/**
 * Vista completa: ocupa todo el cuerpo de la ventana. El título, el orden y «Volver al detalle» quedan fijos arriba y solo la
 * lista hace scroll (el padre le da altura limitada: `flex min-h-0 flex-1 flex-col`).
 */
export function SeguimientoCompleto({ eventos, idioma, limitado, alVolver }) {
  const t = textosDe(idioma);
  const [orden, setOrden] = useState('reciente');
  // Los eventos llegan del más reciente al más antiguo; «más antiguo primero» es la misma lista al revés.
  const ordenados = orden === 'antiguo' ? [...eventos].reverse() : eventos;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
        <div className="min-w-0">
          <h3 className="text-base font-bold tracking-tight text-slate-900">{t.completo}</h3>
          <p className="text-xs font-medium text-slate-500">{t.resumenEventos(eventos.length, orden)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {eventos.length > 1 && <ControlOrden orden={orden} alCambiar={setOrden} idioma={idioma} />}
          <button type="button" onClick={alVolver} className={`${CLASE_BOTON_SECUNDARIO} !px-3 !py-1.5 !text-xs`}><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />{t.volver}</button>
        </div>
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {limitado && <p role="status" className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">{t.limitado}</p>}
        {ordenados.length === 0 ? <p className="text-sm font-medium text-slate-500">{t.vacio}</p> : <Linea eventos={ordenados} idioma={idioma} completo espacioso />}
      </div>
    </div>
  );
}
