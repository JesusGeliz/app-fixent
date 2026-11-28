import { Hourglass } from 'lucide-react';
import { IconoInfo } from './panel/GloboInfo';
import { formatearDuracion } from '../utils/duracionTurno';
import { formatearFecha } from '../utils/presentacionTicket';

// Tiempo de respuesta (SLA) de un ticket abierto en su detalle (RD-067), compartido por la Bandeja y la ventana del técnico.
// Sobrio: sin caja de color. Dentro del plazo se lee en tinta normal («Quedan 3 h 20 min»); solo el texto de un plazo vencido
// va en rojo suave. Debajo, una línea dice si el reloj corre o está detenido: el reloj corre siempre (también en una pausa) y
// solo se detiene con un bloqueo justificado de un tercero (RD-110, RD-069). El vencimiento que recibe ya descuenta ese tiempo.

const TEXTOS = {
  es: {
    titulo: 'Tiempo de respuesta (SLA)', info: 'Qué es el tiempo de respuesta', quedan: 'Quedan', vencido: 'Vencido hace', corre: 'El tiempo sigue corriendo', detenido: 'Tiempo detenido: bloqueo justificado',
    detenidoTotal: (duracion) => `Estuvo detenido ${duracion} en total.`,
    sinCategoria: 'Asigna una especialidad para medir el plazo de respuesta.',
    queEs: (horas, vence) => `Tiempo máximo para resolver este ticket según su especialidad: ${horas} h desde que llegó, sin contar el tiempo detenido.${vence ? ` Vence ${vence}.` : ''} El tiempo solo se detiene con un bloqueo justificado de un tercero: espera de un tercero o proveedor, falta de repuesto o material, sin acceso al área o equipo y espera de aprobación. Una pausa no lo detiene.`,
  },
  en: {
    titulo: 'Response time (SLA)', info: 'What response time means', quedan: 'Remaining', vencido: 'Overdue by', corre: 'The clock keeps running', detenido: 'Clock stopped: justified block',
    detenidoTotal: (duracion) => `It was stopped for ${duracion} in total.`,
    sinCategoria: 'Assign a specialty to measure the response time.',
    queEs: (horas, vence) => `Maximum time to resolve this ticket for its specialty: ${horas} h from when it arrived, not counting stopped time.${vence ? ` Due ${vence}.` : ''} The clock only stops during a justified block by a third party: waiting on a third party or supplier, a missing part or material, no access to the area or equipment, and waiting for approval. A pause does not stop it.`,
  },
};

/**
 * `venceMs`: instante de vencimiento con el tiempo detenido ya descontado (o null si el ticket no tiene especialidad con meta);
 * `horas`: la meta en horas; `detenido`: el reloj está detenido ahora; `detenidoMs`: cuánto estuvo detenido en total.
 */
export default function BloqueSla({ idioma, venceMs, horas, ahora, detenido = false, detenidoMs = 0 }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const restanteMs = venceMs ? venceMs - ahora : null;
  const vencido = restanteMs !== null && restanteMs < 0;
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.titulo}</h4>
        {venceMs && <IconoInfo texto={t.queEs(horas, detenido ? '' : formatearFecha({ toMillis: () => venceMs }, idioma, ''))} etiqueta={t.info} />}
      </div>
      {venceMs ? (
        <>
          <p className={`inline-flex items-center gap-1.5 text-sm font-bold ${vencido ? 'text-rose-700' : 'text-slate-900'}`}>
            <Hourglass className={`h-4 w-4 shrink-0 ${vencido ? '' : 'text-slate-400'}`} aria-hidden="true" />
            {vencido ? `${t.vencido} ${formatearDuracion(-restanteMs, idioma)}` : `${t.quedan} ${formatearDuracion(restanteMs, idioma)}`}
          </p>
          <p className="mt-0.5 text-xs font-medium text-slate-500">{detenido ? t.detenido : t.corre}</p>
          {!detenido && detenidoMs > 0 && <p className="text-xs font-medium text-slate-500">{t.detenidoTotal(formatearDuracion(detenidoMs, idioma))}</p>}
        </>
      ) : (
        <p className="text-xs font-medium text-slate-500">{t.sinCategoria}</p>
      )}
    </div>
  );
}
