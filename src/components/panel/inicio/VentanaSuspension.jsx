import { useEffect } from 'react';
import { ArrowRight, Ban, Pause, X } from 'lucide-react';
import { CLASE_BOTON_SECUNDARIO } from '../estilosBoton';
import { useAhora } from '../../../hooks/useAhora';
import { codigoTicket } from '../../../utils/idCorto';
import { codigoUbicacion, ubicacionDeTicket } from '../../../utils/ubicacionTicket';
import { formatearDuracion } from '../../../utils/duracionTurno';
import { aMilisegundos, formatearFecha } from '../../../utils/presentacionTicket';
import { TEXTOS_SUSPENSION, motivoLegible, suspensionDe } from '../../../utils/suspension';
import BotonIcono from '../BotonIcono';

const TEXTOS = {
  es: {
    bloqueo: 'Ticket bloqueado', pausa: 'Ticket en pausa', cerrar: 'Cerrar', irABandeja: 'Ir a Bandejas de tickets',
    motivo: 'Motivo', detalle: 'Detalle', desde: 'Desde', lleva: 'Lleva', por: 'Registrado por',
    sinDetalle: 'Sin detalle adicional.', justoAhora: 'Justo ahora',
    ayudaBloqueo: 'El técnico no puede avanzar. Contáctalo o resuelve la causa; él reanuda la tarea.',
    ayudaPausa: 'El técnico detuvo la tarea y la reanuda cuando pueda.',
    yaNo: 'Este ticket ya no está pausado ni bloqueado: el técnico retomó la tarea.',
  },
  en: {
    bloqueo: 'Blocked ticket', pausa: 'Paused ticket', cerrar: 'Close', irABandeja: 'Go to Ticket inboxes',
    motivo: 'Reason', detalle: 'Detail', desde: 'Since', lleva: 'For', por: 'Recorded by',
    sinDetalle: 'No additional detail.', justoAhora: 'Just now',
    ayudaBloqueo: 'The technician cannot move forward. Contact them or resolve the cause; they resume the task.',
    ayudaPausa: 'The technician stopped the task and will resume it when possible.',
    yaNo: 'This ticket is no longer paused or blocked: the technician resumed the task.',
  },
};

/**
 * Acción rápida de un asunto «bloqueado» o «en pausa larga»: ficha corta encima de Inicio con el motivo, el detalle,
 * cuánto lleva y quién la registró, y un botón para ir a la Bandeja. Al cerrarla la persona sigue donde estaba.
 */
export default function VentanaSuspension({ ticket, idioma, ubicaciones, personal, alCerrar, alIrALaBandeja }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const ts = TEXTOS_SUSPENSION[idioma] ?? TEXTOS_SUSPENSION.es;
  const ahora = useAhora();
  const suspension = suspensionDe(ticket);
  const ubicacion = ubicacionDeTicket(ticket, ubicaciones);
  const desdeMs = suspension ? aMilisegundos(suspension.desde) : null;
  const autor = personal.find((p) => p.uidAuth && p.uidAuth === ticket.Suspension_Por)?.nombre ?? ticket.Tecnico_Nombre ?? '—';
  const esBloqueo = suspension?.tipo === 'BLOQUEO';

  useEffect(() => {
    const alPulsarTecla = (evento) => { if (evento.key === 'Escape') alCerrar(); };
    document.addEventListener('keydown', alPulsarTecla);
    return () => document.removeEventListener('keydown', alPulsarTecla);
  }, [alCerrar]);

  const fila = (etiqueta, valor) => (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 pt-0.5 text-xs font-bold uppercase tracking-wider text-slate-500">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-semibold text-slate-800">{valor}</dd>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in duration-200"
      onMouseDown={(evento) => { if (evento.target === evento.currentTarget) alCerrar(); }}
    >
      <div role="dialog" aria-modal="true" aria-label={esBloqueo ? t.bloqueo : t.pausa} className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-in zoom-in-95 duration-150">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/50 px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">{esBloqueo || !suspension ? t.bloqueo : t.pausa}</h2>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">{codigoTicket(ticket)}</span>
          </div>
          <BotonIcono etiqueta={t.cerrar} alineacion="derecha" onClick={alCerrar} className="text-slate-400 transition-colors hover:text-rose-500"><X className="h-5 w-5" aria-hidden="true" /></BotonIcono>
        </div>

        <div className="space-y-3 overflow-y-auto p-6">
          <div>
            <p className="text-base font-bold text-slate-900">{ubicacion?.Equipo ?? ticket.Titulo_Autogenerado}</p>
            <p className="text-xs font-medium text-slate-500">{ubicacion ? `${codigoUbicacion(ubicacion, idioma)} · ${ubicacion.Sede}` : ticket.Titulo_Autogenerado}</p>
          </div>
          {suspension ? (
            <>
              <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  {esBloqueo ? <Ban className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" /> : <Pause className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />}
                  {ts.tipos[suspension.tipo]}
                </p>
                <p className="text-xs font-medium text-slate-600">{esBloqueo ? t.ayudaBloqueo : t.ayudaPausa}</p>
              </div>
              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 px-4">
                {fila(t.motivo, motivoLegible(suspension.motivo, idioma))}
                {fila(t.detalle, suspension.detalle || <span className="font-medium text-slate-500">{t.sinDetalle}</span>)}
                {fila(t.desde, formatearFecha(suspension.desde, idioma, t.justoAhora))}
                {desdeMs ? fila(t.lleva, formatearDuracion(Math.max(0, ahora - desdeMs), idioma)) : null}
                {fila(t.por, autor)}
              </dl>
            </>
          ) : (
            <p className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-medium text-slate-700">{t.yaNo}</p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-3">
          <button type="button" onClick={alCerrar} className="rounded-xl bg-slate-100 px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200">{t.cerrar}</button>
          <button type="button" onClick={alIrALaBandeja} className={`${CLASE_BOTON_SECUNDARIO} !px-4 !py-2.5`}>{t.irABandeja} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  );
}
